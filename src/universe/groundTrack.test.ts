/**
 * The station's ground track (owner 2026-12-05: "it is static against the planet, so I would want to imitate the
 * actual satellite movement around the Earth, the wave pattern. So we would orbit above different parts of the
 * planet"). An inclined orbit over a turning planet: the point under the station swings between ±inclination in
 * latitude and, the planet turning prograde (Q102), starts each lap further west.
 */
import { describe, expect, it } from 'vitest'
import { STATION_A, planetSpinAngle, stationFrames, stationOrbit, type StationSpec } from './station'
import { PSEUDO_REAL } from './profiles'
import { makePose } from './frames'

const DEG = Math.PI / 180

/** Latitude and longitude (planet-fixed, radians) of the point under the station at universe time t. */
function subPoint(spec: StationSpec, t: number): { lat: number; lon: number } {
  const pose = stationFrames(spec).station.localPose(t, makePose())
  const { x, y, z } = pose.position
  const r = Math.hypot(x, y, z)
  // The planet turns by `rotation.y = planetSpinAngle`, which carries a fixed point from angle a to a − spin: undo it.
  const lon = Math.atan2(z, x) + planetSpinAngle(spec.parent, t)
  return { lat: Math.asin(y / r), lon: Math.atan2(Math.sin(lon), Math.cos(lon)) }
}

function track(spec: StationSpec) {
  const T = stationOrbit(spec).period
  let maxLat = 0
  for (let i = 0; i <= 400; i++) maxLat = Math.max(maxLat, Math.abs(subPoint(spec, (i / 400) * T).lat))
  const shift = subPoint(spec, T).lon - subPoint(spec, 0).lon // where the next lap starts, against this one
  return { maxLat, shift: Math.atan2(Math.sin(shift), Math.cos(shift)) }
}

describe('ground track: the station passes over different parts of the planet', () => {
  it('KNOWN POSITIVE: an equatorial orbit over a still planet stays on one line', () => {
    const flat: StationSpec = { ...STATION_A, inclinationDeg: 0, parent: { ...STATION_A.parent, rotationPeriodS: Infinity } }
    const t = track(flat)
    expect(t.maxLat).toBeLessThan(1e-9)
    expect(Math.abs(t.shift)).toBeLessThan(1e-6)
  })

  it('Q102 (owner: "prograde"): a point on the planet moves round the axis the way the station does', () => {
    const turn = (t: number) => {
      // A fixed point on the equator at angle 0, carried by rotation.y = planetSpinAngle (three.js: a → a − r).
      const r = planetSpinAngle(STATION_A.parent, t)
      return Math.atan2(-Math.sin(r), Math.cos(r))
    }
    const orbitAngle = (t: number) => {
      const p = stationFrames(STATION_A).station.localPose(t, makePose()).position
      return Math.atan2(p.z, p.x)
    }
    expect(Math.sign(turn(0.5) - turn(0))).toBe(Math.sign(orbitAngle(0.5) - orbitAngle(0)))
  })

  it('toy profile: the track waves to ±51.6° and each lap starts further west', () => {
    const t = track(STATION_A)
    expect(t.maxLat / DEG).toBeCloseTo(51.6, 1)
    expect(t.shift).toBeLessThan(-1 * DEG)
  })

  it('pseudo-real (Earth): the same inclination; the planet turns under the station between laps', () => {
    const t = track(PSEUDO_REAL.station)
    expect(t.maxLat / DEG).toBeCloseTo(51.6, 1)
    expect(t.shift).toBeLessThan(-1 * DEG)
  })
})
