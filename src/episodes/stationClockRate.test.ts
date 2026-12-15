import { describe, expect, it } from 'vitest'
import { PSEUDO_REAL, TOY, stationMinPerUniverseS } from '@/universe/profiles'
import { UniverseTime } from '@/universe/time'
import { StationClock } from './stationClock'

describe('pseudo-real is the real × 1/100 view on a real clock (owner 2026-12-07)', () => {
  it('the grade is this profile', () => {
    expect(PSEUDO_REAL.label).toBe('Pseudo-real (real × 1/100)')
    expect(PSEUDO_REAL.planets[0].radiusM).toBeCloseTo(63_780, -1)
  })

  it('known positive: on the toy clock an hour of universe time is 60 station hours', () => {
    const time = new UniverseTime()
    time.stationMinPerS = stationMinPerUniverseS(TOY)
    const c = new StationClock(time, 1, 0)
    time.step(3600)
    expect(c.minutes).toBe(3600)
  })

  it('on the pseudo-real clock an hour is an hour, a day 24 h, and meditation still skips one station hour', () => {
    const time = new UniverseTime()
    time.stationMinPerS = stationMinPerUniverseS(PSEUDO_REAL)
    const c = new StationClock(time, 1, 0)
    time.step(3600)
    expect(c.minutes).toBeCloseTo(60, 9)
    time.step(23 * 3600)
    expect(c.label()).toBe('Day 2 00:00')
    c.skip(60)
    expect(time.t).toBeCloseTo(24 * 3600 + 3600, 6)
  })
})
