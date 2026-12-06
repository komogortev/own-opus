/**
 * One tile's mesh buffers (three-free, worker-safe), with geomorph targets and skirts.
 *
 * Geomorph: every vertex carries a second position/normal/colour, its place on the PARENT level's
 * surface. A vertex on the parent grid (i, j both even) keeps itself; an odd vertex takes the
 * midpoint of the parent edge or parent-quad diagonal it lies on. The diagonal matches the
 * triangulation (a, b, c) + (a, c, d), so a fully morphed tile is exactly its parent's surface.
 * Even-vertex normals are recomputed with parent spacing (central differences over ±2), so the
 * shading matches the parent too. The shader blends by a per-vertex factor (`tileMorph.ts`).
 *
 * Skirts: each edge gets a strip hanging `skirtDepth` down along −radial, emitted in both windings,
 * so a residual gap (a tile shown while its neighbour waits for a build) shows terrain colour, not sky.
 *
 * Layout: grid vertices first ((N+1)², row-major j·(N+1)+i), then 4·(N+1) skirt vertices. Indices:
 * 6N² grid indices first, then skirts. A collider uses only the grid part (`gridVertexCount`,
 * `gridIndexCount`), unmorphed: the same heights the mesh shows wherever the morph factor is 0.
 *
 * Positions are relative to `centre` (the tile centre direction at sea level), in metres.
 */
import { generatePlanet } from '../generatePlanet'
import type { PlanetDescriptor, PlanetParams } from '../types'
import { faceFrame, latticeDir, tileKey, type TileId } from './tileGeometry'

export interface TileBuildRequest {
  seed: number | string
  params: PlanetParams
  tile: TileId
  /** Segments per tile edge; must be even (odd/even parity defines the parent grid). */
  segments: number
  skirtDepth: number
}

export interface TileBuffers {
  key: string
  tile: TileId
  segments: number
  /** Tile origin in planet-centred metres (float64). */
  centre: [number, number, number]
  positions: Float32Array
  normals: Float32Array
  colors: Float32Array
  morphPositions: Float32Array
  morphNormals: Float32Array
  morphColors: Float32Array
  indices: Uint32Array
  gridVertexCount: number
  gridIndexCount: number
  /** Min / max distance of a grid vertex from the planet centre (metres). */
  minRadius: number
  maxRadius: number
}

export const tileGridTriangles = (segments: number) => 2 * segments * segments

const BORDER = 2

/**
 * Skirt depth for tiles with grid `spacing`: four grid cells. S3b used two; at planet-a's 60 m relief
 * the morph-off gap at a level boundary reaches 2.0 m, deeper than two leaf cells (1.58 m) — S3c.
 */
export const skirtDepthFor = (spacing: number) => 4 * spacing

