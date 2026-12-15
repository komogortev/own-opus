/**
 * Walking aboard the berthed Tern (owner 2026-12-08: "Yes, both": the plate opens with the hatch, and boarding).
 * Every part the draft marks as colliding becomes an oriented box in the station frame at the berth's pose (heeled
 * 12.15°), so the station's walker stands on its decks; door leaves are left out (its doors open as he comes, see
 * `doorsOpenNear`), the stowed boards too. Two floors join the dock to the deck: a level one across the collar's
 * mouth into the door, and one in the Tern's frame from its sill in to its deck's edge (rev 47's decks stop 0.35 m
 * short of the hull side, where nobody walked before).
 *
 * The part box is the Forge yard's `partBox` rule (`forge/yard.ts`; station ranks below forge, so it is restated).
 */
import { Box3, Euler, Quaternion, Vector3 } from 'three'
import { partLocal } from '@/entities/world'
import type { EntityDef, Part } from '@/entities/types'
import type { SectorBox } from './sectorLayout'
import { PASSAGE } from './passages'
import { TERN_SILL } from './ternBerth'
import { stowedRamps } from '@/vehicles/ternRamps'

type V3 = [number, number, number]
type Quat = [number, number, number, number]

/** A part's box in def space: centre, half extents, rotation (extrudes use their outline's bounds). */
export function partObb(p: Part): { center: Vector3; half: Vector3; quat: Quaternion } {
  const m = partLocal(p)
  let [x0, x1, y0, y1] = [-0.5, 0.5, 0, 1]
  if (p.prim.kind === 'extrude' && p.prim.outline.length) {
    const xs = p.prim.outline.map((q) => q[0])
    const ys = p.prim.outline.map((q) => q[1])
    ;[x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  }
  return {
    center: new Vector3((x0 + x1) / 2, (y0 + y1) / 2, 0).applyMatrix4(m),
    half: new Vector3((Math.abs(p.size[0]) * (x1 - x0)) / 2, (Math.abs(p.size[1]) * (y1 - y0)) / 2, Math.abs(p.size[2]) / 2),
    quat: new Quaternion().setFromEuler(new Euler(...((p.rot ?? [0, 0, 0]) as V3))),
  }
}

/** Does the part collide (the game's rule: its flag, else the def's collider mode). */
const collides = (def: EntityDef, p: Part) => p.collide ?? def.collider.mode !== 'none'

/** The def-space floor from the iris door's sill in to the deck's edge (x 2.0 … the sill + 0.2), 0.1 m thick. */
export const SILL_FLOOR = { x0: 2.0, x1: TERN_SILL[0] + 0.2, halfZ: 1.1 } as const

/** The level floor across the collar's mouth, m along the dock's axis from the collar face (−0.3 … +0.4). */
export const MOUTH_FLOOR = { from: -0.3, to: 0.4, half: 1.2 } as const

export function ternWalkBoxes(
  def: EntityDef,
  pose: { position: readonly number[]; quaternion: readonly number[] },
  skip: (p: Part) => boolean,
  axis: readonly number[],
): SectorBox[] {
  const out = ternDeckBoxes(def, pose, skip)
  // the collar's mouth, level in the station frame
  const [ax, , az] = axis
  const m = MOUTH_FLOOR
  const r = PASSAGE.collarFace + (m.from + m.to) / 2
  out.push({
    kind: 'floor',
    center: [r * ax!, PASSAGE.floorY - 0.05, r * az!],
    half: [Math.abs(az!) > 0.5 ? m.half : (m.to - m.from) / 2, 0.05, Math.abs(az!) > 0.5 ? (m.to - m.from) / 2 : m.half],
    collide: true,
    walkable: true,
    hidden: true,
  })
  return out
}

/**
 * Her own walk boxes at `pose` (PLAN S4 H4.5: also landed, in the planet's body frame): every colliding part not
 * skipped, the port iris shut, and the sill's floor. The berth adds the collar's mouth (`ternWalkBoxes`).
 */
export function ternDeckBoxes(
  def: EntityDef,
  pose: { position: readonly number[]; quaternion: readonly number[] },
  skip: (p: Part) => boolean,
): SectorBox[] {
  const q = new Quaternion(...(pose.quaternion as Quat))
  const t = new Vector3(...(pose.position as V3))
  const out: SectorBox[] = []
  const place = (center: Vector3, half: Vector3, quat: Quaternion, walkable: boolean): SectorBox => {
    const c = center.clone().applyQuaternion(q).add(t)
    const r = q.clone().multiply(quat)
    return { kind: walkable ? 'floor' : 'wall', center: [c.x, c.y, c.z], half: [half.x, half.y, half.z], quat: [r.x, r.y, r.z, r.w], collide: true, walkable, hidden: true }
  }
  for (const p of def.parts) {
    if (!collides(def, p) || skip(p)) continue
    const b = partObb(p)
    // flat: its thinnest extent is up in def space (decks are extrudes turned flat)
    const up = new Vector3(0, 1, 0)
    const axes = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].map((a) => a.applyQuaternion(b.quat))
    const thin = [b.half.x, b.half.y, b.half.z].indexOf(Math.min(b.half.x, b.half.y, b.half.z))
    const flat = Math.min(b.half.x, b.half.y, b.half.z) <= 0.15 && Math.abs(axes[thin]!.dot(up)) > 0.95
    out.push(place(b.center, b.half, b.quat, flat))
  }
  // the port iris, shut at the berth: a plain wall across its door (its leaves are not colliding parts)
  const shut = PORT_IRIS
  out.push(place(new Vector3(...shut.center), new Vector3(0.15, shut.height / 2 + 0.3, shut.width / 2 + 0.3), new Quaternion(), false))
  // the sill's floor, in the Tern's frame
  const s = SILL_FLOOR
  out.push(place(new Vector3((s.x0 + s.x1) / 2, TERN_SILL[1] - 0.05, TERN_SILL[2]), new Vector3((s.x1 - s.x0) / 2, 0.05, s.halfZ), new Quaternion(), true))
  return out
}

