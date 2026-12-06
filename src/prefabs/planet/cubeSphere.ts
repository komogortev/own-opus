import type { PlanetDescriptor, PlanetDetail } from './types'

/** Segments per cube-face edge for each named detail level. */
export const DETAIL_SEGMENTS = { low: 8, mid: 32, high: 128 } as const

export function resolveSegments(detail: PlanetDetail): number {
  const n = typeof detail === 'number' ? detail : DETAIL_SEGMENTS[detail]
  if (!(Number.isInteger(n) && n >= 1 && n <= 512)) throw new Error(`detail must resolve to an integer in [1, 512], got ${detail}`)
  return n
}

/** Triangle count of a cube-sphere with `segments` per face edge: 6 faces · n² quads · 2. */
export const cubeSphereTriangles = (segments: number) => 12 * segments * segments

/** Raw, three-free geometry buffers. Vertices on shared cube edges are emitted once. */
export interface PlanetGeometryData {
  segments: number
  positions: Float32Array
  /** Unit direction of each vertex (the displacement axis). */
  directions: Float32Array
  colors: Float32Array
  elevations: Float32Array
  indices: Uint32Array
}

/**
 * Subdivided cube-sphere (spherified cube, tan-warped for more even cells), each vertex pushed out
 * along its direction to `descriptor.surfaceRadiusAt(direction)`, coloured by elevation band.
 *
 * Every vertex is keyed by its integer lattice point on the cube surface, so the vertices on
 * shared face edges are computed once and are bit-identical: no seams, no merge tolerance.
 */
export function buildPlanetGeometryData(descriptor: PlanetDescriptor, detail: PlanetDetail): PlanetGeometryData {
  const n = resolveSegments(detail)
  const lattice = new Map<number, number>()
  const pos: number[] = []
  const dirs: number[] = []
  const cols: number[] = []
  const elev: number[] = []
  const idx: number[] = []
  const stride = n + 1
  const warp = (i: number) => Math.tan((-1 + (2 * i) / n) * (Math.PI / 4))

  const vertex = (p: [number, number, number]): number => {
    const key = (p[0] * stride + p[1]) * stride + p[2]
    const hit = lattice.get(key)
    if (hit !== undefined) return hit
    const x = warp(p[0])
    const y = warp(p[1])
    const z = warp(p[2])
    const len = Math.hypot(x, y, z)
    const d = { x: x / len, y: y / len, z: z / len }
    const e = descriptor.elevationAt(d)
    const r = descriptor.surfaceRadiusAt(d)
    const c = descriptor.colorAt(d, e)
    const i = elev.length
    pos.push(d.x * r, d.y * r, d.z * r)
    dirs.push(d.x, d.y, d.z)
    cols.push(c[0], c[1], c[2])
    elev.push(e)
    lattice.set(key, i)
    return i
  }

  for (let axis = 0; axis < 3; axis++) {
    for (const sign of [1, -1]) {
      // (u, v) chosen so u × v points outward along sign·axis → counter-clockwise from outside.
      const b = (axis + 1) % 3
      const c = (axis + 2) % 3
      const uAxis = sign > 0 ? b : c
      const vAxis = sign > 0 ? c : b
      const fixed = sign > 0 ? n : 0
      const at = (i: number, j: number): number => {
        const p: [number, number, number] = [0, 0, 0]
        p[axis] = fixed
        p[uAxis] = i
        p[vAxis] = j
        return vertex(p)
      }
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const a = at(i, j)
          const b1 = at(i + 1, j)
          const c1 = at(i + 1, j + 1)
          const d = at(i, j + 1)
          idx.push(a, b1, c1, a, c1, d)
        }
      }
    }
  }

  return {
    segments: n,
    positions: new Float32Array(pos),
    directions: new Float32Array(dirs),
    colors: new Float32Array(cols),
    elevations: new Float32Array(elev),
    indices: new Uint32Array(idx),
  }
}
