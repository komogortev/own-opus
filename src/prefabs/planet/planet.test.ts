import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildMesh } from './buildMesh'
import { buildPlanetGeometryData, cubeSphereTriangles, DETAIL_SEGMENTS } from './cubeSphere'
import { generatePlanet } from './generatePlanet'
import type { PlanetDescriptor, PlanetParams } from './types'
import { hashFloat32 } from '../random'
import type { PlanetGeometryData } from './cubeSphere'

const PARAMS: PlanetParams = { radius: 100, surfaceGravity: 9.81 }

const meshHash = (seed: number | string, detail: 'low' | 'mid' | 'high' | number = 'mid', params = PARAMS) =>
  hashFloat32(buildPlanetGeometryData(generatePlanet(seed, params), detail).positions)

/** The "different seeds look different" check. Throws when the two meshes are byte-identical. */
function assertDistinctMeshes(seedA: number | string, seedB: number | string): void {
  const a = meshHash(seedA)
  const b = meshHash(seedB)
  if (a === b) throw new Error(`meshes for seeds ${seedA} and ${seedB} are identical (${a})`)
}

/** Largest |vertex radius − (radius + heightAt(vertex direction))| over the mesh. */
function maxHeightError(desc: PlanetDescriptor, data: PlanetGeometryData): number {
  let worst = 0
  const p = data.positions
  for (let i = 0; i < p.length; i += 3) {
    const d = { x: p[i], y: p[i + 1], z: p[i + 2] }
    const r = Math.hypot(d.x, d.y, d.z)
    worst = Math.max(worst, Math.abs(r - (desc.radius + desc.heightAt(d))))
  }
  return worst
}

afterEach(() => vi.restoreAllMocks())

describe('generatePlanet determinism', () => {
  it('same seed → identical position-buffer hash (twice, fresh generators)', () => {
    expect(meshHash(42)).toBe(meshHash(42))
    expect(meshHash('kepler-b', 'low')).toBe(meshHash('kepler-b', 'low'))
  })

  it('different seed → different hash', () => {
    expect(() => assertDistinctMeshes(1, 2)).not.toThrow()
    expect(() => assertDistinctMeshes('alpha', 'beta')).not.toThrow()
  })

  it('known positive: forcing equal seeds makes the "different" check fail', () => {
    expect(() => assertDistinctMeshes(7, 7)).toThrow(/identical/)
  })

  it('never calls Math.random', () => {
    const spy = vi.spyOn(Math, 'random')
    buildPlanetGeometryData(generatePlanet(99, PARAMS), 'mid')
    expect(spy).not.toHaveBeenCalled()
  })

  it('known positive: the Math.random spy does detect a call', () => {
    const spy = vi.spyOn(Math, 'random')
    Math.random()
    expect(spy).toHaveBeenCalled()
  })

  it('terrain is not flat and stays within [0, maxHeight]', () => {
    const desc = generatePlanet(3, PARAMS)
    const data = buildPlanetGeometryData(desc, 'mid')
    let lo = Infinity
    let hi = -Infinity
    for (let i = 0; i < data.positions.length; i += 3) {
      const r = Math.hypot(data.positions[i], data.positions[i + 1], data.positions[i + 2])
      lo = Math.min(lo, r)
      hi = Math.max(hi, r)
    }
    expect(lo).toBeGreaterThanOrEqual(desc.radius - 1e-3)
    expect(hi).toBeLessThanOrEqual(desc.radius + desc.maxHeight + 1e-3)
    expect(hi - lo).toBeGreaterThan(desc.maxHeight * 0.2)
  })
})

describe('physical props', () => {
  const EPS = 1e-9

  it('surfaceGravity = G·M/r² (mass derived from requested g)', () => {
    const d = generatePlanet(1, { radius: 250, G: 0.5, surfaceGravity: 12 })
    const expected = (d.G * d.mass) / (d.radius * d.radius)
    expect(Math.abs(d.surfaceGravity - expected) / expected).toBeLessThan(EPS)
    expect(Math.abs(d.surfaceGravity - 12)).toBeLessThan(1e-9)
    expect(d.gravityAt(d.radius)).toBeCloseTo(d.surfaceGravity, 12)
  })

  it('surfaceGravity = G·M/r² (g derived from given mass)', () => {
    const d = generatePlanet(1, { radius: 80, G: 2, mass: 5000 })
    expect(Math.abs(d.surfaceGravity - (2 * 5000) / (80 * 80))).toBeLessThan(EPS)
  })

  it('known positive: the epsilon check rejects a wrong g', () => {
    const d = generatePlanet(1, { radius: 80, G: 2, mass: 5000 })
    const wrong = (d.G * d.mass) / d.radius // forgot to square r
    expect(Math.abs(d.surfaceGravity - wrong) / wrong).toBeGreaterThan(EPS)
  })

  it('rejects both mass and surfaceGravity', () => {
    expect(() => generatePlanet(1, { radius: 10, mass: 1, surfaceGravity: 1 })).toThrow(/not both/)
  })

  it('soiRadius: Laplace with a parent, factor without, and never inside the mountains', () => {
    const lone = generatePlanet(1, { radius: 100 })
    expect(lone.soiRadius).toBe(800)
    const d = generatePlanet(1, { radius: 100, mass: 1e6, parent: { mass: 1e9, orbitRadius: 50_000 } })
    expect(d.soiRadius).toBeCloseTo(50_000 * Math.pow(1e-3, 0.4), 6)
    const tight = generatePlanet(1, { radius: 100, mass: 1, parent: { mass: 1e12, orbitRadius: 1000 } })
    expect(tight.soiRadius).toBeGreaterThan(tight.radius + tight.maxHeight)
  })
})

