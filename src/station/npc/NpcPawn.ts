/**
 * An NPC pawn (EPISODES-ARCHITECTURE §4, slice 2): the player's own `KccWalker` (as `StationWalker`,
 * 1 g along station −Y, the same calibrated mover) driven by a SCHEDULE of stops instead of input.
 * Each stop names a volume (and a staging zone kind) or a point, and a dwell time; the pawn plans a
 * route over the portal graph (`routes.ts`), walks it leg by leg with the scripted-tour steering
 * (`TourDriver`, one waypoint at a time), rides the lift like the player does, and dwells.
 */
import type { CastEntry } from '@/characters/cast'
import { lookOf, type CharacterLook } from '@/characters/generate'
import type { StationPhysics } from '../StationPhysics'
import { StationWalker } from '../StationWalker'
import { TourDriver } from '../tour'
import { LIFT_FRONT, liftSlot, queueSlot, type Lift } from '../Lift'
import { deckAt, deckFloorY, type SectorBox } from '../sectorLayout'
import type { Archetype, ZoneKind } from './archetypes'
import type { NavGrid } from './navGrid'
import { offFlight, planRoute, type PlanOptions, type RouteStep, type Vec3 } from './routes'

export type Stop =
  | {
      volume: string
      zone?: ZoneKind[]
      at?: Vec3
      dwell: [number, number]
      /** On arrival, turn to face this (x, z): an audience faces the stage. */
      face?: readonly [number, number]
      /** Dwell seated (a bench at the Concert); the drawing lowers the body onto the seat. */
      seated?: boolean
    }
  /** Walk back to the spawn room and despawn. */
  | { leave: true }

/** A conversation hold (dialogue pass 2026-12-05): the walk slows to a stop over this long, s. */
export const HOLD_STOP_S = 0.5
/** A held body turns to face him at this rate, rad/s. */
export const HOLD_TURN_RAD_S = 4
/** While held, a stop that keeps the body within this of where it stands may still be taken (a look, a turn), m. */
export const HOLD_STEP_M = 0.7

export type PawnState = 'idle' | 'walking' | 'lift-wait' | 'lift-board' | 'lift-ride' | 'lift-exit' | 'dwell' | 'gone' | 'lost'

export interface PawnContext {
  nav: NavGrid
  lift: Lift
  rnd: () => number
  /** Point in a volume's zones of `kinds`, or null. */
  pick(volume: string, kinds: ZoneKind[] | undefined, access: ReadonlySet<string>): Vec3 | null
  plan?: Partial<PlanOptions>
}

export class NpcPawn {
  readonly walker: StationWalker
  state: PawnState = 'idle'
  /** Index of the stop being worked on. */
  stopIndex = -1
  loop = false
  /** Volumes it may stand in (the archetype's; a test may widen it to plant a defect). */
  access: ReadonlySet<string>
  /** Volumes the pawn's feet have been in (route check). */
  readonly visited = new Set<string>()
  /** Volume under the feet at the last step (null: none, e.g. riding the lift). */
  volume: string | null = null
  replans = 0
  /** Why the last plan failed. */
  lastFailure = ''
  /** Simulated s since spawn. */
  age = 0
  /** Render-side phase of the walk bob (advanced by distance walked). */
  gait = 0
  /** Dwelling seated (the stop said so); cleared when the body moves on. */
  seated = false
  /** `age` when the last bow began (`bow()`), or -Infinity. */
  bowAt = -Infinity
  /**
   * Held in a conversation (`hold`): where he stands, read each step; null when free. A held body slows to a stop, turns
   * to him, and keeps its plan where it was: a walk resumes its route, a dwell its remaining time. Lift legs ignore it.
   */
  private holdBy: (() => { x: number; z: number }) | null = null
  /** `age` when the hold began. */
  private holdSince = -Infinity
  /** `age` when a stop last turned the body (its own `face`). */
  private posedAt = -Infinity
  /** The plan now running was given during the hold (the Opening's look): its stops' `face` wins over the turn to him. */
  private holdPlan = false
  /** The forward input of the last step (the hold ramps it down). */
  private lastForward = 0
  /** Who this is, and what that looks like (`dress`). */
  cast!: CastEntry
  look!: CharacterLook

  private steps: RouteStep[] = []
  private driver: TourDriver | null = null
  private dwellLeft = 0
  private target: { volume: string; p: Vec3 } | null = null
  private slot = 0
  /** A new plan waiting to replace the schedule (applied off the lift: see `reschedule`). */
  private pending: { stops: Stop[]; loop: boolean } | null = null

