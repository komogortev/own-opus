/**
 * The room dresser's solver (plan `docs/plans/scene-detail-grade.md` §4): a room spec + its pavilion → placements for
 * `EntityWorld`, deterministic per pavilion id. Three-free.
 *
 * Contract (written before use, agent-conduct R8):
 * - `solveRoom(p, spec, defs)` returns the accepted placements (frame 'station', world position and yaw) and the
 *   rejected items with a reason. It never throws for a bad placement, only for a spec error (unknown def, unknown
 *   parent, a child listed before its parent, a duplicate key). Same (pavilion, spec, defs) → identical output.
 * - Rules, in order: story anchors first (kept clear within their radius, plus a 1.2 m path from the street door to
 *   each); the street door's 2 m and each inner door's 1.6 m kept clear; every floor-standing footprint inside the
 *   glass by 0.15 m and inside this pavilion's own room (not in a lens a neighbour owns); floor-standing footprints
 *   never overlap, except a `by` item with its own parent (a chair under its desk). `on` items ride their parent and
 *   are not checked. A rejected parent rejects its children.
 * - Seed: one mulberry32 stream per pavilion (`room:<id>`): one draw for the mirror, then exactly two per item (keep,
 *   yaw jitter) whether or not the item is kept, so adding an item at the end never reshuffles the ones before it.
 */
import { createRng, normalizeSeed } from '@/prefabs/random'
import type { EntityDef, Placement } from '@/entities'
import { BODY_BAND } from '../npc/navGrid'
import { deckFloorY } from '../sectorLayout'
import { PAVILIONS, doorOf, inRoom, innerDoor, innerDoorOf, overlapping, ownsShared, toLocal, toWorld, type Pavilion } from '../pavilions'
import type { RoomItem, RoomSpec } from './types'

/** Clearance from the glass, m. */
export const GLASS_CLEAR = 0.15
/** Kept clear round the street door's centre, m. */
export const DOOR_CLEAR = 2.0
/** Kept clear round an inner door's centre, m. */
export const INNER_DOOR_CLEAR = 1.6
/** Half-width of the path from the street door to each story anchor, m. */
export const PATH_HALF = 0.6
/** Walking gap kept between a placed item and an obstacle already in the room (a worn dressing's box), m. */
export const OBSTACLE_GAP = 0.6
/** Yaw jitter, ± rad (4°). */
export const YAW_JITTER = (4 * Math.PI) / 180
/** A part collides when its footprint's longer side reaches this, m (plan §4) and it reaches into the body band. */
export const COLLIDE_MIN_SIDE = 0.35

// ─── Def geometry (entity-local) ─────────────────────────────────────────────

export interface Footprint {
  x0: number
  x1: number
  z0: number
  z1: number
  y0: number
  y1: number
}

/** A def's bounds in its own frame. A part turned about y counts by its turned rectangle; any other turn by its half-diagonal (conservative). */
export function footprint(def: EntityDef): Footprint {
  const f: Footprint = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, y0: Infinity, y1: -Infinity }
  for (const p of def.parts) {
    const [ax, ay, az] = p.at
    const [sx, sy, sz] = p.size
    // A part turned only about y keeps its height; its footprint is the turned rectangle's bounds.
    const yawOnly = !!p.rot && p.rot[0] === 0 && p.rot[2] === 0
    const turned = !!p.rot && p.rot.some((r) => r !== 0) && !yawOnly
    const ry = yawOnly ? p.rot![1] : 0
    const hx = turned ? Math.hypot(sx, sy, sz) / 2 : (Math.abs(Math.cos(ry)) * sx + Math.abs(Math.sin(ry)) * sz) / 2
    const hz = turned ? Math.hypot(sx, sy, sz) / 2 : (Math.abs(Math.sin(ry)) * sx + Math.abs(Math.cos(ry)) * sz) / 2
    const ylo = turned ? ay - Math.hypot(sx, sy, sz) / 2 : ay
    const yhi = turned ? ay + Math.hypot(sx, sy, sz) : ay + sy
    f.x0 = Math.min(f.x0, ax - hx)
    f.x1 = Math.max(f.x1, ax + hx)
    f.z0 = Math.min(f.z0, az - hz)
    f.z1 = Math.max(f.z1, az + hz)
    f.y0 = Math.min(f.y0, ylo)
    f.y1 = Math.max(f.y1, yhi)
  }
  return f
}

