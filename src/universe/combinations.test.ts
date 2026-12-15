/**
 * The combinations table (owner 2026-12-07: "we need to establish table of combinations supported"): what each grade
 * offers and the profiles the rows build. The guards and their planted failures: `src/calibration/comboGuards.test.ts`.
 */
import { describe, expect, it } from 'vitest'
import { COMBINATIONS, combination, comboProfile, combosFor, comboSelectable, defaultComboFor, profileKey } from './combinations'
import { PSEUDO_REAL, TOY, stationMinPerUniverseS, stationPeriodS } from './profiles'
import { PS_MODIFIERS, modifierDrift } from './realScaleProfile'

describe('the table', () => {
  it('one default per grade that has a profile; ids unique', () => {
    expect(COMBINATIONS.filter((c) => c.status === 'default').map((c) => `${c.grade}:${c.id}`)).toEqual(['toy:T2', 'pseudo-real:PS'])
    expect(new Set(COMBINATIONS.map((c) => c.id)).size).toBe(COMBINATIONS.length)
  })
  it('owner 2026-12-07: Toy offers T2 (default) and T3; Pseudo-real PS (default, 2026-12-08) and P1', () => {
    expect(combosFor('toy').map((c) => c.id)).toEqual(['T2', 'T3'])
    expect(combosFor('pseudo-real').map((c) => c.id)).toEqual(['PS', 'P1'])
    expect(combosFor('real')).toEqual([])
    expect(defaultComboFor('toy')!.id).toBe('T2')
    expect(comboSelectable('toy', 'T3')).toBe(true)
    // planted: a refused, a candidate and another grade's row are not selectable
    for (const bad of ['T1', 'M1', 'R1', 'P1', 7, null]) expect(comboSelectable('toy', bad)).toBe(false)
  })
  it('profiles are built once and keyed by combination', () => {
    const t2 = comboProfile(combination('T2'))
    expect(comboProfile(combination('T2'))).toBe(t2)
    expect(profileKey(t2)).toBe('T2')
    expect(comboProfile(combination('P1'))).toBe(PSEUDO_REAL)
    expect(profileKey(PSEUDO_REAL)).toBe('pseudo-real')
    expect(t2.distanceFactor).toBe(5)
    expect(t2.planets[0].orbit.semiMajorAxis).toBe(500_000)
    expect(t2.planets[0].orbit.period).toBeCloseTo(365 * TOY.planets[0].rotationPeriodS!, 6)
  })
  it('M1 puts toy bodies on pseudo-real orbits (real × 1/100 since 2026-12-07)', () => {
    const m = comboProfile(combination('M1'))
    expect(m.planets[0].radiusM).toBe(TOY.planets[0].radiusM)
    expect(m.planets[0].orbit.semiMajorAxis).toBe(PSEUDO_REAL.planets[0].orbit.semiMajorAxis)
    expect(m.planets[0].orbit.semiMajorAxis).toBeCloseTo(1_496_000_000, -3)
  })
})

describe('world synchronization (owner 2026-12-08, "ok, all approved": PS + TS)', () => {
  const day = (p: ReturnType<typeof comboProfile>) => p.station.parent.rotationPeriodS!
  it('the station clock day is the planet day on every played row (toy since TS; pseudo-real by its time modifier)', () => {
    for (const id of ['T2', 'T3', 'PS', 'P1']) {
      const p = comboProfile(combination(id))
      expect([id, (24 * 60) / stationMinPerUniverseS(p) / day(p)]).toEqual([id, expect.closeTo(1, 2)])
    }
  })
  it('a planted toy row without the sync keeps the 24 min station day against a 2 h planet day', () => {
    const p = comboProfile(combination('R1'))
    expect((24 * 60) / stationMinPerUniverseS(p)).toBe(1440)
    expect(day(p)).toBeGreaterThan(7000)
  })
  it('PS: one real gravity for ship and walker, every clock × 1/10, the laps per day and days per month real', () => {
    const ps = comboProfile(combination('PS'))
    const p1 = comboProfile(combination('P1'))
    expect(ps.planets[0].surfaceGravity).toBeCloseTo(9.8, 2)
    expect(ps.planets[0].walkGravity ?? ps.planets[0].surfaceGravity).toBeCloseTo(9.8, 2)
    expect(ps.modifiers).toEqual({ distance: 0.01, body: 0.01, gravity: 1, time: 0.1 })
    expect(modifierDrift(PS_MODIFIERS)).toBeCloseTo(0, 12)
    expect(day(ps) / day(p1)).toBeCloseTo(0.1, 12)
    expect(ps.planets[0].orbit.period / p1.planets[0].orbit.period).toBeCloseTo(0.1, 12)
    expect(stationPeriodS(ps) / stationPeriodS(p1)).toBeCloseTo(0.1, 6)
    expect(ps.planets[0].moon!.orbit.period / p1.planets[0].moon!.orbit.period).toBeCloseTo(0.1, 6)
    expect(ps.planets[0].orbit.semiMajorAxis).toBe(p1.planets[0].orbit.semiMajorAxis) // actual distances kept
    expect(ps.planets[0].radiusM).toBe(p1.planets[0].radiusM)
  })
  it('a planted drift: real gravity on real time would cut the laps per day by 10', () => {
    expect(modifierDrift({ body: 0.01, gravity: 1, time: 1 })).toBeCloseTo(-0.9, 12)
  })
  it('Settings offers PS (default) and P1 for pseudo-real', () => {
    expect(combosFor('pseudo-real').map((c) => c.id)).toEqual(['PS', 'P1'])
  })
})
