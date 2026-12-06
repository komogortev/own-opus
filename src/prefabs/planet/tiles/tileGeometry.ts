/**
 * Cube-sphere tile addressing (three-free). A tile is one square of one cube face at one quadtree
 * level: face f ∈ 0..5, level L, ix/iy ∈ [0, 2^L). With N segments per tile edge, tile vertex (i, j)
 * sits on the GLOBAL face lattice point (ix·N + i, iy·N + j) of a face with N·2^L segments. Every
 * position is computed from that integer pair, so a vertex shared by two tiles (same face or across
 * a cube edge, same level or a coarser one) is bit-identical in both.
 *
 * Face frames match `cubeSphere.ts`: face = axis·2 + (sign > 0 ? 0 : 1), and u × v points outward.
 */
import type { Vec3Like } from '../types'

export interface TileId {
  face: number
  level: number
  ix: number
  iy: number
}

export const FACE_COUNT = 6

export const tileKey = (t: TileId): string => `${t.face}:${t.level}:${t.ix}:${t.iy}`

export function parseTileKey(key: string): TileId {
  const [face, level, ix, iy] = key.split(':').map(Number)
  return { face, level, ix, iy }
}

export const rootTiles = (): TileId[] =>
  Array.from({ length: FACE_COUNT }, (_, face) => ({ face, level: 0, ix: 0, iy: 0 }))

export const childrenOf = (t: TileId): TileId[] => {
  const level = t.level + 1
  const x = t.ix * 2
  const y = t.iy * 2
  return [
    { face: t.face, level, ix: x, iy: y },
    { face: t.face, level, ix: x + 1, iy: y },
    { face: t.face, level, ix: x, iy: y + 1 },
    { face: t.face, level, ix: x + 1, iy: y + 1 },
  ]
}

export const parentOf = (t: TileId): TileId | null =>
  t.level === 0 ? null : { face: t.face, level: t.level - 1, ix: t.ix >> 1, iy: t.iy >> 1 }

export interface FaceFrame {
  axis: number
  sign: 1 | -1
  uAxis: number
  vAxis: number
}

export function faceFrame(face: number): FaceFrame {
  if (!(Number.isInteger(face) && face >= 0 && face < FACE_COUNT)) throw new Error(`face must be 0..5, got ${face}`)
  const axis = face >> 1
  const sign: 1 | -1 = face % 2 === 0 ? 1 : -1
  const b = (axis + 1) % 3
  const c = (axis + 2) % 3
  return { axis, sign, uAxis: sign > 0 ? b : c, vAxis: sign > 0 ? c : b }
}

const QUARTER_PI = Math.PI / 4

/**
 * Unit direction of global lattice point (g, h) on `face`, where the face has `total` segments.
 * Lattice indices outside [0, total] are allowed (border rings for normals): they continue past
 * the cube edge smoothly. Same tan warp as `cubeSphere.ts`.
 */
export function latticeDir(frame: FaceFrame, g: number, h: number, total: number, out: number[]): number[] {
  const p = [0, 0, 0]
  p[frame.axis] = frame.sign
  p[frame.uAxis] = Math.tan((-1 + (2 * g) / total) * QUARTER_PI)
  p[frame.vAxis] = Math.tan((-1 + (2 * h) / total) * QUARTER_PI)
  const len = Math.hypot(p[0], p[1], p[2])
  out[0] = p[0] / len
  out[1] = p[1] / len
  out[2] = p[2] / len
  return out
}

/** Arc length of a tile edge at `level` along the face centre lines (the longest), at radius r. */
export const tileArc = (r: number, level: number): number => (r * (Math.PI / 2)) / 2 ** level

/** Direction of the tile centre (pre-warp centre of the tile's lattice square). */
export function tileCentreDir(t: TileId, out: number[] = [0, 0, 0]): number[] {
  const total = 2 ** t.level * 2
  return latticeDir(faceFrame(t.face), t.ix * 2 + 1, t.iy * 2 + 1, total, out)
}

/** Which tile of `level` contains direction `d` (the face whose axis dominates). */
export function tileAt(d: Vec3Like, level: number): TileId {
  const v = [d.x, d.y, d.z]
  const a = v.map(Math.abs)
  const axis = a[0] >= a[1] && a[0] >= a[2] ? 0 : a[1] >= a[2] ? 1 : 2
  const sign = v[axis] >= 0 ? 1 : -1
  const face = axis * 2 + (sign > 0 ? 0 : 1)
  const f = faceFrame(face)
  // Inverse warp: s = atan(p_u / |p_axis|) · 4/π, in [-1, 1].
  const s = (Math.atan(v[f.uAxis] / a[axis]) * 4) / Math.PI
  const t = (Math.atan(v[f.vAxis] / a[axis]) * 4) / Math.PI
  const n = 2 ** level
  const clampI = (x: number) => Math.max(0, Math.min(n - 1, Math.floor(((x + 1) / 2) * n)))
  return { face, level, ix: clampI(s), iy: clampI(t) }
}