export function buildTileBuffersFor(desc: PlanetDescriptor, tile: TileId, segments: number, skirtDepth: number): TileBuffers {
  const N = segments
  if (!(Number.isInteger(N) && N >= 2 && N % 2 === 0)) throw new Error(`segments must be an even integer ≥ 2, got ${N}`)
  if (!(skirtDepth >= 0)) throw new Error(`skirtDepth must be ≥ 0, got ${skirtDepth}`)
  const frame = faceFrame(tile.face)
  const total = N * 2 ** tile.level
  const W = N + 1 + 2 * BORDER // extended grid width
  const ext = (i: number, j: number) => (j + BORDER) * W + (i + BORDER)

  // Extended grid: planet-centred positions (float64), colours for the grid only.
  const P = new Float64Array(W * W * 3)
  const D = new Float64Array(W * W * 3)
  const dir = [0, 0, 0]
  const centreDir = latticeDir(frame, tile.ix * N + N / 2, tile.iy * N + N / 2, total, [0, 0, 0])
  const centre: [number, number, number] = [centreDir[0] * desc.radius, centreDir[1] * desc.radius, centreDir[2] * desc.radius]
  for (let j = -BORDER; j <= N + BORDER; j++) {
    for (let i = -BORDER; i <= N + BORDER; i++) {
      latticeDir(frame, tile.ix * N + i, tile.iy * N + j, total, dir)
      const r = desc.surfaceRadiusAt({ x: dir[0], y: dir[1], z: dir[2] })
      const k = ext(i, j) * 3
      P[k] = dir[0] * r
      P[k + 1] = dir[1] * r
      P[k + 2] = dir[2] * r
      D[k] = dir[0]
      D[k + 1] = dir[1]
      D[k + 2] = dir[2]
    }
  }

  const normalAt = (i: number, j: number, step: number, out: number[]): number[] => {
    const a = ext(i + step, j) * 3
    const b = ext(i - step, j) * 3
    const c = ext(i, j + step) * 3
    const d = ext(i, j - step) * 3
    const ux = P[a] - P[b]
    const uy = P[a + 1] - P[b + 1]
    const uz = P[a + 2] - P[b + 2]
    const vx = P[c] - P[d]
    const vy = P[c + 1] - P[d + 1]
    const vz = P[c + 2] - P[d + 2]
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz) || 1
    out[0] = nx / len
    out[1] = ny / len
    out[2] = nz / len
    return out
  }

  const gridCount = (N + 1) * (N + 1)
  const skirtCount = skirtDepth > 0 ? 4 * (N + 1) : 0
  const vCount = gridCount + skirtCount
  const pos = new Float32Array(vCount * 3)
  const nor = new Float32Array(vCount * 3)
  const col = new Float32Array(vCount * 3)
  const mpos = new Float32Array(vCount * 3)
  const mnor = new Float32Array(vCount * 3)
  const mcol = new Float32Array(vCount * 3)

  // Fine normals and colours of the grid; coarse normals of even vertices (parent spacing).
  const fineN = new Float64Array(gridCount * 3)
  const coarseN = new Float64Array(gridCount * 3)
  const colors = new Float64Array(gridCount * 3)
  const g = (i: number, j: number) => j * (N + 1) + i
  const tmp = [0, 0, 0]
  let minRadius = Infinity
  let maxRadius = 0
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const v = g(i, j) * 3
      normalAt(i, j, 1, tmp)
      fineN[v] = tmp[0]
      fineN[v + 1] = tmp[1]
      fineN[v + 2] = tmp[2]
      if (i % 2 === 0 && j % 2 === 0) {
        normalAt(i, j, 2, tmp)
        coarseN[v] = tmp[0]
        coarseN[v + 1] = tmp[1]
        coarseN[v + 2] = tmp[2]
      }
      const k = ext(i, j) * 3
      const dk = { x: D[k], y: D[k + 1], z: D[k + 2] }
      const e = desc.elevationAt(dk)
      const c = desc.colorAt(dk, e)
      colors[v] = c[0]
      colors[v + 1] = c[1]
      colors[v + 2] = c[2]
      const r = Math.hypot(P[k], P[k + 1], P[k + 2])
      if (r < minRadius) minRadius = r
      if (r > maxRadius) maxRadius = r
    }
  }

  // The two (or one) parent-grid vertices whose midpoint is this vertex's morph target.
  const morphPair = (i: number, j: number): [number, number, number, number] => {
    const oi = i % 2 === 1
    const oj = j % 2 === 1
    if (oi && oj) return [i - 1, j - 1, i + 1, j + 1]
    if (oi) return [i - 1, j, i + 1, j]
    if (oj) return [i, j - 1, i, j + 1]
    return [i, j, i, j]
  }

  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const v = g(i, j) * 3
      const k = ext(i, j) * 3
      for (let a = 0; a < 3; a++) {
        pos[v + a] = P[k + a] - centre[a]
        nor[v + a] = fineN[v + a]
        col[v + a] = colors[v + a]
      }
      const [i0, j0, i1, j1] = morphPair(i, j)
      const k0 = ext(i0, j0) * 3
      const k1 = ext(i1, j1) * 3
      const v0 = g(i0, j0) * 3
      const v1 = g(i1, j1) * 3
      let nx = 0
      let ny = 0
      let nz = 0
      for (let a = 0; a < 3; a++) {
        mpos[v + a] = (P[k0 + a] + P[k1 + a]) / 2 - centre[a]
        mcol[v + a] = (colors[v0 + a] + colors[v1 + a]) / 2
      }
      nx = coarseN[v0] + coarseN[v1]
      ny = coarseN[v0 + 1] + coarseN[v1 + 1]
      nz = coarseN[v0 + 2] + coarseN[v1 + 2]
      const len = Math.hypot(nx, ny, nz) || 1
      mnor[v] = nx / len
      mnor[v + 1] = ny / len
      mnor[v + 2] = nz / len
    }
  }

  const idx: number[] = []
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = g(i, j)
      const b = g(i + 1, j)
      const c = g(i + 1, j + 1)
      const d = g(i, j + 1)
      idx.push(a, b, c, a, c, d)
    }
  }
  const gridIndexCount = idx.length

  if (skirtCount > 0) {
    // Edges walked as (i, j) sequences: bottom, right, top, left.
    const edges: [number, number][][] = [
      Array.from({ length: N + 1 }, (_, t) => [t, 0] as [number, number]),
      Array.from({ length: N + 1 }, (_, t) => [N, t] as [number, number]),
      Array.from({ length: N + 1 }, (_, t) => [N - t, N] as [number, number]),
      Array.from({ length: N + 1 }, (_, t) => [0, N - t] as [number, number]),
    ]
    let s = gridCount
    for (const edge of edges) {
      const first = s
      for (const [i, j] of edge) {
        const top = g(i, j)
        const k = ext(i, j) * 3
        for (let a = 0; a < 3; a++) {
          const down = D[k + a] * skirtDepth
          pos[s * 3 + a] = pos[top * 3 + a] - down
          mpos[s * 3 + a] = mpos[top * 3 + a] - down
          nor[s * 3 + a] = nor[top * 3 + a]
          mnor[s * 3 + a] = mnor[top * 3 + a]
          col[s * 3 + a] = col[top * 3 + a]
          mcol[s * 3 + a] = mcol[top * 3 + a]
        }
        s++
      }
      for (let t = 0; t < N; t++) {
        const [i0, j0] = edge[t]
        const [i1, j1] = edge[t + 1]
        const a = g(i0, j0)
        const b = g(i1, j1)
        const c = first + t + 1
        const d = first + t
        idx.push(a, d, c, a, c, b) // one winding
        idx.push(a, c, d, a, b, c) // and the other: visible from both sides
      }
    }
  }

  return {
    key: tileKey(tile),
    tile: { ...tile },
    segments: N,
    centre,
    positions: pos,
    normals: nor,
    colors: col,
    morphPositions: mpos,
    morphNormals: mnor,
    morphColors: mcol,
    indices: new Uint32Array(idx),
    gridVertexCount: gridCount,
    gridIndexCount,
    minRadius,
    maxRadius,
  }
}

