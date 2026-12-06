/**
 * The station's NPCs (slice 2): the lift, the nav grid, every pawn, and the crowd spawner the
 * episode director calls per visit (slice 3). Headless: no three.js scene here (`CrowdView` draws).
 *
 * Spawner API:
 *  - `spawnCrowd(volumeId, [min, max], opts)`: N bodies from archetype templates PLACED in the
 *    volume's `floor`/`gallery` zones (mill about there);
 *  - `arrivals(n, opts)`: N visitors generated in the spawn room who walk the public route up
 *    (lift → lobby → main gate → base floor → stairs → balcony).
 */
import { genericCast, recurringEntry } from '@/characters/cast'
import { EARTH_G } from '@/universe/scale'
import type { KccWalker } from '@/player/KccWalker'
import { Lift, type LiftOptions } from '../Lift'
import { SlidingDoors, type DoorOptions } from '../SlidingDoors'
import type { StationPhysics } from '../StationPhysics'
import { SECTOR_BOXES, deckAt, deckFloorY, type SectorBox } from '../sectorLayout'
import { SECTOR_GATES, SECTOR_VOLUMES } from '../venues'
import { ARCHETYPES, STAGING_ZONES, rng, zonesOf, type ArchetypeId, type ZoneKind } from './archetypes'
import { SimpleBus, StimulusEmitter, type EmitterOptions, type StimulusEvent, type StimulusZone } from './stimuli'
import { NavGrid } from './navGrid'
import { NpcPawn, type PawnContext, type Stop } from './NpcPawn'
import type { PlanOptions, Vec3 } from './routes'

export interface CrowdOptions {
  seed: number
  gravity: number
  lift: Partial<LiftOptions>
  plan: Partial<PlanOptions>
  boxes: readonly SectorBox[]
  stimuli: Partial<EmitterOptions>
  /** The sliding doors (O40): approach, timing, per-door rule overrides. */
  doors: Partial<DoorOptions>
}

/**
 * Stimulus zones of sector 1: every logical volume (id = volume id), every staging zone (id = zone id)
 * and a 4 × 4 m square at every gate (id `gate:<gate id>`).
 */
export const SECTOR_STIMULUS_ZONES: readonly StimulusZone[] = [
  ...SECTOR_VOLUMES.map((v) => ({ id: v.id, deck: v.deck, rects: v.zones })),
  ...STAGING_ZONES.map((z) => ({ id: z.id, deck: z.deck, rects: [z.rect] })),
  ...SECTOR_GATES.map((g) => ({ id: `gate:${g.id}`, deck: Math.round((g.at[1] - 1.5) / 6), rects: [{ x0: g.at[0] - 2, x1: g.at[0] + 2, z0: g.at[2] - 2, z1: g.at[2] + 2 }] })),
]

export interface SpawnOptions {
  /** Archetype weights (default: visitors only). */
  mix: Partial<Record<ArchetypeId, number>>
  zones: ZoneKind[]
  /** Volumes these bodies may enter beyond their archetype's access (the Zoo's top floor for visitors). */
  access?: readonly string[]
  /** Schedule per body (default: mill about in the volume's zones, looping). */
  schedule?: (p: { archetype: ArchetypeId; volume: string }) => Stop[]
  loop: boolean
}

/** Visitor default [proposal]: hall floor, balcony gallery, hall again, then leave by the lift. */
export const VISITOR_SCHEDULE: Stop[] = [
  { volume: 'atrium-hall', zone: ['floor'], dwell: [6, 20] },
  { volume: 'street-d2', zone: ['gallery'], dwell: [15, 40] },
  { volume: 'atrium-hall', zone: ['floor'], dwell: [6, 20] },
  { leave: true },
]

/** The visitor round without leaving (looping walkers for the measure). */
export const VISITOR_ROUND: Stop[] = VISITOR_SCHEDULE.filter((s) => !('leave' in s))

/**
 * Wall time the crowd's EXTRA sub-steps (speed > 1) may take per rendered frame, ms `[proposal]` (R3 fix 4; playtest
 * 2026-12-03: ×4 cost 8.8 ms per fixed step at the Concert's 67 NPCs, 59–89 % of a 60 Hz frame before rendering). The
 * first sub-step always runs (real time); extras past the budget are dropped, so a heavy crowd runs slower than ×N.
 */
export const EXTRA_STEP_BUDGET_MS = 4

export class StationCrowd {
  readonly pawns: NpcPawn[] = []
  readonly nav: NavGrid
  readonly lift: Lift
  /** Every pavilion doorway's sliding door (O40): opens for the pawns and the player handed to `step`. */
  readonly doors: SlidingDoors
  readonly opts: CrowdOptions
  /** Stimuli (`proximity_enter/exit`, `dwell`) for whoever subscribes (the narrative engine, slice 3). */
  readonly bus = new SimpleBus<StimulusEvent>()
  readonly stimuli: StimulusEmitter
  time = 0
  /** Last step's cost, ms (pawns + lift). */
  stepMs = 0
  /** The clock the extra sub-steps are budgeted by (tests inject one). */
  clock: () => number = () => performance.now()
  /** Extra sub-steps' wall time spent this frame, ms, and how many were dropped (`newFrame` resets both). */
  extraMs = 0
  extraDropped = 0
  private readonly rnd: () => number
  private readonly walkable: SectorBox[]
  private next = 1
  /** Next generic person per role (`genericCast(role, i)`). */
  private readonly people = { guard: 0, visitor: 0 }
  private readonly ctx: PawnContext
  private readonly walkers: KccWalker[] = []

