/**
 * Distance calibration and calendar (INBOX 01c2b984). Every check has a planted case that must fail first.
 */
import { describe, expect, it } from 'vitest'
import { PSEUDO_REAL, TOY, stationPeriodS } from './profiles'
import { descriptorFingerprint, planetDescriptor, SYSTEM_UNITS_PER_METRE } from './scale'
import { DISTANCE_IDENTITY, MOON_SOI_SHARE, TRAVEL_TIER_S, closestGapM, firstCosmicMs, minFactorNoOverlap, soiOverlaps, withMoonTier, withUniverse } from './distance'
import { surfaceSunCycle, stationSunCycle } from './skyCycles'

const D5 = withUniverse(TOY, { factor: 5 }, { year: { kind: 'kepler' } })

describe('identity', () => {
  it('D 1 with the grade calendar is the toy profile, planet for planet by reference', () => {
    const p = withUniverse(TOY, DISTANCE_IDENTITY)
    p.planets.forEach((x, i) => expect(x).toBe(TOY.planets[i]))
    expect(p.station.parent).toBe(TOY.station.parent)
    expect(p.distanceFactor).toBe(1)
    expect(TOY.distanceFactor).toBe(1)
    expect(PSEUDO_REAL.distanceFactor).toBe(1)
  })
})

describe('D scales the star orbits only', () => {
  it('semi-major axes × 5; bodies, SOIs, spins and the Moon unchanged', () => {
    D5.planets.forEach((x, i) => {
      const o = TOY.planets[i]
      expect(x.orbit.semiMajorAxis).toBeCloseTo(o.orbit.semiMajorAxis * 5, 6)
      expect({ ...x, orbit: undefined }).toEqual({ ...o, orbit: undefined })
      expect(x.orbit.eccentricity).toBe(o.orbit.eccentricity)
    })
    expect(D5.distanceFactor).toBe(5)
  })

  it('a per-orbit factor stacks on D', () => {
    const p = withUniverse(TOY, { factor: 2, perOrbit: { 'planet-b': 3 } })
    expect(p.planets[0].orbit.semiMajorAxis).toBeCloseTo(200_000, 6)
    expect(p.planets[1].orbit.semiMajorAxis).toBeCloseTo(225_000 * 6, 6)
  })

  it('refuses a factor ≤ 0', () => {
    expect(() => withUniverse(TOY, { factor: 0 })).toThrow(RangeError)
    expect(() => withUniverse(TOY, { factor: 1, perOrbit: { 'planet-b': -1 } })).toThrow(RangeError)
  })
})

describe('the station lap does not change with D', () => {
  it('KNOWN POSITIVE: a station 5× higher changes the lap (the check can fail)', () => {
    const moved = { ...D5, station: { ...D5.station, altitudeM: D5.station.altitudeM * 5 } }
    expect(stationPeriodS(moved)).not.toBeCloseTo(stationPeriodS(TOY), 3)
  })
  it('D 1, 2, 5, 10 and pseudo-real distances on toy bodies: the same lap', () => {
    for (const f of [1, 2, 5, 10, 14.96]) expect(stationPeriodS(withUniverse(TOY, { factor: f }))).toBe(stationPeriodS(TOY))
  })
})

describe('the system ↔ surface descriptor fingerprint is unchanged by D', () => {
  const fp = (p: typeof TOY, u: number) => descriptorFingerprint(planetDescriptor(p.station.parent, u), u, 128).hash
  it('KNOWN POSITIVE: a 1 % bigger planet changes the fingerprint', () => {
    const big = { ...TOY.station.parent, radiusM: TOY.station.parent.radiusM * 1.01 }
    expect(descriptorFingerprint(planetDescriptor(big, 1), 1, 128).hash).not.toBe(fp(TOY, 1))
  })
  it('home planet: system layer = surface layer, and D 5 = D 1', () => {
    const ref = fp(TOY, 1)
    expect(fp(TOY, SYSTEM_UNITS_PER_METRE)).toBe(ref)
    expect(fp(D5, 1)).toBe(ref)
    expect(fp(D5, SYSTEM_UNITS_PER_METRE)).toBe(ref)
  })
})

describe('SOI guard', () => {
  it('toy SOIs overlap below D 0.587 (planted: D 0.5 is caught)', () => {
    expect(minFactorNoOverlap(TOY)).toBeCloseTo(44 / 75, 6)
    expect(soiOverlaps(withUniverse(TOY, { factor: 0.5 })).map((o) => `${o.a}–${o.b}`)).toEqual(['planet-a–planet-b'])
    expect(soiOverlaps(withUniverse(TOY, { factor: 0.6 }))).toEqual([])
    expect(soiOverlaps(TOY)).toEqual([])
  })
  it('catches an SOI reaching into the star', () => {
    const p = withUniverse(TOY, { factor: 0.2 })
    expect(soiOverlaps(p).some((o) => o.b === p.star.id)).toBe(true)
  })
})

