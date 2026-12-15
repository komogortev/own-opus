// @vitest-environment happy-dom
/**
 * UNIVERSE-RUNTIME S4: the surface is a world part. It is built once and kept across visits, its time is the world's
 * clock, and its sun points where the system layer draws the star from that planet, as seen from the turning ground.
 *
 * Known positive first: the fixed sun of the fixtures (no `sun` option) does not move between two times a quarter
 * turn apart, so the "follows the star" check names it.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { Vector3 } from 'three'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import { WALK_ROUND_PLANET, WALK_ROUND_SEED, WALK_ROUND_TREE } from '@/layers/surface/testPlanet'
import { SystemLayer } from '@/layers/system/SystemLayer'
import { activeProfile } from '@/universe/activeProfile'
import { UniverseTime } from '@/universe/time'
import { WorldRuntime } from './WorldRuntime'
import { fakeBuilders } from './world.testkit'
import { SURFACE_PART, surfacePart } from './surfacePart'

/** The profile the world plays (Toy T2 by default since 2026-12-07: D 5, a 365-day year). */
const PROFILE = activeProfile()
const PLANET = PROFILE.planets[0]!
const QUARTER = PLANET.rotationPeriodS! / 4
const at = { simTime: 0, camera: { position: [0.3, 0.9, 0.2] as [number, number, number], quaternion: [0, 0, 0, 1] as [number, number, number, number] } }

/** Where the system layer draws the star, seen from the planet's turning ground: −P carried back through the planet's turn. */
function drawnStarDirection(t: number): Vector3 {
  const sys = new SystemLayer({ star: PROFILE.star, planets: PROFILE.planets, evict: false })
  sys.enter({ simTime: t, camera: at.camera })
  const planet = sys.scene.getObjectByName(PLANET.id)!
  const dir = planet.position.clone().negate().normalize().applyQuaternion(planet.quaternion.clone().invert())
  sys.dispose()
  return dir
}

/** Lights the layer at universe time t (a tick reads the clock, the frame lights it) and returns where its sun points. */
function sunAt(layer: SurfaceLayer, clock: UniverseTime, t: number): Vector3 {
  clock.t = t
  layer.tick(1 / 60)
  layer.frame(0)
  return layer.sunDirection.clone()
}

describe('the surface sun follows the star on the world clock (UNIVERSE-RUNTIME S4)', () => {
  it('KNOWN POSITIVE: the fixtures\' fixed sun stays put a quarter turn later', async () => {
    const clock = new UniverseTime()
    const layer = await SurfaceLayer.create({ service: new ManualTileBuildService(), seed: WALK_ROUND_SEED, params: WALK_ROUND_PLANET, tree: WALK_ROUND_TREE, haze: false, clock })
    layer.enter(at)
    expect(sunAt(layer, clock, 0).angleTo(sunAt(layer, clock, QUARTER))).toBeLessThan(1e-9)
    layer.dispose()
  })

  describe('the world part', () => {
    let world: WorldRuntime
    beforeAll(() => {
      // happy-dom has no module workers; the tiles never come back, which this test does not need.
      vi.stubGlobal('Worker', class { onmessage = null; postMessage() {} terminate() {} })
      world = new WorldRuntime(fakeBuilders())
    })
    afterAll(() => {
      world.dispose()
      vi.unstubAllGlobals()
    })

    it('is built once: a second visit gets the same layer and where he left it', async () => {
      const first = await surfacePart(world)
      first.layer.enter(at)
      first.resume = first.layer.exit()
      const second = await surfacePart(world)
      expect(second).toBe(first)
      expect(second.resume).toBeDefined()
      expect(world.builds.get(SURFACE_PART)).toBe(1)
    })

    it('runs on the world clock and lights the ground from where the system layer draws the star', async () => {
      const { layer } = await surfacePart(world)
      layer.enter(at)
      for (const t of [0, 13.7, QUARTER, 466, 5_000]) {
        const sun = sunAt(layer, world.clock, t)
        expect(layer.simTime).toBe(t)
        expect(sun.angleTo(drawnStarDirection(t)), `t=${t}`).toBeLessThan(1e-4)
      }
      // A quarter of a spin later the sun has swung about a quarter turn (T2: the 365-day year takes 1/365 of it off; the
      // old toy's 90 s year left 1.17 rad).
      expect(sunAt(layer, world.clock, 0).angleTo(sunAt(layer, world.clock, QUARTER))).toBeGreaterThan(1)
      layer.exit()
    })

    it('goes with the session: closing the world disposes the layer', async () => {
      const own = new WorldRuntime(fakeBuilders())
      const { layer } = await surfacePart(own)
      const dispose = vi.spyOn(layer, 'dispose')
      own.dispose()
      await Promise.resolve()
      await Promise.resolve()
      expect(dispose).toHaveBeenCalledOnce()
    })
  })
})