/** The collider mode the size rule asks for (plan §4): 'bounds' for furniture, 'none' for small things. */
export function sizeCollider(def: EntityDef, standsAt = 0): 'bounds' | 'none' {
  const f = footprint(def)
  const side = Math.max(f.x1 - f.x0, f.z1 - f.z0)
  const inBand = standsAt + f.y1 > BODY_BAND[0] && standsAt + f.y0 < BODY_BAND[1]
  return side >= COLLIDE_MIN_SIDE && inBand ? 'bounds' : 'none'
}

/** A named anchor, entity-local: the def's own, or the built-ins `base`, `top` (top centre), `front` (front centre, local −z). */
export function anchorOf(def: EntityDef, name: string): [number, number, number] {
  const own = def.anchors?.[name]
  if (own) return own
  const f = footprint(def)
  if (name === 'base') return [0, 0, 0]
  if (name === 'top') return [(f.x0 + f.x1) / 2, f.y1, (f.z0 + f.z1) / 2]
  if (name === 'front') return [(f.x0 + f.x1) / 2, 0, f.z0]
  throw new Error(`anchor '${name}' not on ${def.def}`)
}

// ─── Room frame ──────────────────────────────────────────────────────────────

/** A pose in the room frame (u, v in metres; y above the deck floor; φ = yaw in the room frame, three's convention). */
export interface RoomPose {
  u: number
  v: number
  y: number
  phi: number
}

/** Entity-local (x, z) → room (u, v) offset for yaw φ (rotation about +y, three's convention). */
const turn = (x: number, z: number, phi: number): [number, number] => [x * Math.cos(phi) + z * Math.sin(phi), -x * Math.sin(phi) + z * Math.cos(phi)]

/** An oriented footprint in the room frame: centre, half extents, angle φ. */
export interface Obb {
  cu: number
  cv: number
  hx: number
  hz: number
  phi: number
}

export function obbOf(f: Footprint, at: RoomPose): Obb {
  const [ou, ov] = turn((f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2, at.phi)
  return { cu: at.u + ou, cv: at.v + ov, hx: (f.x1 - f.x0) / 2, hz: (f.z1 - f.z0) / 2, phi: at.phi }
}

export function obbCorners(o: Obb): [number, number][] {
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sz]) => {
    const [du, dv] = turn(sx * o.hx, sz * o.hz, o.phi)
    return [o.cu + du, o.cv + dv]
  })
}

/** Distance from a point to an OBB (0 inside). */
export function obbPointDist(o: Obb, u: number, v: number): number {
  // Into the box's frame: the inverse turn.
  const [x, z] = turn(u - o.cu, v - o.cv, -o.phi)
  const dx = Math.max(0, Math.abs(x) - o.hx)
  const dz = Math.max(0, Math.abs(z) - o.hz)
  return Math.hypot(dx, dz)
}

/** Separating-axis test; touching counts as apart (`gap` m may be required between them). */
export function obbOverlap(a: Obb, b: Obb, gap = 0): boolean {
  const axes = [a.phi, a.phi + Math.PI / 2, b.phi, b.phi + Math.PI / 2].map((t) => [Math.cos(t), -Math.sin(t)] as const)
  for (const [ax, az] of axes) {
    const proj = (o: Obb) => obbCorners(o).map(([u, v]) => u * ax + v * az)
    const pa = proj(a)
    const pb = proj(b)
    if (Math.max(...pa) + gap <= Math.min(...pb) || Math.max(...pb) + gap <= Math.min(...pa)) return false
  }
  return true
}

// ─── Keep-outs ───────────────────────────────────────────────────────────────

export interface KeepOut {
  why: string
  u: number
  v: number
  r: number
}

