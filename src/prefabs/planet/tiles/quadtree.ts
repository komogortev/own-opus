/**
 * Tile quadtree selection with CDLOD-style distance ranges (three-free, pure given its inputs).
 *
 * Distances are measured from a FOCUS point (the player, not the camera), in planet-centred metres.
 * Let size(L) = tileArc(R + maxHeight, L).
 *   split    : a tile splits when dist(focus, its bounding sphere) < splitK · size(L)
 *              (and stays split until > splitK · size(L) · hysteresis), once all 4 children are built.
 *   morph(L) : per vertex, factor = clamp((|v − focus| − start) / (end − start)), with
 *              end = 2 · splitK · size(L) = splitK · size(L−1) and start = morphStartK · size(L).
 *
 * Why this has no cracks and no pop (the tests check it numerically, see quadtree.test.ts):
 *  - a fine tile (L) next to a coarse one (L−1): the coarse tile did not split, so every point of it,
 *    the shared edge included, is ≥ splitK·size(L−1) = end(L) from the focus → the fine edge is fully
 *    morphed onto the coarse grid. The coarse edge is within splitK·size(L−1)·hyst + diameter(L−1)
 *    < start(L−1) of the focus → unmorphed. Both sides show the same polyline.
 *  - at a split, every child vertex is ≥ end(L+1) away (morph 1, i.e. the parent's surface) and the
 *    parent was unmorphed there, so the swap changes nothing on screen; morph then eases in as the
 *    focus approaches. A merge is the same in reverse.
 * Both need start(L) > splitK·hyst + diameter/size; `morphStartK` defaults to leave that margin.
 */
import { childrenOf, faceFrame, latticeDir, rootTiles, tileArc, tileKey, type TileId } from './tileGeometry'

export interface QuadtreeParams {
  /** Sea-level radius, metres. */
  radius: number
  /** Highest terrain above sea level, metres. */
  maxHeight: number
  maxLevel: number
  /** Segments per tile edge (even). */
  segments: number
  splitK?: number
  hysteresis?: number
  /** Children are requested (built ahead) when dist < split distance × preload. */
  preload?: number
  morphStartK?: number
}

export interface Bounds {
  x: number
  y: number
  z: number
  r: number
}

export interface Selection {
  /** Tiles to draw this frame (the quadtree's visible leaves). */
  leaves: TileId[]
  /** Tiles currently split (their children, or deeper, are drawn). */
  split: TileId[]
  /** Ready children inside the preload band but not drawn yet: keep them (do not evict). */
  preloaded: TileId[]
  /** Tiles that need a build, coarsest then nearest first. */
  wanted: { tile: TileId; distance: number }[]
  /** Tiles visited (selection cost). */
  visited: number
}

export class TileQuadtree {
  readonly radius: number
  readonly maxHeight: number
  readonly maxLevel: number
  readonly segments: number
  readonly splitK: number
  readonly hysteresis: number
  readonly preload: number
  readonly morphStartK: number
  private boundsCache = new Map<string, Bounds>()
  private splitKeys = new Set<string>()

  constructor(p: QuadtreeParams) {
    this.radius = p.radius
    this.maxHeight = p.maxHeight
    this.maxLevel = p.maxLevel
    this.segments = p.segments
    this.splitK = p.splitK ?? 3
    this.hysteresis = p.hysteresis ?? 1.05
    this.preload = p.preload ?? 1.35
    this.morphStartK = p.morphStartK ?? 5
    const end = 2 * this.splitK
    if (!(this.morphStartK < end)) throw new Error(`morphStartK (${this.morphStartK}) must be < 2·splitK (${end})`)
  }

  /** Longest tile edge at `level`, metres (at the highest terrain). */
  size(level: number): number {
    return tileArc(this.radius + this.maxHeight, level)
  }

  /** Grid spacing of a tile at `level`, metres. */
  spacing(level: number): number {
    return this.size(level) / this.segments
  }

  /** [start, end] of the per-vertex morph ramp for tiles of `level`, metres from the focus. */
  morphRange(level: number): [number, number] {
    const s = this.size(level)
    return [this.morphStartK * s, 2 * this.splitK * s]
  }

