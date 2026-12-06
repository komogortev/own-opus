import { describe, expect, it } from 'vitest'
import { BufferAttribute, BufferGeometry } from 'three'
import { buildPlanetBuffers, computeVertexNormals } from './buffers'
import { buildPlanetGeometryData } from './cubeSphere'
import { generatePlanet } from './generatePlanet'
import { hashFloat32 } from '../random'

describe('worker-side planet buffers', () => {
  it('normals match three computeVertexNormals', () => {
    const d = buildPlanetGeometryData(generatePlanet(4, { radius: 10 }), 'mid')
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(d.positions, 3))
    g.setIndex(new BufferAttribute(d.indices, 1))
    g.computeVertexNormals()
    const ref = g.getAttribute('normal').array as Float32Array
    const ours = computeVertexNormals(d.positions, d.indices)
    let worst = 0
    for (let i = 0; i < ours.length; i++) worst = Math.max(worst, Math.abs(ours[i] - ref[i]))
    expect(worst).toBeLessThan(1e-5)
    // Known positive: the comparison detects a wrong normal.
    ours[0] = -ours[0] + 0.5
    let bad = 0
    for (let i = 0; i < ours.length; i++) bad = Math.max(bad, Math.abs(ours[i] - ref[i]))
    expect(bad).toBeGreaterThan(1e-3)
  })

  it('rebuilding from (seed, params) gives the same positions as the descriptor path', () => {
    const params = { radius: 14 }
    const a = buildPlanetBuffers({ seed: 4, params, detail: 'mid' })
    const b = buildPlanetGeometryData(generatePlanet(4, params), 'mid')
    expect(hashFloat32(a.positions)).toBe(hashFloat32(b.positions))
    // Negative control: another seed differs.
    expect(hashFloat32(buildPlanetBuffers({ seed: 1, params, detail: 'mid' }).positions)).not.toBe(hashFloat32(b.positions))
  })

  it('the request is structured-clone safe (it must cross postMessage)', () => {
    const req = { seed: 4, params: { radius: 14 }, detail: 'high' as const }
    expect(structuredClone(req)).toEqual(req)
  })
})