/** The doors' clear circles, in the room frame (metres). */
export function doorKeepOuts(p: Pavilion, all: readonly Pavilion[] = PAVILIONS): KeepOut[] {
  const out: KeepOut[] = []
  const d = doorOf(p)
  if (d) {
    const [u, v] = toLocal(p, d.x, d.z)
    out.push({ why: 'street door', u, v, r: DOOR_CLEAR })
  }
  for (const q of overlapping(p, all)) {
    if (!innerDoor(p.id, q.id)) continue
    const owner = ownsShared(p, q) ? p : q
    const dp = innerDoorOf(owner, owner === p ? q : p)
    const [u, v] = toLocal(p, dp.x, dp.z)
    out.push({ why: `inner door to ${q.id}`, u, v, r: INNER_DOOR_CLEAR })
  }
  return out
}

// ─── Solve ───────────────────────────────────────────────────────────────────

export interface SolvedItem {
  key: string
  def: string
  pose: RoomPose
  /** Floor-standing items only (wall, floor, by). */
  obb?: Obb
}

export interface SolvedRoom {
  pavilion: string
  mirrored: boolean
  items: SolvedItem[]
  placements: Placement[]
  rejected: { key: string; why: string }[]
  keepOuts: KeepOut[]
  /** Story anchors in the room frame, metres. */
  story: { key: string; u: number; v: number; r: number }[]
}

export const instanceId = (pavilion: string, key: string) => `room:${pavilion.replace(/_/g, '-')}:${key}`

/**
 * `obstacles`: footprints already standing in the room (the boxes of the dressing it wears by default, room frame):
 * nothing is placed within `OBSTACLE_GAP` of them (an item's `clearWorn` may say closer).
 */
