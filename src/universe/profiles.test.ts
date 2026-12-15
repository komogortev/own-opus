import { describe, expect, it } from 'vitest'
import { PSEUDO_REAL, PSEUDO_REAL_HITCHHIKER, PSEUDO_REAL_FACTORS, TOY, profileFor, pseudoReal, ratioErrors, stationPeriodS } from './profiles'
import { PLANET_A, PLANET_B, PLANET_SPECS, STAR_SPEC, TOY_EARTH_SPIN_PERIOD_S, TOY_SPIN_PERIOD_S } from './scale'
import { STATION_A } from './station'
import { SOLAR } from './solarData'
import { stationDayRealMin } from './time'
import { SPEED_CAP_M } from '@/vehicles/shipPhysics'

describe('ratio detector', () => {
  // Known positive first: the toy system was never built from real ratios, so the detector must flag it.
  it('flags the toy system (sizes, orbits, years, star are not solar ratios)', () => {
    const off = ratioErrors(TOY).map((r) => r.what)
    expect(off).toEqual(expect.arrayContaining(['radius b/a', 'orbit b/a', 'year b/a', 'star radius / orbit a', 'relief a', 'relief b']))
  })

  it('finds no error in the pseudo-real draft', () => {
    expect(ratioErrors(PSEUDO_REAL_HITCHHIKER)).toEqual([])
  })

  it('a planted swap (Mars data on planet-a) is caught', () => {
    const p = pseudoReal()
    const swapped = { ...p, planets: [p.planets[1], p.planets[0]] }
    expect(ratioErrors(swapped).length).toBeGreaterThan(0)
  })
})

describe('toy profile = today', () => {
  it('is the same specs the layers read, with the old 0.3 rad/s spin; planet-a only adds its Moon (Q100)', () => {
    expect(TOY.planets.map(({ moon, ...p }) => p)).toEqual(PLANET_SPECS)
    expect(TOY.planets.map((p) => p.moon?.id)).toEqual(['moon', undefined])
    expect(TOY.star).toBe(STAR_SPEC)
    const { parent, ...station } = TOY.station
    const { parent: todayParent, ...today } = STATION_A
    expect(station).toEqual(today)
    expect(parent).toBe(TOY.planets[0])
    expect({ ...parent, moon: undefined }).toEqual({ ...todayParent, moon: undefined })
    expect(PLANET_A.rotationPeriodS).toBe(TOY_EARTH_SPIN_PERIOD_S)
    // H4.6 (owner 2026-12-13: "Planet-a's day ×1.03"): planet-b's toy day is planet-a's at Mars's day / Earth's
    expect(PLANET_B.rotationPeriodS! / PLANET_A.rotationPeriodS!).toBeCloseTo(24.6 / 23.9, 12)
    expect((2 * Math.PI) / TOY_SPIN_PERIOD_S).toBeCloseTo(0.3, 12) // the default for a planet with no day of its own
  })
})

describe('pseudo-real draft', () => {
  const [a, b] = PSEUDO_REAL_HITCHHIKER.planets
  it('is selectable (owner 2026-12-03, "Wire it"); real has no profile', () => {
    expect(PSEUDO_REAL.available).toBe(true)
    expect(profileFor('pseudo-real')).toBe(PSEUDO_REAL)
    expect(PSEUDO_REAL_HITCHHIKER.available).toBe(false) // kept for comparison, not offered
    expect(profileFor('real')).toBeUndefined()
  })

  it('numbers from the factors: Earth 63.78 km, 1 AU 1,496 km, Sun 69.57 km (≈ Earth), year 365.2 station days', () => {
    expect(a.radiusM).toBeCloseTo(63_780, 6)
    expect(b.radiusM).toBeCloseTo(33_960, 6)
    expect(a.orbit.semiMajorAxis).toBeCloseTo(1_496_000, 3)
    expect(PSEUDO_REAL_HITCHHIKER.star.radiusM).toBeCloseTo(69_570, 6)
    expect(a.orbit.period).toBeCloseTo(365.2 * 1440, 6)
    expect(a.rotationPeriodS).toBeCloseTo(23.9 * 60, 9)
    expect(a.surfaceGravity).toBe(SOLAR.earth.gravity)
  })

  it('is a sane layout: station above the relief and inside the SOI, orbits clear of the star and of each other', () => {
    const st = PSEUDO_REAL_HITCHHIKER.station
    expect(st.altitudeM).toBeGreaterThan(a.radiusM * a.relief)
    expect(a.radiusM + st.altitudeM).toBeLessThan(a.radiusM * a.soiFactor)
    expect(a.orbit.semiMajorAxis * (1 - a.orbit.eccentricity)).toBeGreaterThan(PSEUDO_REAL_HITCHHIKER.star.radiusM * 10)
    const aMax = a.orbit.semiMajorAxis * (1 + a.orbit.eccentricity) + a.radiusM * a.soiFactor
    const bMin = b.orbit.semiMajorAxis * (1 - b.orbit.eccentricity) - b.radiusM * b.soiFactor
    expect(bMin).toBeGreaterThan(aMax)
  })

  it('relief is the real highest point ÷100: Earth ≈ 88 m, Mars ≈ 219 m (toy 3 % would be 1,913 m)', () => {
    expect(a.radiusM * a.relief).toBeCloseTo(88.49, 2)
    expect(b.radiusM * b.relief).toBeCloseTo(219, 6)
    expect(a.radiusM * 0.03).toBeCloseTo(1913.4, 1)
  })

  it('the ship crosses the closest Earth–Mars gap in the 10–30 s trip target at its cap (why this balance)', () => {
    const gap = b.orbit.semiMajorAxis * (1 - b.orbit.eccentricity) - a.orbit.semiMajorAxis * (1 + a.orbit.eccentricity)
    const s = gap / SPEED_CAP_M.max
    expect(s).toBeGreaterThan(10)
    expect(s).toBeLessThan(30)
  })

  it('the toy SOI rule (8 R) would overlap the two SOIs at these distances (why soiFactor 4)', () => {
    const p8 = pseudoReal({ ...PSEUDO_REAL_FACTORS, soiFactor: 8 })
    const [a8, b8] = p8.planets
    const gap = b8.orbit.semiMajorAxis * (1 - b8.orbit.eccentricity) - a8.orbit.semiMajorAxis * (1 + a8.orbit.eccentricity)
    expect(gap - a8.radiusM * 8 - b8.radiusM * 8).toBeLessThan(0)
  })

  it('reports the figures the doc quotes: station lap and play time of a year', () => {
    expect(stationPeriodS(TOY)).toBeCloseTo(466, 0)
    const lap = stationPeriodS(PSEUDO_REAL_HITCHHIKER)
    expect(lap).toBeGreaterThan(540)
    expect(lap).toBeLessThan(570) // ≈ 555 s (μ = 9.8 · 63.78 km², r = 67.78 km)
    expect((a.orbit.period / 3600) * 1).toBeCloseTo((365.2 * stationDayRealMin(1)) / 60, 6) // ≈ 146 h of play at ×1
  })
})