describe('calendar', () => {
  it('kepler: years × D^1.5', () => {
    D5.planets.forEach((x, i) => expect(x.orbit.period).toBeCloseTo(TOY.planets[i].orbit.period * 5 ** 1.5, 6))
  })
  it('grade: years stay whatever D', () => {
    withUniverse(TOY, { factor: 5 }).planets.forEach((x, i) => expect(x.orbit.period).toBe(TOY.planets[i].orbit.period))
  })
  it('days: the home year is N of its days whatever D; planet-b keeps Kepler\'s ratio', () => {
    for (const f of [1, 5]) {
      const p = withUniverse(TOY, { factor: f }, { dayS: 3600, year: { kind: 'days', days: 365 } })
      expect(p.station.parent.rotationPeriodS).toBe(3600)
      expect(p.planets[0].orbit.period).toBeCloseTo(365 * 3600, 6)
      expect(p.planets[1].orbit.period / p.planets[0].orbit.period).toBeCloseTo(2.25 ** 1.5, 9)
    }
  })
  it('the day changes only the home planet', () => {
    const p = withUniverse(TOY, { factor: 1 }, { dayS: 3600, year: { kind: 'grade' } })
    expect(p.planets[1]).toBe(TOY.planets[1])
    expect(p.station.parent).toBe(p.planets[0])
  })
})

describe('sky cycles (measured by stepping the frame tree)', () => {
  it('KNOWN POSITIVE: with the year stopped the sun keeps the sidereal day and the station lap, rising east', () => {
    const still = withUniverse(TOY, { factor: 1 }, { year: { kind: 'days', days: 1e12 } })
    const s = surfaceSunCycle(still, 2 * 7221)
    expect(s.sense).toBe(1)
    expect(s.periodS).toBeCloseTo(TOY.planets[0].rotationPeriodS!, -1)
    expect(stationSunCycle(still, 2 * 466).periodS).toBeCloseTo(stationPeriodS(TOY), -1)
  })
  it('toy today: the 90 s year runs the sun backwards every ≈ 91 s', () => {
    const s = surfaceSunCycle(TOY)
    expect(s.sense).toBe(-1)
    expect(s.periodS).toBeGreaterThan(85)
    expect(s.periodS).toBeLessThan(95)
  })
  it('a year of 365 days: the sun rises east once per day', () => {
    const s = surfaceSunCycle(withUniverse(TOY, { factor: 5 }, { year: { kind: 'days', days: 365 } }))
    expect(s.sense).toBe(1)
    expect(s.periodS / TOY.planets[0].rotationPeriodS!).toBeCloseTo(1, 2)
  })
})

describe('the speed session reads proportions', () => {
  it('closest gap scales with D exactly', () => {
    const g1 = closestGapM(TOY.planets[0], TOY.planets[1])
    const g5 = closestGapM(D5.planets[0], D5.planets[1])
    expect(g5 / g1).toBeCloseTo(D5.distanceFactor, 9)
  })
})

describe('the Moon carries the travel tier (owner 2026-12-07, "Distance (Recommended)")', () => {
  const T2 = withUniverse(TOY, { factor: 5 }, { year: { kind: 'days', days: 365 } })
  const legS = (p: typeof TOY) => {
    const h = p.station.parent
    return (h.moon!.orbit.semiMajorAxis - h.radiusM) / firstCosmicMs(h)
  }
  it('KNOWN POSITIVE: the grade Moon misses the 5 and 10 min tiers (71 s at first cosmic)', () => {
    expect(legS(T2)).toBeCloseTo(71.4, 0)
    expect(legS(T2)).toBeLessThan(TRAVEL_TIER_S.adult)
  })
  it('5 and 10 min: the leg at first cosmic takes the tier; the arcade tier keeps the grade Moon', () => {
    expect(legS(withMoonTier(T2, TRAVEL_TIER_S.adult))).toBeCloseTo(300, 6)
    expect(legS(withMoonTier(T2, TRAVEL_TIER_S.dedicated))).toBeCloseTo(600, 6)
    expect(withMoonTier(T2, TRAVEL_TIER_S.toy)).toBe(T2)
  })
  it('the SOI grows to hold the Moon inside 0.8 of it; planet, station lap and star orbits stay', () => {
    for (const s of [300, 600]) {
      const p = withMoonTier(T2, s)
      const h = p.station.parent
      expect(h.moon!.orbit.semiMajorAxis).toBeLessThanOrEqual(MOON_SOI_SHARE * h.radiusM * h.soiFactor + 1e-6)
      expect(h.radiusM).toBe(T2.station.parent.radiusM)
      expect(stationPeriodS(p)).toBe(stationPeriodS(T2))
      p.planets.forEach((x, i) => expect(x.orbit).toEqual(T2.planets[i].orbit))
      expect(p.planets[1]).toBe(T2.planets[1])
      expect(p.moonTierS).toBe(s)
    }
  })
  it('the system and surface layers still hold the same planet at a tier', () => {
    const p = withMoonTier(T2, 600)
    const at = (u: number) => descriptorFingerprint(planetDescriptor(p.station.parent, u), u, 128).hash
    expect(at(SYSTEM_UNITS_PER_METRE)).toBe(at(1))
  })
})