export function solveRoom(p: Pavilion, spec: RoomSpec, defs: ReadonlyMap<string, EntityDef>, all: readonly Pavilion[] = PAVILIONS, obstacles: readonly Obb[] = []): SolvedRoom {
  const rng = createRng(normalizeSeed(`room:${p.id}`))
  const mirrored = !!spec.mirror && rng() < 0.5
  const m = mirrored ? -1 : 1
  const keepOuts = doorKeepOuts(p, all)
  const door = keepOuts.find((k) => k.why === 'street door')
  const story = (spec.story ?? []).map((s) => ({ key: s.key, u: m * s.u * p.rx, v: s.v * p.rz, r: s.r }))
  const keys = new Set<string>()
  const accepted = new Map<string, SolvedItem>()
  const rejected: { key: string; why: string }[] = []

  const defOf = (it: RoomItem) => {
    const d = defs.get(it.def)
    if (!d) throw new Error(`room ${p.id}: unknown def ${it.def} (item ${it.key})`)
    return d
  }
  const inGlass = (o: Obb) => obbCorners(o).every(([u, v]) => (u / (p.rx - GLASS_CLEAR)) ** 2 + (v / (p.rz - GLASS_CLEAR)) ** 2 <= 1)
  const inOwnRoom = (o: Obb) =>
    obbCorners(o).every(([u, v]) => {
      const [x, z] = toWorld(p, u, v)
      return inRoom(p, x, z, all)
    })
  const blocked = (o: Obb, self: RoomItem): string | null => {
    if (!inGlass(o)) return 'through the glass'
    if (!inOwnRoom(o)) return 'in a neighbour’s room'
    for (const k of keepOuts) if (obbPointDist(o, k.u, k.v) < k.r) return `in the ${k.why}'s clearance`
    for (const s of story) {
      if (obbPointDist(o, s.u, s.v) < s.r) return `on story anchor ${s.key}`
      if (door) {
        const L = Math.hypot(s.u - door.u, s.v - door.v)
        const n = Math.max(1, Math.ceil(L / 0.2))
        for (let i = 0; i <= n; i++) {
          const t = i / n
          if (obbPointDist(o, door.u + (s.u - door.u) * t, door.v + (s.v - door.v) * t) < PATH_HALF) return `on the path to ${s.key}`
        }
      }
    }
    for (const ob of obstacles) if (obbOverlap(o, ob, self.clearWorn ?? OBSTACLE_GAP)) return 'by the room’s worn dressing'
    for (const other of accepted.values()) {
      if (!other.obb) continue
      if (self.at === 'by' && self.parent === other.key) continue
      if (obbOverlap(o, other.obb)) return `overlaps ${other.key}`
    }
    return null
  }

  for (const it of spec.items) {
    if (keys.has(it.key)) throw new Error(`room ${p.id}: duplicate item key ${it.key}`)
    keys.add(it.key)
    const def = defOf(it)
    const keep = rng()
    const jitter = (rng() - 0.5) * 2 * YAW_JITTER
    if (it.optional !== undefined && keep >= it.optional) {
      rejected.push({ key: it.key, why: 'dropped by the seed' })
      continue
    }
    const f = footprint(def)
    let pose: RoomPose
    let obb: Obb | undefined
    if (it.at === 'on' || it.at === 'by') {
      if (!spec.items.some((x) => x.key === it.parent) || !keys.has(it.parent)) throw new Error(`room ${p.id}: ${it.key} names parent ${it.parent} before it is listed`)
      const parent = accepted.get(it.parent)
      if (!parent) {
        rejected.push({ key: it.key, why: `parent ${it.parent} rejected` })
        continue
      }
      const pdef = defs.get(parent.def)!
      const [ax, ay, az] = anchorOf(pdef, it.at === 'on' ? it.anchor : (it.anchor ?? 'front'))
      if (it.at === 'on') {
        const [du, dv] = turn(ax + m * (it.dx ?? 0), az + (it.dz ?? 0), parent.pose.phi)
        pose = { u: parent.pose.u + du, v: parent.pose.v + dv, y: parent.pose.y + ay, phi: parent.pose.phi + m * (it.yaw ?? 0) }
      } else {
        const [du, dv] = turn(ax + m * (it.dx ?? 0), az - it.out, parent.pose.phi)
        pose = { u: parent.pose.u + du, v: parent.pose.v + dv, y: parent.pose.y, phi: parent.pose.phi + m * (it.turn ?? Math.PI) + jitter }
        obb = obbOf(f, pose)
      }
    } else if (it.at === 'floor') {
      pose = { u: m * it.u * p.rx, v: it.v * p.rz, y: 0, phi: m * (it.yaw ?? 0) + jitter }
      obb = obbOf(f, pose)
    } else {
      const th = Math.PI / 2 + 2 * Math.PI * m * it.t
      const pu = p.rx * Math.cos(th)
      const pv = p.rz * Math.sin(th)
      const nu0 = Math.cos(th) / p.rx
      const nv0 = Math.sin(th) / p.rz
      const L = Math.hypot(nu0, nv0)
      const [nu, nv] = [nu0 / L, nv0 / L] // outward
      const phi = Math.atan2(nu, nv) + jitter // front (local −z) faces inward
      // Back (local +z, f.z1) against the glass, then inward until every corner clears it and stands in this room
      // (where a neighbour owns the lens, its arc is the wall: the lodgings' long ends).
      let d = GLASS_CLEAR + (it.gap ?? 0) + f.z1
      pose = { u: pu - nu * d, v: pv - nv * d, y: 0, phi }
      obb = obbOf(f, pose)
      for (let i = 0; i < 60 && !(inGlass(obb) && inOwnRoom(obb)); i++) {
        d += 0.05
        pose = { u: pu - nu * d, v: pv - nv * d, y: 0, phi }
        obb = obbOf(f, pose)
      }
    }
    if (obb) {
      const why = blocked(obb, it)
      if (why) {
        rejected.push({ key: it.key, why })
        continue
      }
    }
    accepted.set(it.key, { key: it.key, def: it.def, pose, obb })
  }

  const items = [...accepted.values()]
  const y0 = deckFloorY(p.deck)
  const placements: Placement[] = items.map((s) => {
    const [x, z] = toWorld(p, s.pose.u, s.pose.v)
    return { id: instanceId(p.id, s.key), def: s.def, at: [x, y0 + s.pose.y, z], yaw: s.pose.phi - p.rot }
  })
  return { pavilion: p.id, mirrored, items, placements, rejected, keepOuts, story }
}
