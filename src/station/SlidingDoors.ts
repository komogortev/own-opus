/**
 * The sliding doors at run time (owner order O40), on the lift's pattern (`Lift.ts`): plain colliders in the
 * interior world (default groups: every mover sees them, keyholders too), one per leaf, changed in place and
 * followed by one `updateSceneQueries()` per step that moved any leaf.
 *
 * Each door has two leaves parting from its centre into the wall on either side. A leaf's collider is exactly its
 * visible part (`setHalfExtents`): a half-open door is half a door to bodies too; fully open, the colliders are off.
 * A door opens while a body that may enter (`mayEnter`) is within `approach` of its centre on its deck, and holds
 * `holdS` after the last one left. It never closes on a body: anyone in the doorway (allowed or not) holds it open,
 * as the lift's door sensor does. NPC routes are planned through every doorway the walls leave (the nav grid does not
 * see the leaves), so a door must be open before an allowed NPC reaches it: `approach` (3 m) at walking speed
 * (≤ 1.6 m/s) gives ≥ 1.4 s against `openS` (0.6 s).
 */
import { RAPIER } from '@/vendor/physics'
import { DOORS, DOOR_LEAF_H, mayEnter, type DoorRule, type DoorSpec } from './doors'
import { deckFloorY } from './sectorLayout'

/** What the key-card light would show (`onLight`): no entry, keyholders only, shut (opens on approach), open. */
export type DoorLight = 'locked' | 'keys' | 'shut' | 'open'

export interface DoorOptions {
  /** Plan distance from the door centre that opens it, m. */
  approach: number
  /** Full travel, s. */
  openS: number
  /** Stays open this long after the last body left, s. */
  holdS: number
  /** Per-door rule overrides (`DOOR_RULES` by default). */
  rules: Readonly<Record<string, DoorRule>>
}

export const DOOR_DEFAULTS: DoorOptions = { approach: 3, openS: 0.6, holdS: 0.8, rules: {} }

/** Leaf thickness and how far a leaf runs into the wall beyond the opening, m. */
export const LEAF_T = 0.08
export const LEAF_TUCK = 0.1

/** The structural part of a walker the doors read. */
export interface DoorBody {
  readonly position: { x: number; y: number; z: number }
  readonly footOffset: number
  readonly mover: { holdsKeys: boolean }
}

export interface DoorState {
  readonly spec: DoorSpec
  /** 0 = shut, 1 = fully open. */
  open: number
  /** Time left before it starts closing, s. */
  hold: number
  light: DoorLight | null
  readonly leaves: [RAPIER.Collider, RAPIER.Collider]
}

/** A leaf's span along the door's `t`, from the centre (side −1 or +1), at opening `open`. */
export function leafSpan(spec: DoorSpec, side: -1 | 1, open: number): [number, number] {
  const half = spec.width / 2
  const a = half * open
  const b = half + LEAF_TUCK
  return side < 0 ? [-b, -a] : [a, b]
}

export class SlidingDoors {
  readonly opts: DoorOptions
  readonly doors: DoorState[] = []
  /** The venue's gate state (`VenueColliders.isClosed`); all open by default. */
  gateClosed: (gate: string) => boolean = () => false
  /** The key-card light's hook (O19): called on every change of a door's light, the first step included. */
  onLight: ((door: DoorSpec, light: DoorLight) => void) | null = null
  /** Bumped whenever a leaf moved (the view redraws on change). */
  version = 0
  private readonly byId = new Map<string, DoorState>()
  private disposed = false

  constructor(
    private readonly world: RAPIER.World,
    specs: readonly DoorSpec[] = DOORS,
    opts: Partial<DoorOptions> = {},
  ) {
    this.opts = { ...DOOR_DEFAULTS, ...opts }
    for (const s0 of specs) {
      const r = this.opts.rules[s0.id]
      if (s0.rule === 'locked' && r && r !== 'locked') throw new Error(`door ${s0.id}: its fixed locked leaf is static (sectorLayout); unlocking it needs the key-card slice`)
      const spec = r ? { ...s0, rule: r } : s0
      // Turned about Y so the box's local x runs along `t` (the pavilion walls' convention: rotY = −atan2(tz, tx)).
      const half = -Math.atan2(spec.t[1], spec.t[0]) / 2
      const leaf = () => world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, DOOR_LEAF_H / 2, LEAF_T / 2).setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }))
      const d: DoorState = { spec, open: 0, hold: 0, light: null, leaves: [leaf(), leaf()] }
      this.place(d)
      this.doors.push(d)
      this.byId.set(spec.id, d)
    }
    world.updateSceneQueries()
  }

  get(id: string): DoorState | undefined {
    return this.byId.get(id)
  }

  /** One fixed step: every door opens toward its wanted state; leaves and colliders follow. */
  step(dt: number, bodies: readonly DoorBody[]): void {
    const o = this.opts
    let changed = false
    for (const d of this.doors) {
      const s = d.spec
      const floor = deckFloorY(s.deck)
      let want = false
      let blocked = false
      if (s.rule !== 'locked') {
        for (const b of bodies) {
          if (Math.abs(b.position.y - b.footOffset - floor) > 1) continue
          const dx = b.position.x - s.x
          const dz = b.position.z - s.z
          if (dx * dx + dz * dz > o.approach * o.approach) continue
          if (!want && mayEnter(s, { keys: b.mover.holdsKeys }, this.gateClosed)) want = true
          if (!blocked && d.open > 0 && Math.abs(dx * s.t[0] + dz * s.t[1]) < s.width / 2 + 0.4 && Math.abs(dx * s.n[0] + dz * s.n[1]) < 0.7) blocked = true
          if (want && blocked) break
        }
      }
      if (want || blocked) d.hold = o.holdS
      else d.hold = Math.max(0, d.hold - dt)
      const target = d.hold > 0 ? 1 : 0
      if (d.open !== target) {
        d.open = target > d.open ? Math.min(1, d.open + dt / o.openS) : Math.max(0, d.open - dt / o.openS)
        this.place(d)
        changed = true
      }
      const light: DoorLight = s.rule === 'locked' ? 'locked' : s.rule === 'keyholders' || (s.gate && this.gateClosed(s.gate)) ? 'keys' : d.open > 0 ? 'open' : 'shut'
      if (light !== d.light) {
        d.light = light
        this.onLight?.(s, light)
      }
    }
    if (changed) {
      this.version++
      this.world.updateSceneQueries()
    }
  }

  /** Sets both leaves' colliders to the door's opening (off when fully open). */
  private place(d: DoorState): void {
    const s = d.spec
    const y = deckFloorY(s.deck) + DOOR_LEAF_H / 2
    const visible = d.open < 1
    for (const side of [-1, 1] as const) {
      const c = d.leaves[side < 0 ? 0 : 1]
      c.setEnabled(visible)
      if (!visible) continue
      const [a, b] = leafSpan(s, side, d.open)
      const m = (a + b) / 2
      c.setHalfExtents({ x: (b - a) / 2, y: DOOR_LEAF_H / 2, z: LEAF_T / 2 })
      c.setTranslation({ x: s.x + s.t[0] * m, y, z: s.z + s.t[1] * m })
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const d of this.doors) for (const c of d.leaves) this.world.removeCollider(c, false)
  }
}