  constructor(
    readonly id: string,
    readonly archetype: Archetype,
    physics: StationPhysics,
    walkable: readonly SectorBox[],
    gravity: number,
    readonly schedule: Stop[],
    rnd: () => number,
  ) {
    this.walker = new StationWalker(physics, walkable, gravity)
    this.walker.mover.holdsKeys = archetype.keys
    const [s0, s1] = archetype.speed
    this.walker.walkSpeed = s0 + (s1 - s0) * rnd()
    // Two draws the old tint and size took: kept so the seeded crowd walks as it did.
    rnd()
    rnd()
    this.access = new Set(archetype.access)
    this.slot = Math.floor(rnd() * 10)
  }

  /** Give the body a person: the look is generated from the entry's seed. */
  dress(entry: CastEntry): void {
    this.cast = entry
    this.look = lookOf(entry)
  }

  /**
   * Keep the current dwell going at least `seconds` more: a stop that lasts while something holds it (Q90: the pilot at
   * the glass while he stands beside him). Nothing unless dwelling with no new plan waiting.
   */
  holdDwell(seconds: number): void {
    if (this.state === 'dwell' && !this.pending) this.dwellLeft = Math.max(this.dwellLeft, seconds)
  }

  get feet(): Vec3 {
    const p = this.walker.position
    return [p.x, this.walker.feetY, p.z]
  }

  get deck(): number {
    return deckAt(this.walker.feetY)
  }

  /** One fixed step (after the lift's). */
  step(dt: number, ctx: PawnContext): void {
    this.age += dt
    const w = this.walker
    let forward = 0
    if (this.state === 'gone' || this.state === 'lost') {
      w.step(dt, { forward: 0, right: 0, jump: false })
      return
    }
    if (this.holdBy && !this.state.startsWith('lift')) return this.heldStep(dt, ctx)
    if (this.pending && (this.state === 'idle' || this.state === 'dwell' || this.state === 'walking')) {
      const p = this.pending
      this.pending = null
      this.schedule.splice(0, this.schedule.length, ...p.stops)
      this.loop = p.loop
      this.stopIndex = -1
      this.steps = []
      this.driver = null
      this.replans = 0
      this.seated = false
      this.state = 'idle'
    }
    if (this.state === 'idle') this.nextStop(ctx)
    if (this.state === 'dwell') {
      this.dwellLeft -= dt
      if (this.dwellLeft <= 0) this.nextStop(ctx)
    }
    if (this.state === 'walking' || this.state.startsWith('lift')) forward = this.follow(dt, ctx)
    this.move(dt, forward, ctx)
  }

  private move(dt: number, forward: number, ctx: PawnContext): void {
    const w = this.walker
    this.lastForward = forward
    w.step(dt, { forward, right: 0, jump: false })
    this.volume = ctx.nav.volumeAt(this.deck, w.position.x, w.position.z)
    if (this.volume && Math.abs(w.feetY - deckFloorY(this.deck)) < 0.3) this.visited.add(this.volume)
  }

  /** True while a conversation holds the body. */
  get held(): boolean {
    return this.holdBy !== null
  }

  /**
   * A conversation holds the body (`him`: where he stands) or lets it go (null). Held, it slows to a stop over
   * `HOLD_STOP_S`, turns to him, and waits: a walk keeps its route and its stuck timer, a dwell its time, a new plan
   * (`reschedule`) is taken only where it keeps the body in place (a look, a stand: `HOLD_STEP_M`). Let go, it goes on
   * where it was. A ride in the lift (queue, boarding, riding, stepping out) is never held, so the queue is not broken.
   */
  hold(him: (() => { x: number; z: number }) | null): void {
    if (him && this.state.startsWith('lift')) him = null // review 2026-12-05: never held on, or just off, a ride
    if (him && !this.holdBy) (this.holdSince = this.age), (this.holdPlan = false)
    this.holdBy = him
  }

