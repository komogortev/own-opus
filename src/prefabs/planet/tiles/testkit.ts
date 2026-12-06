/**
 * Test helpers for the tile quadtree: synchronous builds, CPU morph (the shader's formula), the
 * crack (edge gap) metric and the rendered-surface probe used by the pop metric.
 * Used by tests and by the realistic-scale estimate; never by the running app.
 */
import type { PlanetDescriptor } from '../types'
import { buildTileBuffersFor, skirtDepthFor, type TileBuffers } from './tileBuffers'
import { morphFactor, type TileQuadtree } from './quadtree'
import { faceFrame, tileAt, tileKey, type TileId } from './tileGeometry'

export type V3 = { x: number; y: number; z: number }

export class SyncTiles {
  readonly cache = new Map<string, TileBuffers>()
  constructor(
    readonly desc: PlanetDescriptor,
    readonly tree: TileQuadtree,
    readonly skirtDepth = (level: number) => skirtDepthFor(tree.spacing(level)),
  ) {}

  get(t: TileId): TileBuffers {
    const k = tileKey(t)
    let b = this.cache.get(k)
    if (!b) {
      b = buildTileBuffersFor(this.desc, t, this.tree.segments, this.skirtDepth(t.level))
      this.cache.set(k, b)
    }
    return b
  }

  /** Selection with every tile ready (built on demand). */
  select(focus: V3) {
    return this.tree.select(focus, (key) => {
      const [face, level, ix, iy] = key.split(':').map(Number)
      this.get({ face, level, ix, iy })
      return true
    })
  }
}

/** Rendered (morphed) planet-centred position of vertex `v` of a tile. `morph = false` → factor 0. */
export function renderedVertex(b: TileBuffers, v: number, tree: TileQuadtree, focus: V3, morph: boolean, out: number[]): number[] {
  const c = b.centre
  const px = c[0] + b.positions[v * 3]
  const py = c[1] + b.positions[v * 3 + 1]
  const pz = c[2] + b.positions[v * 3 + 2]
  const f = morph ? morphFactor(Math.hypot(px - focus.x, py - focus.y, pz - focus.z), tree.morphRange(b.tile.level)) : 0
  out[0] = px + (c[0] + b.morphPositions[v * 3] - px) * f
  out[1] = py + (c[1] + b.morphPositions[v * 3 + 1] - py) * f
  out[2] = pz + (c[2] + b.morphPositions[v * 3 + 2] - pz) * f
  return out
}

function segPointDistance(p: number[], a: number[], b: number[]): number {
  const abx = b[0] - a[0]
  const aby = b[1] - a[1]
  const abz = b[2] - a[2]
  const apx = p[0] - a[0]
  const apy = p[1] - a[1]
  const apz = p[2] - a[2]
  const ll = abx * abx + aby * aby + abz * abz
  let t = ll > 0 ? (apx * abx + apy * aby + apz * abz) / ll : 0
  t = t < 0 ? 0 : t > 1 ? 1 : t
  return Math.hypot(apx - abx * t, apy - aby * t, apz - abz * t)
}

export interface CrackReport {
  /** Largest distance from a tile-edge vertex to the nearest edge of another drawn tile, metres. */
  maxGap: number
  /** Edge vertices checked. */
  vertices: number
  /** Tiles that touch a tile of another level. */
  mixedLevelEdges: number
}

/**
 * Crack metric: every edge vertex of every drawn tile must lie on the (rendered) edge polyline of
 * some other drawn tile; the surface is closed, so every edge is shared. Gap > 0 is a crack.
 */