  splitDistance(level: number): number {
    return this.splitK * this.size(level)
  }

  /**
   * Conservative bounding sphere: 5×5 lattice directions at sea level and at maxHeight, plus the
   * arc bulge between samples.
   */
  bounds(t: TileId): Bounds {
    const key = tileKey(t)
    const hit = this.boundsCache.get(key)
    if (hit) return hit
    const frame = faceFrame(t.face)
    const total = 4 * 2 ** t.level
    const dir = [0, 0, 0]
    const pts: number[][] = []
    const rIn = this.radius
    const rOut = this.radius + this.maxHeight
    for (let j = 0; j <= 4; j++)
      for (let i = 0; i <= 4; i++) {
        latticeDir(frame, t.ix * 4 + i, t.iy * 4 + j, total, dir)
        pts.push([dir[0] * rIn, dir[1] * rIn, dir[2] * rIn], [dir[0] * rOut, dir[1] * rOut, dir[2] * rOut])
      }
    let cx = 0
    let cy = 0
    let cz = 0
    for (const p of pts) {
      cx += p[0]
      cy += p[1]
      cz += p[2]
    }
    cx /= pts.length
    cy /= pts.length
    cz /= pts.length
    let r = 0
    for (const p of pts) r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cy, p[2] - cz))
    const halfStep = (this.size(t.level) / 4 / rOut) / 2 // radians between samples, halved
    r += rOut * (1 - Math.cos(halfStep)) + 1e-6 * rOut
    const b = { x: cx, y: cy, z: cz, r }
    this.boundsCache.set(key, b)
    if (this.boundsCache.size > 200_000) this.boundsCache.clear()
    return b
  }

  boundsDistance(t: TileId, f: { x: number; y: number; z: number }): number {
    const b = this.bounds(t)
    return Math.max(0, Math.hypot(f.x - b.x, f.y - b.y, f.z - b.z) - b.r)
  }

  /**
   * Picks the tiles to draw for `focus`. `isReady(key)` says whether a tile's buffers exist: a tile
   * splits only when all 4 children are ready, so the drawn set never has holes.
   */
  select(focus: { x: number; y: number; z: number }, isReady: (key: string) => boolean): Selection {
    const leaves: TileId[] = []
    const split: TileId[] = []
    const wanted: { tile: TileId; distance: number }[] = []
    const preloaded: TileId[] = []
    const nextSplit = new Set<string>()
    let visited = 0

    const visit = (t: TileId) => {
      visited++
      const key = tileKey(t)
      const d = this.boundsDistance(t, focus)
      const canSplit = t.level < this.maxLevel
      const threshold = this.splitDistance(t.level) * (this.splitKeys.has(key) ? this.hysteresis : 1)
      if (canSplit && d < threshold * this.preload) {
        for (const c of childrenOf(t)) {
          const ck = tileKey(c)
          if (!isReady(ck)) wanted.push({ tile: c, distance: this.boundsDistance(c, focus) })
          else preloaded.push(c)
        }
      }
      const kids = canSplit && d < threshold ? childrenOf(t) : null
      if (kids && kids.every((c) => isReady(tileKey(c)))) {
        nextSplit.add(key)
        split.push(t)
        for (const c of kids) visit(c)
      } else {
        leaves.push(t)
      }
    }

    for (const root of rootTiles()) {
      if (isReady(tileKey(root))) visit(root)
      else wanted.push({ tile: root, distance: this.boundsDistance(root, focus) })
    }
    this.splitKeys = nextSplit
    wanted.sort((a, b) => a.tile.level - b.tile.level || a.distance - b.distance)
    return { leaves, split, preloaded, wanted, visited }
  }
}

/** CPU copy of the shader's morph factor (`tileMaterial.ts`). */
export function morphFactor(distance: number, range: [number, number]): number {
  const t = (distance - range[0]) / (range[1] - range[0])
  return t < 0 ? 0 : t > 1 ? 1 : t
}