// Workers rebuild the descriptor from (seed, params); cache it by that key.
const descCache = new Map<string, PlanetDescriptor>()
/** Cache key of (seed, params): a keyed height map stands in by its key, not its bytes (a 512×256 map is 131,072). */
export function descriptorKey(seed: number | string, params: PlanetParams): string {
  return JSON.stringify([seed, params], (k, v) => (k === 'heightmap' && v && typeof v.key === 'string' ? { key: v.key, maxValue: v.maxValue, w: v.width, h: v.height } : v))
}
export function descriptorFor(seed: number | string, params: PlanetParams): PlanetDescriptor {
  const k = descriptorKey(seed, params)
  let d = descCache.get(k)
  if (!d) {
    d = generatePlanet(seed, params)
    if (descCache.size > 8) descCache.clear()
    descCache.set(k, d)
  }
  return d
}

export function buildTileBuffers(req: TileBuildRequest): TileBuffers {
  return buildTileBuffersFor(descriptorFor(req.seed, req.params), req.tile, req.segments, req.skirtDepth)
}

export const tileTransferables = (b: TileBuffers): ArrayBuffer[] =>
  [b.positions, b.normals, b.colors, b.morphPositions, b.morphNormals, b.morphColors, b.indices].map(
    (a) => a.buffer as ArrayBuffer,
  )
