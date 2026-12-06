/**
 * UNIVERSE-RUNTIME S2: one source for poses. What the system layer draws (planet, Moon, and the station the orbit view
 * places from `layer.frames`) agrees with the frames the station's window backdrop reads (`stationFrames`), in both
 * profiles and at many times, and with the analytic orbits the copies used before.
 *
 * Known positive first: the same comparison with the two sides a second apart must fail.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { SystemLayer } from './SystemLayer'
import { orbitPosition } from './orbit'
import { PSEUDO_REAL, TOY } from '@/universe/profiles'
import type { ScaleProfile } from '@/universe/profiles'
import { stationFrames, stationOrbit } from '@/universe/station'
import { makePose, worldPose } from '@/universe/frames'
import { prepareProfile } from '@/universe/activeProfile'

const TIMES = [0, 13.7, 233, 466, 5_000, 86_400]

/** Largest distance, metres, between what the layer draws at `tLayer` and the backdrop's frames at `tFrames`. */
function disagreement(profile: ScaleProfile, tLayer: number, tFrames: number): { planet: number; moon: number; station: number; turn: number } {
  const layer = new SystemLayer({ star: profile.star, planets: profile.planets, station: profile.station, evict: false })
  layer.enter({ simTime: tLayer, camera: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } })
  const u = layer.params.unitsPerMetre
  const spec = profile.station
  const drawn = (id: string) => layer.scene.getObjectByName(id)!.position.clone().divideScalar(u)
  const f = stationFrames(spec)
  const planet = drawn(spec.parent.id).distanceTo(worldPose(f.planet, tFrames).position)
  const moon = f.moon ? drawn(f.moon.id).distanceTo(worldPose(f.moon, tFrames).position) : 0
  const drawnPose = layer.frames.pose(spec.id, tLayer)
  const station = drawnPose.position.distanceTo(worldPose(f.station, tFrames).position)
  // the station's attitude too (Q118: it turns with its orbit, cap to the planet), degrees between the two
  const turn = (drawnPose.quaternion.angleTo(worldPose(f.station, tFrames).quaternion) * 180) / Math.PI
  layer.dispose()
  return { planet, moon, station, turn }
}

describe('one source for poses (UNIVERSE-RUNTIME S2)', () => {
  beforeAll(async () => void (await prepareProfile(PSEUDO_REAL))) // its planets' height maps

  it('KNOWN POSITIVE: a second apart, the check sees the drift', () => {
    const d = disagreement(TOY, 100, 101)
    expect(d.planet).toBeGreaterThan(100)
    expect(d.moon).toBeGreaterThan(100)
    expect(d.station).toBeGreaterThan(10)
    expect(d.turn).toBeGreaterThan(0.5) // 360° per 466 s lap: 0.77° a second
  })

  for (const profile of [TOY, PSEUDO_REAL]) {
    it(`${profile.grade}: the layer's planet, Moon and station sit where the backdrop's frames put them`, () => {
      expect(profile.station.parent.moon).toBeDefined()
      for (const t of TIMES) {
        const d = disagreement(profile, t, t)
        // float32 positions in layer units: well under a metre at these distances
        expect(d.planet, `planet at t=${t}`).toBeLessThan(1)
        expect(d.moon, `moon at t=${t}`).toBeLessThan(1)
        expect(d.station, `station at t=${t}`).toBeLessThan(1e-6)
        expect(d.turn, `station attitude at t=${t}`).toBeLessThan(1e-4)
      }
    })

    it(`${profile.grade}: the tree keeps the analytic orbits (planet on its orbit, Moon and station round the planet)`, () => {
      const f = stationFrames(profile.station)
      const a: [number, number, number] = [0, 0, 0]
      const rel = (orbit: Parameters<typeof orbitPosition>[0], t: number) => new Vector3(...orbitPosition(orbit, t, a))
      for (const t of TIMES) {
        const planet = rel(profile.station.parent.orbit, t)
        expect(worldPose(f.planet, t, makePose()).position.distanceTo(planet)).toBeLessThan(1e-6)
        const moon = rel(profile.station.parent.moon!.orbit, t).add(planet)
        expect(worldPose(f.moon!, t, makePose()).position.distanceTo(moon)).toBeLessThan(1e-6)
        const station = rel(stationOrbit(profile.station), t).add(planet)
        expect(worldPose(f.station, t, makePose()).position.distanceTo(station)).toBeLessThan(1e-6)
      }
    })
  }
})