export function crackReport(tiles: TileBuffers[], tree: TileQuadtree, focus: V3, morph: boolean): CrackReport {
  const N = tree.segments
  const cell = tree.size(0) / N + 2 * tree.maxHeight + 1 // ≥ the longest edge segment
  const buckets = new Map<string, { tile: number; a: number[]; b: number[] }[]>()
  const cellOf = (p: number[]) => [Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell)]
  const edgeLoops: number[][][] = []
  const edgeIdx = (i: number, j: number) => j * (N + 1) + i
  const loopIndices: number[] = []
  for (let t = 0; t <= N; t++) loopIndices.push(edgeIdx(t, 0))
  for (let t = 1; t <= N; t++) loopIndices.push(edgeIdx(N, t))
  for (let t = N - 1; t >= 0; t--) loopIndices.push(edgeIdx(t, N))
  for (let t = N - 1; t >= 1; t--) loopIndices.push(edgeIdx(0, t))

  tiles.forEach((b, ti) => {
    const pts = loopIndices.map((v) => renderedVertex(b, v, tree, focus, morph, [0, 0, 0]))
    edgeLoops.push(pts)
    for (let k = 0; k < pts.length; k++) {
      const a = pts[k]
      const c = pts[(k + 1) % pts.length]
      const seg = { tile: ti, a, b: c }
      const keys = new Set([cellOf(a).join(','), cellOf(c).join(',')])
      for (const key of keys) {
        let list = buckets.get(key)
        if (!list) buckets.set(key, (list = []))
        list.push(seg)
      }
    }
  })

  let maxGap = 0
  let vertices = 0
  const levelOf = tiles.map((b) => b.tile.level)
  const mixed = new Set<number>()
  edgeLoops.forEach((pts, ti) => {
    for (const p of pts) {
      vertices++
      const [cx, cy, cz] = cellOf(p)
      let best = Infinity
      let bestTile = -1
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++) {
            const list = buckets.get(`${cx + dx},${cy + dy},${cz + dz}`)
            if (!list) continue
            for (const s of list) {
              if (s.tile === ti) continue
              const d = segPointDistance(p, s.a, s.b)
              if (d < best) {
                best = d
                bestTile = s.tile
              }
            }
          }
      if (bestTile >= 0 && levelOf[bestTile] !== levelOf[ti]) mixed.add(ti)
      if (best > maxGap) maxGap = best
    }
  })
  return { maxGap, vertices, mixedLevelEdges: mixed.size }
}

/**
 * Distance from the planet centre to the RENDERED surface along direction `d` (drawn leaves only),
 * by intersecting the ray with the morphed triangle under it. Returns NaN if no leaf covers `d`.
 */
export function renderedRadius(
  d: V3,
  leaves: Map<string, TileBuffers>,
  tree: TileQuadtree,
  focus: V3,
  morph: boolean,
): number {
  const N = tree.segments
  for (let level = tree.maxLevel; level >= 0; level--) {
    const t = tileAt(d, level)
    const b = leaves.get(tileKey(t))
    if (!b) continue
    // Fractional lattice coordinates of d inside the tile.
    const f = faceFrame(t.face)
    const v = [d.x, d.y, d.z]
    const ax = Math.abs(v[f.axis])
    const s = (Math.atan(v[f.uAxis] / ax) * 4) / Math.PI
    const u = (Math.atan(v[f.vAxis] / ax) * 4) / Math.PI
    const total = N * 2 ** level
    const gi = ((s + 1) / 2) * total - t.ix * N
    const gj = ((u + 1) / 2) * total - t.iy * N
    const i = Math.max(0, Math.min(N - 1, Math.floor(gi)))
    const j = Math.max(0, Math.min(N - 1, Math.floor(gj)))
    const idx = (a: number, c: number) => c * (N + 1) + a
    const A = renderedVertex(b, idx(i, j), tree, focus, morph, [0, 0, 0])
    const C = renderedVertex(b, idx(i + 1, j + 1), tree, focus, morph, [0, 0, 0])
    const third = gi - i >= gj - j ? idx(i + 1, j) : idx(i, j + 1)
    const B = renderedVertex(b, third, tree, focus, morph, [0, 0, 0])
    // Ray from origin along d: r = (n·A) / (n·d).
    const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]]
    const e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]]
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
    const len = Math.hypot(d.x, d.y, d.z)
    return (n[0] * A[0] + n[1] * A[1] + n[2] * A[2]) / ((n[0] * d.x + n[1] * d.y + n[2] * d.z) / len)
  }
  return NaN
}