  private heldStep(dt: number, ctx: PawnContext): void {
    if (this.state === 'gone' || this.state === 'lost') return this.move(dt, 0, ctx)
    // A plan that keeps the body where it stands (the Opening's look and stand) is taken now; any other waits for the end.
    if (this.pending && this.pending.stops.every((st) => this.inPlace(st))) {
      const p = this.pending
      this.pending = null
      this.schedule.splice(0, this.schedule.length, ...p.stops)
      this.loop = p.loop
      this.stopIndex = -1
      this.steps = []
      this.driver = null
      this.replans = 0
      this.seated = false
      this.state = 'idle'
      this.holdPlan = true
    }
    const next = this.schedule[this.stopIndex + 1] ?? (this.loop ? this.schedule[0] : undefined)
    if (this.state === 'idle' && next && this.inPlace(next)) this.nextStop(ctx)
    if (this.state === 'dwell') {
      this.dwellLeft -= dt
      if (this.dwellLeft <= 0 && next && this.inPlace(next)) this.nextStop(ctx)
    }
    let forward = 0
    const t = this.target?.p
    // A stand where he is (its route may still hold a step or two): walked, slowly, as planned.
    if (this.state === 'walking' && t && this.steps.every((st) => st.kind === 'go') && Math.hypot(t[0] - this.walker.position.x, t[2] - this.walker.position.z) < HOLD_STEP_M) forward = Math.min(0.5, this.follow(dt, ctx))
    else forward = Math.max(0, this.lastForward - dt / HOLD_STOP_S)
    if (forward < 0.3 && !this.seated && !(this.holdPlan && this.posedAt >= this.holdSince)) this.turnTo(this.holdBy!(), dt)
    this.move(dt, forward, ctx)
  }

  /** A stop that keeps the body where it stands (within `HOLD_STEP_M`). */
  private inPlace(st: Stop): boolean {
    if ('leave' in st || !st.at) return false
    return Math.hypot(st.at[0] - this.walker.position.x, st.at[2] - this.walker.position.z) < HOLD_STEP_M
  }

  /** Turns toward (x, z) at `HOLD_TURN_RAD_S`. */
  private turnTo(at: { x: number; z: number }, dt: number): void {
    const p = this.walker.position
    const h = this.walker.heading
    const want = Math.atan2(at.x - p.x, at.z - p.z)
    if ((at.x - p.x) ** 2 + (at.z - p.z) ** 2 < 1e-6) return
    const cur = Math.atan2(h.x, h.z)
    let d = want - cur
    while (d > Math.PI) d -= 2 * Math.PI
    while (d < -Math.PI) d += 2 * Math.PI
    const a = cur + Math.sign(d) * Math.min(Math.abs(d), HOLD_TURN_RAD_S * dt)
    h.set(Math.sin(a), 0, Math.cos(a))
  }

  /**
   * Replace the plan (the guests are asked to leave; the concert's public rushes the stage). Applied on the next step
   * that finds the body off the lift, so a ride in progress finishes first. Ignored once gone or lost.
   */
  reschedule(stops: Stop[], loop = false): void {
    if (this.state === 'gone' || this.state === 'lost') return
    this.pending = { stops: [...stops], loop }
  }

  private nextStop(ctx: PawnContext): void {
    if (this.schedule.length === 0) {
      this.state = 'dwell'
      this.dwellLeft = 1e9
      return
    }
    this.seated = false
    this.stopIndex++
    if (this.stopIndex >= this.schedule.length) {
      if (!this.loop) {
        this.state = 'dwell'
        this.dwellLeft = 1e9
        return
      }
      this.stopIndex = 0
    }
    const stop = this.schedule[this.stopIndex]
    if ('leave' in stop) {
      this.target = { volume: 'spawn-room', p: ctx.pick('spawn-room', ['floor'], this.access) ?? [0, 0, -54] }
    } else {
      const p = stop.at ?? ctx.pick(stop.volume, stop.zone, this.access)
      if (!p) {
        this.lastFailure = `no free point in ${stop.volume}`
        this.state = 'dwell'
        this.dwellLeft = 1
        return
      }
      this.target = { volume: stop.volume, p }
    }
    this.replan(ctx)
  }

  private replan(ctx: PawnContext): void {
    const t = this.target!
    const off = offFlight(this.feet) // replanned mid-flight: off at the nearer landing first
    const from = off?.p ?? this.feet
    const fromVol = (off ? ctx.nav.volumeAt(off.deck, from[0], from[2]) : this.volume) ?? ctx.nav.volumeAt(this.deck, from[0], from[2]) ?? (this.deck === 0 ? 'spawn-room' : 'lobby')
    const r = planRoute(ctx.nav, from, fromVol, t.p, t.volume, { access: this.access, ...ctx.plan })
    if (off && 'steps' in r) r.steps.unshift({ kind: 'go', p: off.p, label: 'off the stairs' })
    this.driver = null
    if ('unreachable' in r) {
      this.lastFailure = r.unreachable
      this.steps = []
      this.state = 'lost'
      return
    }
    this.steps = r.steps
    this.state = 'walking'
  }

