/**
 * Three-free planet mesh buffers: the part of a mesh build that is pure arithmetic, so it can run in
 * a Web Worker. The worker regenerates the descriptor from (seed, params): `generatePlanet` is
 * deterministic, and a descriptor holds functions, which cannot cross `postMessage`.
 */
import { generatePlanet } from './generatePlanet'
import { buildPlanetGeometryData } from './cubeSphere'
import type { PlanetDetail, PlanetParams } from './types'

/** Structured-clone safe: everything a worker needs to rebuild one planet at one detail. */
export interface PlanetBuildRequest {
  seed: number | string
  params: PlanetParams
  detail: PlanetDetail
}

export interface PlanetBuffers {
  /** Normalised seed (descriptor.seed). */
  seed: number
  segments: number
  positions: Float32Array
  normals: Float32Array
  colors: Float32Array
  indices: Uint32Array
}

/**
 * Area-weighted vertex normals of an indexed triangle mesh: the same rule as three's
 * `BufferGeometry.computeVertexNormals` (sum of unnormalised face normals, then normalise).
 */
export function computeVertexNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
  const n = new Float32Array(positions.length)
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3
    const b = indices[t + 1] * 3
    const c = indices[t + 2] * 3
    const abx = positions[b] - positions[a]
    const aby = positions[b + 1] - positions[a + 1]
    const abz = positions[b + 2] - positions[a + 2]
    const acx = positions[c] - positions[a]
    const acy = positions[c + 1] - positions[a + 1]
    const acz = positions[c + 2] - positions[a + 2]
    // (c - b) × (a - b) in three; ab × ac is the same vector.
    const nx = aby * acz - abz * acy
    const ny = abz * acx - abx * acz
    const nz = abx * acy - aby * acx
    for (const v of [a, b, c]) {
      n[v] += nx
      n[v + 1] += ny
      n[v + 2] += nz
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    const len = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1
    n[i] /= len
    n[i + 1] /= len
    n[i + 2] /= len
  }
  return n
}

export function buildPlanetBuffers(req: PlanetBuildRequest): PlanetBuffers {
  const desc = generatePlanet(req.seed, req.params)
  const d = buildPlanetGeometryData(desc, req.detail)
  return {
    seed: desc.seed,
    segments: d.segments,
    positions: d.positions,
    normals: computeVertexNormals(d.positions, d.indices),
    colors: d.colors,
    indices: d.indices,
  }
}

/** The ArrayBuffers to transfer (not copy) across `postMessage`. */
export const transferablesOf = (b: PlanetBuffers): ArrayBuffer[] => [
  b.positions.buffer as ArrayBuffer,
  b.normals.buffer as ArrayBuffer,
  b.colors.buffer as ArrayBuffer,
  b.indices.buffer as ArrayBuffer,
]