describe('heightAt agrees with the mesh', () => {
  it.each(['low', 'mid', 'high'] as const)('every displaced vertex at %s detail', (detail) => {
    const desc = generatePlanet(11, PARAMS)
    expect(maxHeightError(desc, buildPlanetGeometryData(desc, detail))).toBeLessThan(1e-3)
  })

  it('known positive: a vertex moved by 0.05 units is caught', () => {
    const desc = generatePlanet(11, PARAMS)
    const data = buildPlanetGeometryData(desc, 'low')
    const k = 3 * 17
    const r = Math.hypot(data.positions[k], data.positions[k + 1], data.positions[k + 2])
    const s = (r + 0.05) / r
    data.positions[k] *= s
    data.positions[k + 1] *= s
    data.positions[k + 2] *= s
    expect(maxHeightError(desc, data)).toBeGreaterThan(1e-3)
  })

  it('heightAt ignores direction length', () => {
    const desc = generatePlanet(5, PARAMS)
    const d = { x: 0.3, y: -0.7, z: 0.2 }
    const big = { x: d.x * 1234, y: d.y * 1234, z: d.z * 1234 }
    expect(desc.heightAt(big)).toBe(desc.heightAt(d))
  })

  it('heightmap input drives the elevation (equirectangular, north row = top)', () => {
    // 4×2 map: north half 255 (peak), south half 0 (sea floor).
    const map = { width: 4, height: 2, data: [255, 255, 255, 255, 0, 0, 0, 0] }
    const d = generatePlanet(1, { radius: 100, heightmap: map })
    // north is −Y (PLANET_NORTH_Y): the system spins +X → +Z, clockwise seen from +Y
    expect(d.heightAt({ x: 0, y: -1, z: 0 })).toBeCloseTo(d.maxHeight, 6)
    expect(d.heightAt({ x: 0, y: 1, z: 0 })).toBe(0)
  })
})

describe('mesh topology', () => {
  it.each(Object.entries(DETAIL_SEGMENTS))('%s: 12·n² triangles, shared edges welded (V = 6n² + 2)', (_name, n) => {
    const data = buildPlanetGeometryData(generatePlanet(1, PARAMS), n)
    expect(data.indices.length / 3).toBe(cubeSphereTriangles(n))
    expect(data.positions.length / 3).toBe(6 * n * n + 2)
  })

  it('every triangle faces outward', () => {
    const data = buildPlanetGeometryData(generatePlanet(1, PARAMS), 16)
    const p = data.positions
    const ix = data.indices
    let inward = 0
    for (let t = 0; t < ix.length; t += 3) {
      const [a, b, c] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3]
      const e1 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]]
      const e2 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]
      const nrm = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
      const cen = [p[a] + p[b] + p[c], p[a + 1] + p[b + 1] + p[c + 1], p[a + 2] + p[b + 2] + p[c + 2]]
      if (nrm[0] * cen[0] + nrm[1] * cen[1] + nrm[2] * cen[2] <= 0) inward++
    }
    expect(inward).toBe(0)
  })

  it('buildMesh: toon material with vertex colours, dispose is idempotent', () => {
    const pm = buildMesh(generatePlanet(1, PARAMS), 'low')
    expect(pm.mesh.material.type).toBe('MeshToonMaterial')
    expect(pm.mesh.material.vertexColors).toBe(true)
    expect(pm.mesh.material.gradientMap).not.toBeNull()
    expect(pm.mesh.geometry.getAttribute('color').count).toBe(pm.mesh.geometry.getAttribute('position').count)
    expect(pm.triangles).toBe(768)
    const onDispose = vi.fn()
    pm.mesh.geometry.addEventListener('dispose', onDispose)
    pm.dispose()
    pm.dispose()
    expect(onDispose).toHaveBeenCalledTimes(1)
  })
})