/**
 * Her sail spars (owner 2026-12-14, ashore: "attempting to climb the sales to the entry door, I figured they are
 * non-objects, they are passable through. Add colliders to them"): the `sails` pose set's parts, cylinders 0.6–1 m
 * thick and 10–45 m long, drawn but `collide: false` (rev 47), so `ternDeckBoxes` leaves them out.
 */
export const TERN_SPARS: readonly string[] = [
  'mastUp0', 'mastUp1', 'mastLo0', 'mastLo1',
  'mastFinger0_0', 'mastFinger0_1', 'mastFinger1_0', 'mastFinger1_1',
  'mastFingerLo0_0', 'mastFingerLo0_1', 'mastFingerLo1_0', 'mastFingerLo1_1',
]

/** Her hull's bounds in def space: every colliding part's box (the spars start inside it, at her mast's foot). */
const hullBounds = new WeakMap<EntityDef, Box3>()
function hullBox(def: EntityDef): Box3 {
  let b = hullBounds.get(def)
  if (b) return b
  b = new Box3()
  const c = new Vector3()
  for (const p of def.parts) {
    if (!collides(def, p)) continue
    const o = partObb(p)
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      b.expandByPoint(c.set(sx * o.half.x, sy * o.half.y, sz * o.half.z).applyQuaternion(o.quat).add(o.center))
    }
  }
  hullBounds.set(def, b)
  return b
}

/** The part of a segment a + t·(b − a), t ∈ [0, 1], inside box `box` (slabs), or undefined. */
function segmentInBox(a: Vector3, b: Vector3, box: Box3): [number, number] | undefined {
  let t0 = 0
  let t1 = 1
  for (const k of ['x', 'y', 'z'] as const) {
    const d = b[k] - a[k]
    if (Math.abs(d) < 1e-12) {
      if (a[k] < box.min[k] || a[k] > box.max[k]) return undefined
      continue
    }
    let u0 = (box.min[k] - a[k]) / d
    let u1 = (box.max[k] - a[k]) / d
    if (u0 > u1) [u0, u1] = [u1, u0]
    t0 = Math.max(t0, u0)
    t1 = Math.min(t1, u1)
    if (t0 >= t1) return undefined
  }
  return [t0, t1]
}

