import { describe, expect, it } from 'vitest'
import type { BufferGeometry, Material, Mesh, MeshToonMaterial } from 'three'
import { SystemLayer } from './SystemLayer'
import { PLANETS } from './bodies'
import type { LayerState } from '../contract'
import { ManualBuildService } from '../../prefabs/planet/buildService'

const state = (simTime: number, pos: [number, number, number]): LayerState => ({
  simTime,
  camera: { position: pos, quaternion: [0, 0, 0, 1] },
})

describe('SystemLayer contract', () => {
  it('enter → exit round-trips state in metres', () => {
    const layer = new SystemLayer()
    layer.enter(state(12.5, [250_000, -50_000, 7_500]))
    // Layer units = metres / 250 (S3c).
    expect(layer.camera.position.x).toBeCloseTo(1000, 6)
    const out = layer.exit()
    expect(out.simTime).toBe(12.5)
    expect(out.camera.position[0]).toBeCloseTo(250_000, 2)
    expect(out.camera.position[1]).toBeCloseTo(-50_000, 2)
    layer.dispose()
  })

  it('tick advances simTime only while active and only for dt > 0', () => {
    const layer = new SystemLayer()
    layer.tick(1)
    expect(layer.describe().simTime).toBe(0) // not active yet
    layer.enter(state(0, [0, 0, 0]))
    layer.tick(1 / 60)
    layer.tick(0)
    layer.tick(-5)
    expect(layer.describe().simTime).toBeCloseTo(1 / 60, 12)
    layer.exit()
    layer.tick(1)
    expect(layer.describe().simTime).toBeCloseTo(1 / 60, 12)
    layer.dispose()
  })

  it('a planet is back at its start position after one period of fixed ticks', () => {
    const layer = new SystemLayer()
    layer.enter(state(0, [0, 0, 0]))
    const id = PLANETS[0].id
    const start = layer.describe().bodies.find((b) => b.id === id)!.positionM
    const steps = Math.round(PLANETS[0].orbit.period * 60)
    for (let i = 0; i < steps; i++) layer.tick(1 / 60)
    const end = layer.describe().bodies.find((b) => b.id === id)!.positionM
    expect(Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2])).toBeLessThan(1) // < 1 m
    // Negative control: half a period later the planet is far away.
    for (let i = 0; i < steps / 2; i++) layer.tick(1 / 60)
    const away = layer.describe().bodies.find((b) => b.id === id)!.positionM
    expect(Math.hypot(away[0] - end[0], away[1] - end[1], away[2] - end[2])).toBeGreaterThan(1e5) // ≈ 2 × 100 km
    layer.dispose()
  })

  it('describe is pure and JSON-safe', () => {
    const layer = new SystemLayer()
    layer.enter(state(3, [0, 0, 0]))
    const a = JSON.stringify({ ...layer.describe(), params: undefined })
    const b = JSON.stringify({ ...layer.describe(), params: undefined })
    expect(a).toBe(b)
    expect(layer.describe().bodies.map((x) => x.id)).toEqual(['star', ...PLANETS.map((p) => p.id)])
    layer.dispose()
  })

  it('dispose frees every geometry and material it created', () => {
    const layer = new SystemLayer()
    const geos = new Set<BufferGeometry>()
    const mats = new Set<Material>()
    layer.scene.traverse((o) => {
      const m = o as Mesh
      if (m.geometry) geos.add(m.geometry)
      if (m.material) mats.add(m.material as Material)
    })
    // Known positive for the counter: the scene does hold resources.
    expect(geos.size).toBe(1 + PLANETS.length * 2 + 1) // star, planets, orbit lines, starfield
    let freedG = 0
    let freedM = 0
    geos.forEach((g) => g.addEventListener('dispose', () => freedG++))
    mats.forEach((m) => m.addEventListener('dispose', () => freedM++))
    const planetMesh = layer.scene.getObjectByName(PLANETS[0].id)!.children[0] as Mesh
    const ramp = planetMesh.material as MeshToonMaterial
    let freedT = 0
    ramp.gradientMap!.addEventListener('dispose', () => freedT++)
    layer.dispose()
    expect(freedG).toBe(geos.size)
    expect(freedM).toBe(mats.size)
    expect(freedT).toBe(1) // gradient map is not freed by material.dispose()
    expect(layer.scene.children.length).toBe(0)
  })
})

describe('SystemLayer planet detail', () => {
  const tris = (layer: SystemLayer, id: string) => {
    const m = layer.scene.getObjectByName(id)!.children[0] as Mesh
    const g = m.geometry as BufferGeometry
    return g.index!.count / 3
  }

  it('planets are generator planets: cube-sphere, not the old 32×16 UV sphere', () => {
    const layer = new SystemLayer()
    layer.enter(state(0, [0, 3.5e8, 1.3e9]))
    expect(layer.planetLevels()).toEqual(Object.fromEntries(PLANETS.map((p) => [p.id, 'low'])))
    expect(tris(layer, PLANETS[0].id)).toBe(12 * 8 * 8) // low cube-sphere = 768
    expect(tris(layer, PLANETS[0].id)).not.toBe(32 * 16 * 2 - 2 * 32) // UV sphere would be 960
    layer.dispose()
  })

  it('a close camera raises the planet to high once its build lands; far again drops and evicts it', async () => {
    const service = new ManualBuildService()
    const layer = new SystemLayer({ buildService: service })
    layer.enter(state(0, [0, 3.5e8, 1.3e9]))
    const id = PLANETS[0].id
    const pos = layer.describe().bodies.find((b) => b.id === id)!.positionM
    const u = layer.params.unitsPerMetre
    const r = PLANETS[0].radiusM
    // 2.5 radii away: fraction ≈ 0.4/tan(30°) ≈ 0.69 → high.
    layer.camera.position.set(pos[0] * u, pos[1] * u, (pos[2] + 2.5 * r) * u)
    layer.resetMotion()
    layer.tick(1e-6)
    // Anti-hitch guard: the tick did not build high on its own path. (Checkpoint-1 code built it
    // here synchronously and asserted 'high' at this line: that was the 168 ms frame.)
    expect(layer.planetLevels()[id]).toBe('low')
    expect(service.requested.filter((q) => q.seed === PLANETS[0].seed).map((q) => q.detail)).toEqual(['mid', 'high'])
    await service.flush()
    expect(layer.planetLevels()[id]).toBe('high')
    expect(tris(layer, id)).toBe(12 * 128 * 128)
    expect(layer.scene.getObjectByName(id)!.children.length).toBe(1) // one level shown at a time
    const live = layer.streamerStats().live
    layer.camera.position.set(0, 350, 1300)
    layer.resetMotion()
    layer.tick(1e-6)
    expect(layer.planetLevels()[id]).toBe('low')
    // From the overview planet-a sits at f ≈ 0.0099: below show:mid, above mid's evict edge (0.0075).
    // So high is evicted and mid stays ready for the next approach.
    expect(layer.streamerStats().live).toBe(live - 1)
    expect(layer.planetDetail().find((d) => d.id === id)!.ready).toEqual(['low', 'mid'])
    layer.dispose()
    expect(layer.streamerStats().live).toBe(0)
  })
})
