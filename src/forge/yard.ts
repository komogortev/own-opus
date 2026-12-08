/**
 * The bench's walkable world for an asset (owner L11, 2026-12-06), headless so its proof runs in vitest:
 *  - per-part colliders: every part that collides (its `collide`, else the def's collider mode, as in the game) is
 *    one cuboid over its unit cell. Unrotated parts become sector boxes (the walker's ground probe sees them; thin flat
 *    ones are walkable floors); rotated ones (the hull's tapered panels) are oriented cuboids added beside them.
 *  - the stage: a flat floor with low walls (60 m, grown to fit a long hull), or for an asset with docked doors a yard: a dock ring at the doors'
 *    sill round a hole the hull hangs in (its lower mast free below), railed at both edges except at the gangways.
 *  - doors: one leaf collider each, open on approach, on the station's sliding-door pattern (`station/SlidingDoors.ts`:
 *    the same timings, never closes on a body). That class reads station decks (`deckFloorY`), so the forge has this
 *    small twin for a door on any asset. A door with `dock: false` (owner L36) keeps the flat floor: its leaf and its
 *    approach stay, and he comes up the asset's own ramp to the sill. The bench's `stage` overrides either way.
 */
import { Box3, Euler, Quaternion, Vector3 } from 'three'
import type { EntityDef, Part } from '@/entities/types'
import { partLocal } from '@/entities/world'
import { RAPIER } from '@/vendor/physics'
import type { StationPhysics } from '@/station/StationPhysics'
import type { SectorBox } from '@/station/sectorLayout'
import { DOOR_DEFAULTS } from '@/station/SlidingDoors'
import type { Door } from './source'

export const FLOOR_HALF = 30
/** The flat floor's margin past the hull's farthest point (m) [proposal]. */
export const FLOOR_MARGIN = 6
/** The stage under an asset: 'auto' = a yard if any door docks (its `dock` is not false), else flat. */
export const STAGES = ['auto', 'flat', 'yard'] as const
export type Stage = (typeof STAGES)[number]
/** The yard's dock: width beside the hole, margin past its ends, the hole's clearance round the hull (m) [proposal]. */
export const DOCK = { width: 12, endMargin: 6, clearX: 1, clearZ: 3, thickness: 0.3, rail: 1.1 }

export interface OrientedBox {
  name: string
  center: Vector3
  half: Vector3
  quat: Quaternion
}

export interface YardLayout {
  kind: 'flat' | 'yard'
  /** Sector boxes for the physics and the walker's ground probe. */
  boxes: SectorBox[]
  oriented: OrientedBox[]
  /** The boxes the bench draws as the dock (yard only). */
  dock: SectorBox[]
  sill: number
  /** The flat floor's half size (m): FLOOR_HALF, or more for a hull that runs past it. */
  floorHalf: number
  /** Where he starts: feet, and the heading toward the asset. */
  start: { feet: [number, number, number]; heading: [number, number, number] }
}

const isLeafOf = (doors: readonly Door[]) => (p: Part) => doors.some((d) => p.name.startsWith(d.name))

/** Does the part collide (the game's rule: its flag, else the def's collider mode). */
export const collides = (def: EntityDef, p: Part) => p.collide ?? def.collider.mode !== 'none'

/**
 * A part's cuboid through its placement: its unit cell (x, z in ±0.5, y in 0..1), or for an extrude its outline's
 * bounds in x, y (a cut piece or a tapered panel collides where it is drawn, not over the whole cell).
 */