/**
 * One oriented box per spar (its cylinder's bounds: a square section, so a walker meets its flat), placed as
 * `ternDeckBoxes` places the decks, only where it runs outside her hull's bounds (`hullBox`): a spar's root runs
 * inside her, along her corridors (folded, `mastLo0` at deck height through the radio room). `placement` gives the
 * spars' current `at` / `rot` (the sails' pose, `pose()`); without it, the def's own (the sails folded).
 */
export function ternSparBoxes(
  def: EntityDef,
  pose: { position: readonly number[]; quaternion: readonly number[] },
  placement?: ReadonlyMap<string, { at: readonly number[]; rot: readonly number[] }>,
): SectorBox[] {
  const q = new Quaternion(...(pose.quaternion as Quat))
  const t = new Vector3(...(pose.position as V3))
  const hull = hullBox(def)
  const out: SectorBox[] = []
  for (const p of def.parts) {
    if (!TERN_SPARS.includes(p.name)) continue
    const at = placement?.get(p.name)
    const b = partObb(at ? { ...p, at: [...at.at] as V3, rot: [...at.rot] as V3 } : p)
    // its axis (local y) end to end, and the pieces of it outside her hull
    const ax = new Vector3(0, 1, 0).applyQuaternion(b.quat).multiplyScalar(b.half.y)
    const a0 = b.center.clone().sub(ax)
    const a1 = b.center.clone().add(ax)
    const inside = segmentInBox(a0, a1, hull)
    const pieces: [number, number][] = inside ? [[0, inside[0]], [inside[1], 1]] : [[0, 1]]
    for (const [u0, u1] of pieces) {
      const len = (u1 - u0) * 2 * b.half.y
      if (len < 0.05) continue
      const c = a0.clone().lerp(a1, (u0 + u1) / 2).applyQuaternion(q).add(t)
      const r = q.clone().multiply(b.quat)
      out.push({ kind: 'wall', center: [c.x, c.y, c.z], half: [b.half.x, len / 2, b.half.z], quat: [r.x, r.y, r.z, r.w], collide: true, walkable: false, hidden: true })
    }
  }
  return out
}

/** The port iris door, def metres (`YACHT_TERN_DRAFT_DOORS` `discL`; a test holds it to the draft). */
export const PORT_IRIS = { center: [-2.4718, 3.5, 5] as V3, width: 2.4, height: 3 } as const

/** The door that stays shut at the berth: the port iris faces space (`discR` is the one on the collar). */
export const SHUT_AT_BERTH = 'discL'
/** The starboard iris, the one on the collar at the berth (landed: the board up to it is his way in). */
export const MATED_IRIS = 'discR'

/**
 * Parts the walk leaves out: the leaves of every door he may pass (the starboard iris, the inner slides, which open as
 * he comes) and the stowed boards. The port iris's leaves stay solid, or he walks across the deck out into space.
 */
export const ternWalkSkip =
  (doors: readonly { name: string }[]) =>
  (p: Part): boolean =>
    stowedRamps(false)(p) || doors.some((d) => d.name !== SHUT_AT_BERTH && p.name.startsWith(d.name))

/**
 * Landed (PLAN S4 H4.5): the boards are down and walked, so only the door leaves he may pass are left out; the port
 * iris's leaves stay solid, as at the berth.
 */
export const ternLandedSkip =
  (doors: readonly { name: string }[]) =>
  (p: Part): boolean =>
    doors.some((d) => d.name !== SHUT_AT_BERTH && p.name.startsWith(d.name))

/** The Tern's inner doors: open while the walker's feet are within `reach` of a door's centre (station frame). */
export function doorsOpenNear(
  doors: readonly { name: string; center: readonly number[] }[],
  pose: { position: readonly number[]; quaternion: readonly number[] },
  feet: Vector3,
  reach = 2.5,
): Set<string> {
  const q = new Quaternion(...(pose.quaternion as Quat))
  const t = new Vector3(...(pose.position as V3))
  const open = new Set<string>()
  for (const d of doors) {
    const c = new Vector3(...(d.center as V3)).applyQuaternion(q).add(t)
    if (c.distanceTo(feet) <= reach) open.add(d.name)
  }
  return open
}