  constructor(
    readonly physics: StationPhysics,
    opts: Partial<CrowdOptions> = {},
  ) {
    this.opts = { seed: 7, gravity: EARTH_G, lift: {}, plan: {}, boxes: SECTOR_BOXES, stimuli: {}, doors: {}, ...opts }
    this.stimuli = new StimulusEmitter(this.bus, SECTOR_STIMULUS_ZONES, this.opts.stimuli)
    this.rnd = rng(this.opts.seed)
    this.walkable = this.opts.boxes.filter((b) => b.walkable)
    this.nav = new NavGrid(this.opts.boxes, SECTOR_VOLUMES)
    this.lift = new Lift(physics.world, this.opts.lift)
    this.doors = new SlidingDoors(physics.world, undefined, this.opts.doors)
    for (const d of this.doors.doors) for (const c of d.leaves) physics.markDoorLeaf(c)
    this.ctx = {
      nav: this.nav,
      lift: this.lift,
      rnd: this.rnd,
      plan: this.opts.plan,
      pick: (volume, kinds, access) => this.pick(volume, kinds, access),
    }
  }

  /** A free point in `volume`'s zones of `kinds`, inside `access`. */
  pick(volume: string, kinds: ZoneKind[] | undefined, access: ReadonlySet<string>): Vec3 | null {
    const zones = zonesOf(volume, kinds)
    if (zones.length === 0) return null
    const allowed = this.nav.mask([...access].filter((v) => v === volume))
    const areas = zones.map((z) => (z.rect.x1 - z.rect.x0) * (z.rect.z1 - z.rect.z0))
    const total = areas.reduce((s, a) => s + a, 0)
    for (let n = 0; n < 8; n++) {
      let r = this.rnd() * total
      let i = 0
      while (r > areas[i] && i < zones.length - 1) r -= areas[i++]
      const z = zones[i]
      const p = this.nav.sample(z.deck, z.rect, allowed, this.rnd)
      if (p) return [p.x, deckFloorY(z.deck), p.z]
    }
    return null
  }

  private weighted(mix: Partial<Record<ArchetypeId, number>>): ArchetypeId {
    const entries = Object.entries(mix).filter(([, w]) => (w ?? 0) > 0) as [ArchetypeId, number][]
    const total = entries.reduce((s, [, w]) => s + w, 0)
    let r = this.rnd() * total
    for (const [id, w] of entries) if ((r -= w) <= 0) return id
    return entries[entries.length - 1][0]
  }

  /** One body of `archetype`, feet at `feet`, on `schedule`. */
  spawn(archetype: ArchetypeId, feet: Vec3, schedule: Stop[], loop = false): NpcPawn {
    // Each body gets its own copy of the plan: `reschedule` rewrites it in place, and a shared list (a patrol) would
    // rewrite everyone's (2026-12-02: the outgoing shift's "leave" sent the incoming guards home too).
    const p = new NpcPawn(`npc-${this.next++}`, ARCHETYPES[archetype], this.physics, this.walkable, this.opts.gravity, [...schedule], this.rnd)
    p.loop = loop
    // A generic person until the caller says who this is (personnel, a named guard shift, the barista).
    const role = archetype === 'guard' ? 'guard' : 'visitor'
    p.dress(genericCast(role, this.people[role]++))
    const h = this.rnd() * Math.PI * 2
    p.walker.placeAt({ x: feet[0], y: feet[1], z: feet[2] }, { x: Math.cos(h), y: 0, z: Math.sin(h) })
    this.pawns.push(p)
    this.walkers.push(p.walker)
    return p
  }

  /**
   * Q90 (owner 2026-12-05): body `id`, just cast as `cast`, wears that person's own entry when it names a recurring visitor
   * (the Zoo's pilot, critic, child), so one face goes Zoo → Reception → Concert. Anyone else keeps their look.
   */
  dressRecurring(id: string, cast: string): void {
    const own = recurringEntry(cast)
    if (own) this.pawns.find((p) => p.id === id)?.dress(own)
  }