export function partBox(p: Part): OrientedBox {
  const m = partLocal(p)
  let [x0, x1, y0, y1] = [-0.5, 0.5, 0, 1]
  if (p.prim.kind === 'extrude' && p.prim.outline.length) {
    const xs = p.prim.outline.map((q) => q[0])
    const ys = p.prim.outline.map((q) => q[1])
    ;[x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  }
  return {
    name: p.name,
    center: new Vector3((x0 + x1) / 2, (y0 + y1) / 2, 0).applyMatrix4(m),
    half: new Vector3((Math.abs(p.size[0]) * (x1 - x0)) / 2, (Math.abs(p.size[1]) * (y1 - y0)) / 2, Math.abs(p.size[2]) / 2),
    quat: new Quaternion().setFromEuler(new Euler(...(p.rot ?? [0, 0, 0]))),
  }
}

/**
 * Which parts the walk world builds (owner L19, 2026-12-06):
 *  - 'flags': each part's `collide` (else the def's collider mode), the game's rule;
 *  - 'all': every part, whatever its flag (a live draft is solid as drawn), except the mast and anything over 40 m
 *    (it would wall off the hall; the owner said "excluded, or a slim collider");
 *  - 'auto' (the bench's default): 'flags' for a def that declares per-part colliders (mode 'parts'), else 'all'.
 * Openings come from the parts themselves: a removed or moved part leaves its gap.
 */
export type ColliderRule = 'auto' | 'all' | 'flags'
export const COLLIDER_RULES: readonly ColliderRule[] = ['auto', 'all', 'flags']

export const resolveRule = (def: EntityDef, rule: ColliderRule): 'all' | 'flags' => (rule === 'auto' ? (def.collider.mode === 'parts' ? 'flags' : 'all') : rule)

/** Left out of 'all': the mast (by name) and anything longer than 40 m. */
export const outOfAll = (p: Part) => /^mast/i.test(p.name) || Math.max(...p.size.map(Math.abs)) > 40

const unrotated = (p: Part) => !p.rot || p.rot.every((r) => Math.abs(r) < 1e-9)

function partColliders(def: EntityDef, doors: readonly Door[], rule: ColliderRule): { boxes: SectorBox[]; oriented: OrientedBox[] } {
  const leaf = isLeafOf(doors)
  const take = resolveRule(def, rule) === 'flags' ? (p: Part) => collides(def, p) : (p: Part) => !outOfAll(p)
  const boxes: SectorBox[] = []
  const oriented: OrientedBox[] = []
  for (const p of def.parts) {
    if (!take(p) || leaf(p)) continue
    const b = partBox(p)
    if (unrotated(p)) {
      const flat = b.half.y <= 0.15
      boxes.push({ kind: flat ? 'floor' : 'wall', center: [b.center.x, b.center.y, b.center.z], half: [b.half.x, b.half.y, b.half.z], collide: true, walkable: flat })
    } else oriented.push(b)
  }
  return { boxes, oriented }
}

const slab = (kind: SectorBox['kind'], min: [number, number, number], max: [number, number, number], walkable: boolean): SectorBox => ({
  kind,
  center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
  half: [(max[0] - min[0]) / 2, (max[1] - min[1]) / 2, (max[2] - min[2]) / 2],
  collide: true,
  walkable,
})

/** Def-space bounds of the hull zone: parts no bigger than 40 m, not door leaves, not gangways. */
export function hullBounds(def: EntityDef, doors: readonly Door[]): Box3 {
  const leaf = isLeafOf(doors)
  const box = new Box3()
  const c = new Vector3()
  for (const p of def.parts) {
    if (leaf(p) || p.name.startsWith('ramp') || Math.max(...p.size.map(Math.abs)) > 40) continue
    const m = partLocal(p)
    for (const x of [-0.5, 0.5]) for (const y of [0, 1]) for (const z of [-0.5, 0.5]) box.expandByPoint(c.set(x, y, z).applyMatrix4(m))
  }
  return box
}

/** Which stage the asset stands on: the override, else a yard only when some door docks. */
export const resolveStage = (doors: readonly Door[], stage: Stage = 'auto'): 'flat' | 'yard' =>
  !doors.length ? 'flat' : stage !== 'auto' ? stage : doors.some((d) => d.dock !== false) ? 'yard' : 'flat'

export function yardLayout(def: EntityDef, doors: readonly Door[] = [], footprint = new Box3(), rule: ColliderRule = 'auto', stage: Stage = 'auto'): YardLayout {
  const { boxes, oriented } = partColliders(def, doors, rule)
  if (resolveStage(doors, stage) === 'flat') {
    const reach = [footprint, hullBounds(def, doors)].filter((b) => !b.isEmpty())
    const far = Math.max(0, ...reach.flatMap((b) => [b.min.x, b.max.x, b.min.z, b.max.z].map(Math.abs)))
    const H = Math.max(FLOOR_HALF, Math.ceil(far + FLOOR_MARGIN))
    boxes.push(
      slab('floor', [-H, -1, -H], [H, 0, H], true),
      slab('wall', [H, 0, -H], [H + 1, 2, H], false),
      slab('wall', [-H - 1, 0, -H], [-H, 2, H], false),
      slab('wall', [-H, 0, H], [H, 2, H + 1], false),
      slab('wall', [-H, 0, -H - 1], [H, 2, -H], false),
    )
    const startX = footprint.isEmpty() ? 2 : footprint.max.x + 2.5
    const startZ = footprint.isEmpty() ? 0 : (footprint.min.z + footprint.max.z) / 2
    return { kind: 'flat', boxes, oriented, dock: [], sill: 0, floorHalf: H, start: { feet: [startX, 0, startZ], heading: [-1, 0, 0] } }
  }
  const sill = doors[0]!.center[1] - doors[0]!.height / 2
  const hull = hullBounds(def, doors)
  const HX = Math.max(Math.abs(hull.min.x), Math.abs(hull.max.x)) + DOCK.clearX
  const Z0 = hull.min.z - DOCK.clearZ
  const Z1 = hull.max.z + DOCK.clearZ
  const OX = HX + DOCK.width
  const OZ0 = Z0 - DOCK.endMargin
  const OZ1 = Z1 + DOCK.endMargin
  const top = sill
  const bot = sill - DOCK.thickness
  const dock = [
    slab('floor', [HX, bot, OZ0], [OX, top, OZ1], true),
    slab('floor', [-OX, bot, OZ0], [-HX, top, OZ1], true),
    slab('floor', [-HX, bot, OZ0], [HX, top, Z0], true),
    slab('floor', [-HX, bot, Z1], [HX, top, OZ1], true),
  ]
  const r = DOCK.rail
  const T = 0.1
  const rail = (min: [number, number, number], max: [number, number, number]) => slab('rail', min, max, false)
  const rails: SectorBox[] = [
    rail([OX, top, OZ0], [OX + T, top + r, OZ1]),
    rail([-OX - T, top, OZ0], [-OX, top + r, OZ1]),
    rail([-OX, top, OZ1], [OX, top + r, OZ1 + T]),
    rail([-OX, top, OZ0 - T], [OX, top + r, OZ0]),
    rail([-HX, top, Z0 - T], [HX, top + r, Z0]),
    rail([-HX, top, Z1], [HX, top + r, Z1 + T]),
  ]
  // the hole's long edges, broken at each door's gangway (its width + 0.6 m)
  for (const s of [1, -1]) {
    const gaps = doors.filter((d) => Math.sign(d.normal[0]) === s).map((d) => [d.center[2] - d.width / 2 - 0.3, d.center[2] + d.width / 2 + 0.3] as const)
    const x0 = s > 0 ? HX - T : -HX
    let z = Z0
    for (const [g0, g1] of [...gaps].sort((a, b) => a[0] - b[0])) {
      if (g0 > z) rails.push(rail([x0, top, z], [x0 + T, top + r, g0]))
      z = Math.max(z, g1)
    }
    if (z < Z1) rails.push(rail([x0, top, z], [x0 + T, top + r, Z1]))
  }
  const d0 = doors[0]!
  const s = Math.sign(d0.normal[0]) || 1
  return {
    kind: 'yard',
    boxes: [...boxes, ...dock, ...rails],
    oriented,
    dock,
    sill,
    floorHalf: FLOOR_HALF,
    start: { feet: [s * (HX + 3), sill, d0.center[2]], heading: [-s, 0, 0] },
  }
}

/** The structural part of a walker the doors read: its feet. */
export interface Feet {
  x: number
  y: number
  z: number
}

/** A door's leaf collider while shut, on the station's timings; 0 = shut, 1 = open. */
export interface DoorRun {
  door: Door
  open: number
  hold: number
}

export class YardDoors {
  readonly runs: DoorRun[]
  readonly approach = DOOR_DEFAULTS.approach
  readonly openS = DOOR_DEFAULTS.openS
  readonly holdS = DOOR_DEFAULTS.holdS
  /** Keep every door shut (the proof's known negative). */
  lockShut = false

  constructor(doors: readonly Door[]) {
    this.runs = doors.map((door) => ({ door, open: 0, hold: 0 }))
  }

  /** The leaf collider of a door while it is not fully open: centre, half extents (axis-aligned to its normal). */
  static leafBox(d: Door): { center: [number, number, number]; half: [number, number, number] } {
    const across = Math.abs(d.normal[0]) > 0.5
    return { center: [...d.center], half: across ? [0.06, d.height / 2, d.width / 2] : [d.width / 2, d.height / 2, 0.06] }
  }

  /** One step; returns whether any door moved. */
  step(dt: number, feet: readonly Feet[]): boolean {
    let moved = false
    for (const r of this.runs) {
      const d = r.door
      const sill = d.center[1] - d.height / 2
      let want = false
      for (const f of feet) {
        if (Math.abs(f.y - sill) > 1) continue
        const dx = f.x - d.center[0]
        const dz = f.z - d.center[2]
        if (dx * dx + dz * dz <= this.approach * this.approach) want = true
      }
      if (this.lockShut) want = false
      r.hold = want ? this.holdS : Math.max(0, r.hold - dt)
      const blocked = !this.lockShut && r.open > 0 && feet.some((f) => Math.abs(f.x - d.center[0]) < 0.7 && Math.abs(f.z - d.center[2]) < d.width / 2 + 0.4)
      const target = r.hold > 0 || blocked ? 1 : 0
      if (r.open !== target) {
        r.open = target > r.open ? Math.min(1, r.open + dt / this.openS) : Math.max(0, r.open - dt / this.openS)
        moved = true
      }
    }
    return moved
  }

  openOf(name: string): number {
    return this.runs.find((r) => r.door.name === name)?.open ?? 0
  }
}

/**
 * Adds what the sector boxes cannot hold to a built physics world: the rotated parts' cuboids and one leaf collider per
 * door (marked as a door leaf: sight and the chase camera pass it). `sync()` after `doors.step` turns each leaf on while
 * its door is not fully open.
 */
export function mountYard(physics: StationPhysics, layout: YardLayout, doors: YardDoors): { sync(): void } {
  const w = physics.world
  for (const o of layout.oriented) {
    w.createCollider(RAPIER.ColliderDesc.cuboid(o.half.x, o.half.y, o.half.z).setTranslation(o.center.x, o.center.y, o.center.z).setRotation({ x: o.quat.x, y: o.quat.y, z: o.quat.z, w: o.quat.w }))
  }
  const leaves = doors.runs.map((r) => {
    const b = YardDoors.leafBox(r.door)
    const c = w.createCollider(RAPIER.ColliderDesc.cuboid(...b.half).setTranslation(...b.center))
    physics.markDoorLeaf(c)
    return c
  })
  w.updateSceneQueries()
  return {
    sync() {
      doors.runs.forEach((r, i) => leaves[i]!.setEnabled(r.open < 1))
      w.updateSceneQueries()
    },
  }
}
