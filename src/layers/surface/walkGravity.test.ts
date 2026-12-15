/**
 * Walk gravity (owner 2026-12-08: "Yes, walk at 9.81"): pseudo-real scales a planet's gravity × 1/100 so its orbits
 * run in real time; on the ground (the surface layer: walker, dropped objects) the real value applies.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { PSEUDO_REAL, TOY } from '@/universe/profiles'
import { prepareProfile } from '@/universe/activeProfile'
import { planetDescriptor } from '@/universe/scale'
import { SurfaceLayer } from './SurfaceLayer'

const walkerG = (layer: SurfaceLayer) => {
  const p = layer.walker.position.length() > 0 ? layer.walker.position : new Vector3(0, layer.desc.radius, 0)
  return (layer.walker as unknown as { gravityAt(p: Vector3): number }).gravityAt(p)
}

describe('walk gravity on a pseudo-real planet', () => {
  beforeAll(async () => void (await prepareProfile(PSEUDO_REAL)))
  it('known positive: the orbit gravity of pseudo-real Earth is 1/100 of real (what a walker would feel without walkGravity)', () => {
    expect(planetDescriptor(PSEUDO_REAL.planets[0], 1).surfaceGravity).toBeCloseTo(0.098, 3)
  })

  it('the walker on pseudo-real Earth feels ≈ 9.8 m/s²; the orbit keeps 0.098', async () => {
    const earth = PSEUDO_REAL.planets[0]
    const layer = await SurfaceLayer.create({ service: new ManualTileBuildService(), spec: earth, haze: false })
    expect(layer.desc.surfaceGravity).toBeCloseTo(9.8, 1)
    expect(walkerG(layer)).toBeGreaterThan(9.7)
    expect(walkerG(layer)).toBeLessThan(9.85)
    expect(earth.surfaceGravity).toBeCloseTo(0.098, 3)
    layer.dispose()
  })

  it('toy has no walk gravity of its own: the ground and the orbit agree', () => {
    for (const p of TOY.planets) expect(p.walkGravity).toBeUndefined()
  })
})