  /**
   * Crowd spawner (the director's call per visit): `headcount` [min, max] bodies placed in
   * `volumeId`'s zones. Returns the bodies (fewer when the zones run out of free points).
   */
  spawnCrowd(volumeId: string, headcount: [number, number], o: Partial<SpawnOptions> = {}): NpcPawn[] {
    const opts: SpawnOptions = { mix: { visitor: 1 }, zones: ['floor', 'gallery'], loop: true, ...o }
    const n = headcount[0] + Math.floor(this.rnd() * (headcount[1] - headcount[0] + 1))
    const out: NpcPawn[] = []
    const taken: Vec3[] = this.pawns.map((p) => p.feet)
    for (let i = 0; i < n; i++) {
      const arch = this.weighted(opts.mix)
      const access = new Set([...ARCHETYPES[arch].access, ...(opts.access ?? [])])
      if (!access.has(volumeId)) continue
      let feet: Vec3 | null = null
      for (let k = 0; k < 12 && !feet; k++) {
        const c = this.pick(volumeId, opts.zones, access)
        if (c && taken.every((q) => Math.abs(q[1] - c[1]) > 1 || (q[0] - c[0]) ** 2 + (q[2] - c[2]) ** 2 > 0.9 ** 2)) feet = c
      }
      if (!feet) continue
      taken.push(feet)
      const schedule = opts.schedule?.({ archetype: arch, volume: volumeId }) ?? [
        { volume: volumeId, zone: opts.zones, dwell: [4, 15] },
        { volume: volumeId, zone: opts.zones, dwell: [4, 15] },
      ]
      const p = this.spawn(arch, feet, schedule, opts.loop)
      for (const v of opts.access ?? []) (p.access as Set<string>).add(v)
      out.push(p)
    }
    return out
  }

  /** `n` visitors generated in the spawn room, walking `schedule` (default the visitor round). */
  arrivals(n: number, schedule: Stop[] = VISITOR_SCHEDULE, loop = false): NpcPawn[] {
    return this.spawnCrowd('spawn-room', [n, n], { mix: { visitor: 1 }, zones: ['floor'], schedule: () => schedule, loop })
  }

  /**
   * The slice 2 measure load [proposal]: `n` bodies walking at once (70 = the concert peak, SCENARIO
   * §4b): 43 % milling on the hall floor, 34 % on the balcony gallery, the rest arriving by the lift
   * and walking the visitor round in a loop. Guards and residents mixed in.
   */
  measureLoad(n = 70): NpcPawn[] {
    const hall = Math.round(n * 0.43)
    const gallery = Math.round(n * 0.34)
    return [
      ...this.spawnCrowd('atrium-hall', [hall, hall], { mix: { visitor: 8, guard: 1, resident: 1 }, zones: ['floor'] }),
      ...this.spawnCrowd('street-d2', [gallery, gallery], { mix: { visitor: 8, resident: 2 }, zones: ['gallery'] }),
      ...this.arrivals(n - hall - gallery, VISITOR_ROUND, true),
    ]
  }

  /** Removes a body (despawn). */
  remove(p: NpcPawn): void {
    const i = this.pawns.indexOf(p)
    if (i < 0) return
    this.pawns.splice(i, 1)
    this.walkers.splice(this.walkers.indexOf(p.walker), 1)
    this.lift.release(p.id)
    p.dispose()
  }

  /**
   * One fixed step: the lift (carrying every body on it; `others` = the player), the doors, every pawn, then
   * the stimuli for `subject` (him: the player's walker, or null).
   */
  step(dt: number, others: readonly KccWalker[] = [], subject: KccWalker | null = others[0] ?? null): void {
    const t0 = performance.now()
    this.time += dt
    const all = others.length ? [...this.walkers, ...others] : this.walkers
    this.lift.step(dt, all)
    this.doors.step(dt, all)
    for (const p of this.pawns) p.step(dt, this.ctx)
    for (let i = this.pawns.length - 1; i >= 0; i--) if (this.pawns[i].state === 'gone') this.remove(this.pawns[i])
    const body = (w: KccWalker) => ({ x: w.position.x, z: w.position.z, deck: deckAt(w.position.y - w.footOffset) })
    this.stimuli.update(
      this.time,
      subject ? body(subject) : null,
      this.pawns.map((p): [string, { x: number; z: number; deck: number }] => [p.id, body(p.walker)]),
    )
    this.stepMs = performance.now() - t0
  }

  /**
   * One fixed step of the crowd at `speed`× (dev speed-up, `StationLayer.crowdSpeed`): `speed` crowd steps, the
   * player `him` handed to every one so the lift carries him at any speed. The steps after the first run only while
   * the frame's `EXTRA_STEP_BUDGET_MS` lasts.
   */
  stepAt(dt: number, speed: number, him: KccWalker): void {
    this.step(dt, [him])
    for (let i = 1; i < speed; i++) {
      if (this.extraMs >= EXTRA_STEP_BUDGET_MS) return void (this.extraDropped += speed - i)
      const t0 = this.clock()
      this.step(dt, [him])
      this.extraMs += this.clock() - t0
    }
  }

  /** A rendered frame ends: the extra sub-steps' budget is whole again. */
  newFrame(): void {
    this.extraMs = 0
    this.extraDropped = 0
  }

  clear(): void {
    for (const p of [...this.pawns]) this.remove(p)
    this.people.guard = this.people.visitor = 0
  }

  dispose(): void {
    this.clear()
    this.lift.dispose()
    this.doors.dispose()
  }
}