  /** Forward input toward the current route step; advances steps and lift phases. */
  private follow(dt: number, ctx: PawnContext): number {
    const w = this.walker
    const lift = ctx.lift
    const s = this.steps[0]
    if (!s) {
      this.arrive(ctx)
      return 0
    }
    if (s.kind === 'go') {
      if (!this.driver) this.driver = new TourDriver([{ p: s.p, label: s.label }], w, { reach: 0.6, reachY: 0.7, stuckS: 5, arriveSpeed: 1, runBoost: 1 })
      const inp = this.driver.step(dt)
      if (this.driver.done) {
        this.steps.shift()
        this.driver = null
        return inp.forward
      }
      if (this.driver.stuck) {
        this.replans++
        if (this.replans > 6) this.state = 'lost'
        else this.replan(ctx)
        return 0
      }
      return inp.forward
    }
    // Lift leg.
    const fy = w.feetY
    if (this.state === 'walking') {
      this.state = 'lift-wait'
      this.driver = this.toQueue(lift, s.from)
    }
    if (this.state === 'lift-wait') {
      if (lift.canBoard(s.from, this.id)) {
        lift.leaveQueue(this.id)
        lift.reserve(this.id)
        this.state = 'lift-board'
        const sl = liftSlot(this.slot)
        this.driver = new TourDriver([{ p: [sl.x, deckFloorY(s.from), sl.z], label: 'lift car' }], w, { reach: 0.35, reachY: 0.7, stuckS: 6, arriveSpeed: 0.6, runBoost: 1 })
      } else {
        // Walking to its place in the queue (also after a missed car), then standing there.
        if (!this.driver) return 0
        const inp = this.driver.step(dt)
        if (this.driver.done || this.driver.stuck) this.driver = null
        return inp.forward
      }
    }
    if (this.state === 'lift-board') {
      if (!lift.isOpenAt(s.from) && !lift.onCar(w.position.x, fy, w.position.z)) {
        // Missed it: wait for the next opening at the door.
        lift.release(this.id)
        this.state = 'lift-wait'
        this.driver = this.toQueue(lift, s.from)
        return 0
      }
      const inp = this.driver!.step(dt)
      if (this.driver!.done || (this.driver!.stuck && lift.onCar(w.position.x, fy, w.position.z, 0.3))) {
        this.state = 'lift-ride'
        this.driver = null
      }
      return this.state === 'lift-board' ? inp.forward : 0
    }
    if (this.state === 'lift-ride') {
      if (lift.isOpenAt(s.to) && lift.onCar(w.position.x, fy, w.position.z)) {
        lift.release(this.id)
        this.state = 'lift-exit'
        this.driver = new TourDriver([{ p: [LIFT_FRONT.x + (this.slot % 3) - 1, deckFloorY(s.to), LIFT_FRONT.z + 0.5], label: 'out of the lift' }], w, { reach: 0.6, reachY: 0.7, stuckS: 6, arriveSpeed: 1, runBoost: 1 })
      } else return 0
    }
    if (this.state === 'lift-exit') {
      const inp = this.driver!.step(dt)
      if (this.driver!.done || this.driver!.stuck) {
        this.steps.shift()
        this.driver = null
        this.state = 'walking'
      }
      return inp.forward
    }
    return 0
  }

  /** The walk to this body's own place outside the door of `deck` (playtest C2: one point for all of them merged the crowd). */
  private toQueue(lift: Lift, deck: number): TourDriver {
    const q = queueSlot(lift.joinQueue(deck, this.id))
    return new TourDriver([{ p: [q.x, deckFloorY(deck), q.z], label: 'lift queue' }], this.walker, { reach: 0.2, stuckS: 6, arriveSpeed: 0.5, runBoost: 1 })
  }

  private arrive(ctx: PawnContext): void {
    const stop = this.schedule[this.stopIndex]
    if (stop && 'leave' in stop) {
      this.state = 'gone'
      return
    }
    const [d0, d1] = stop ? stop.dwell : [1, 1]
    this.dwellLeft = d0 + (d1 - d0) * ctx.rnd()
    this.state = 'dwell'
    if (stop?.face) (this.face(stop.face[0], stop.face[1]), (this.posedAt = this.age))
    this.seated = !!stop?.seated
  }

  /** Turn in place toward (x, z) on its deck (the drawing follows on the next step). */
  face(x: number, z: number): void {
    const p = this.walker.position
    const dx = x - p.x
    const dz = z - p.z
    if (dx * dx + dz * dz < 1e-6) return
    this.walker.heading.set(dx, 0, dz).normalize()
  }

  /** A bow (the maker's bow at the Concert): the drawing leans the body forward and back (`bowLean`). */
  bow(): void {
    this.bowAt = this.age
  }

  dispose(): void {
    this.walker.dispose()
  }
}
