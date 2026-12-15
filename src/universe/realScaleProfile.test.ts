import { describe, expect, it } from 'vitest'
import { realScaleProfile, REAL_VIEW_SCALE } from './realScaleProfile'
import { stationOrbit } from './station'
import { TOY } from './profiles'

const MIN = 60
const DAY = 86_400

describe('real × 1/100 dev view', () => {
  const p = realScaleProfile()
  const earth = p.planets[0]

  it('known positive: the toy grade does not lap like the ISS (the check can fail)', () => {
    expect(Math.abs(stationOrbit(TOY.station).period / MIN - 92.6)).toBeGreaterThan(5)
  })

  it('lengths are real × 1/100', () => {
    expect(REAL_VIEW_SCALE).toBe(1 / 100)
    expect(earth.radiusM).toBeCloseTo(63_780, -1)
    expect(p.station.altitudeM).toBe(4_000)
    expect(earth.moon!.orbit.semiMajorAxis).toBeCloseTo(3_844_000, -3)
    expect(earth.orbit.semiMajorAxis).toBeCloseTo(1.496e9, -7)
  })

  it('time is real: ISS lap ≈ 92.6 min, month ≈ 27.4 d, day ≈ 23.9 h, year ≈ 365 d', () => {
    expect(stationOrbit(p.station).period / MIN).toBeCloseTo(92.6, 0)
    expect(earth.moon!.orbit.period / DAY).toBeCloseTo(27.45, 0)
    expect(earth.rotationPeriodS! / 3600).toBeCloseTo(23.9, 0)
    expect(earth.orbit.period / DAY).toBeCloseTo(365.2, 0)
  })
})
