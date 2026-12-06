/**
 * The globe is the right way round (outside-world, 2026-12-05: "I barely can recognize parts of the continents"). Seen
 * from outside, east × north must point outward (a right-handed globe, as Earth's ECEF frame). The map was laid with
 * north at +Y and east toward +Z, a mirror image: Arabia and India stood west of Africa. North is now −Y
 * (`PLANET_NORTH_Y`), and the planet still turns eastward.
 */
import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { PLANET_NORTH_Y, generatePlanet, geoLatDeg, geoLonDeg } from './generatePlanet'
import { planetSpinAngle } from '@/universe/station'
import { TOY } from '@/universe/profiles'
import { planetDescriptor, sampleDirections } from '@/universe/scale'
import { ICE_RGB } from './palettes'

const DEG = Math.PI / 180

/** A body direction from geographic lat/lon for a map laid with north at `northY`·Y and east toward +Z from +X. */
const dirOf = (latDeg: number, lonDeg: number, northY: number) =>
  new Vector3(Math.cos(latDeg * DEG) * Math.cos(lonDeg * DEG), northY * Math.sin(latDeg * DEG), Math.cos(latDeg * DEG) * Math.sin(lonDeg * DEG))

/** (east × north) · outward at a point: > 0 for a right-handed (not mirrored) globe. */
function handedness(dir: (lat: number, lon: number) => Vector3, lat = 20, lon = 40): number {
  const p = dir(lat, lon)
  const east = dir(lat, lon + 0.01).sub(p)
  const north = dir(lat + 0.01, lon).sub(p)
  return east.cross(north).dot(p)
}

describe('the globe is not mirrored', () => {
  it('KNOWN POSITIVE: Earth\'s ECEF frame (x lon 0, y lon 90 E, z north) is right-handed', () => {
    const ecef = (lat: number, lon: number) =>
      new Vector3(Math.cos(lat * DEG) * Math.cos(lon * DEG), Math.cos(lat * DEG) * Math.sin(lon * DEG), Math.sin(lat * DEG))
    expect(handedness(ecef)).toBeGreaterThan(0)
  })

  it('KNOWN NEGATIVE: the old layout (north +Y, east toward +Z) is a mirror image', () => {
    expect(handedness((a, b) => dirOf(a, b, 1))).toBeLessThan(0)
  })

  it('the layout in use (north = PLANET_NORTH_Y) is right-handed', () => {
    expect(handedness((a, b) => dirOf(a, b, PLANET_NORTH_Y))).toBeGreaterThan(0)
  })

  it('the heightmap sampler reads a pixel back at its own latitude and longitude', () => {
    // 8 × 4 map, one bright pixel at row 0 (north, lat 67.5) column 6 (lon 6.5/8·360 − 180 = 112.5 E)
    const data = new Array(32).fill(0)
    data[6] = 255
    const d = generatePlanet(1, { radius: 100, heightmap: { width: 8, height: 4, data } })
    const at = dirOf(67.5, 112.5, PLANET_NORTH_Y)
    expect(d.elevationAt(at)).toBeCloseTo(1, 6)
    expect(geoLatDeg(at)).toBeCloseTo(67.5, 6)
    expect(geoLonDeg(at)).toBeCloseTo(112.5, 6)
    expect(d.elevationAt(dirOf(-67.5, 112.5, PLANET_NORTH_Y))).toBeLessThan(0.01)
  })

  it('the planet turns eastward: a fixed ground point moves toward larger longitude in space', () => {
    const planet = TOY.planets[0]!
    const p = dirOf(0, 0, PLANET_NORTH_Y)
    const at = (t: number) => p.clone().applyAxisAngle(new Vector3(0, 1, 0), planetSpinAngle(planet, t))
    expect(geoLonDeg(at(100))).toBeGreaterThan(geoLonDeg(at(0)))
  })

  it('polar ice: Antarctica (land at 80 S) and the Arctic sea (85 N) are ice, the tropics are not', () => {
    const data = new Array(32).fill(40) // all lowland
    const params = { radius: 100, heightmap: { width: 8, height: 4, data }, terrain: { seaLevel: 0.01 }, preset: 'earth', polarIce: { landDeg: [60, 66] as const, seaDeg: 78 } }
    const d = generatePlanet(1, params)
    const ice = d.colorAt(dirOf(-80, 10, PLANET_NORTH_Y), d.elevationAt(dirOf(-80, 10, PLANET_NORTH_Y)))
    const tropic = d.colorAt(dirOf(5, 10, PLANET_NORTH_Y), d.elevationAt(dirOf(5, 10, PLANET_NORTH_Y)))
    expect(ice).not.toEqual(tropic)
    expect(Math.min(...ice)).toBeGreaterThan(0.85)
    expect(d.colorAt(dirOf(85, 0, PLANET_NORTH_Y), 0)).toEqual(ice) // sea at 85 N
    expect(d.colorAt(dirOf(70, 0, PLANET_NORTH_Y), 0)).not.toEqual(ice) // open sea at 70 N
  })

  it('toy planet-a (procedural, Q104) wears the caps: every land point past 66 N / 60 S is ice, none in the tropics', () => {
    const d = planetDescriptor(TOY.planets[0]!, 1)
    let capLand = 0
    let tropicIce = 0
    for (const dir of sampleDirections(4000)) {
      const lat = geoLatDeg(dir)
      const e = d.elevationAt(dir)
      const land = e > d.terrain.seaLevel
      const c = d.colorAt(dir, e)
      if (land && (lat >= 66 || lat <= -60)) {
        capLand++
        expect(c).toEqual(ICE_RGB)
      }
      if (Math.abs(lat) < 25 && c === ICE_RGB) tropicIce++
    }
    expect(capLand).toBeGreaterThan(10)
    expect(tropicIce).toBe(0)
  })
})
