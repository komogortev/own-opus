/**
 * The guards of the universe combinations table (owner 2026-12-07). Each guard has a planted failing row (R1–R3, T1 for
 * the sun, a Moon pulled inside the station), seen failing before any offered row is trusted.
 */
import { describe, expect, it } from 'vitest'
import { COMBINATIONS, combination, comboProfile, combosFor, playedProfile } from '@/universe/combinations'
import { TRAVEL_TIERS } from '@/universe/distance'
import { TOY } from '@/universe/profiles'
import { realScaleProfile } from '@/universe/realScaleProfile'
import { MAX_SYSTEM_ULP_M, comboFailures, comboGuards, profileReach, reachMisses } from './comboGuards'
import { SYSTEM_FAR_U, STARFIELD_SHELL_U, WINDOW_FAR_U } from '@/universe/reach'

describe('guards: planted failures first', () => {
  it('R1 (D 5 with the 90 s / 4 min years): not catchable, sun backwards', () => {
    expect(comboFailures(combination('R1'))).toEqual(['sun-east', 'catchable'])
  })
  it('R2 (D 0.5): SOIs overlap', () => {
    expect(comboFailures(combination('R2'))).toContain('soi')
  })
  it('reach: the toy-sized reaches (shell round the star, fixed far planes) miss on PS: shell, Sun in the windows, planet-b', () => {
    const toyReach = { shellU: STARFIELD_SHELL_U, windowFarU: WINDOW_FAR_U, systemFarU: SYSTEM_FAR_U, shellCentre: 'star' as const }
    const misses = reachMisses(comboProfile(combination('PS')), toyReach)
    expect(misses.map((m) => m.split(' ').slice(0, 2).join(' '))).toEqual(['starfield shell', 'window far', 'system far'])
    expect(misses[2]).toMatch(/farthest planet/)
    expect(reachMisses(TOY, toyReach)).toEqual([]) // the same numbers held toy
  })
  it('reach: a camera shell wider than a far plane misses', () => {
    const p = comboProfile(combination('PS'))
    expect(reachMisses(p, { ...profileReach(p), shellU: profileReach(p).windowFarU * 2 })).toHaveLength(1)
  })
  it('R3 (pseudo-real D 5): the reaches grow with it, the owner refused it', () => {
    expect(comboFailures(combination('R3'))).toEqual([])
    expect(combination('R3').note).toMatch(/owner/)
  })
  it('precision: a real-size Earth seen from one radius up is past the bound (camera-relative, 2026-12-08)', () => {
    const p = realScaleProfile(1 / 100, { body: 1, gravity: 1, time: 1 })
    expect(comboGuards(p).find((g) => g.guard === 'precision')!.ok).toBe(false)
  })
  it('T1 (toy before 2026-12-07) fails sun-east only, and the table says so', () => {
    expect(comboFailures('T1')).toEqual(['sun-east'])
    expect(combination('T1').note).toMatch(/backwards/)
    expect(comboProfile(combination('T1'))).toBe(TOY)
  })
  it('moon-fit catches a Moon pulled inside twice the station orbit', () => {
    const p = TOY
    const home = p.station.parent
    const bad = { ...p, station: { ...p.station, parent: { ...home, moon: { ...home.moon!, orbit: { ...home.moon!.orbit, semiMajorAxis: 7_000 } } } } }
    expect(comboGuards(bad).find((g) => g.guard === 'moon-fit')!.ok).toBe(false)
  })
})

describe('the table against the guards', () => {
  /**
   * Known outliers: none. PS and P1 failed reach from 2026-12-08 (toy-sized shells and far planes) until the reaches
   * came from the profile the same day (`universe/reach.ts` `systemReach`).
   */
  const KNOWN: Record<string, string[]> = {}
  it('every default, offered and candidate row passes every guard, outliers named', () => {
    for (const c of COMBINATIONS.filter((x) => x.status !== 'refused')) expect([c.id, comboFailures(c)]).toEqual([c.id, KNOWN[c.id] ?? []])
  })
  it('M1 (toy bodies at pseudo-real distances) passes every guard since the reaches follow the profile; refused by the owner\'s words', () => {
    expect(comboFailures('M1')).toEqual([])
    expect(combination('M1').note).toMatch(/owner/)
  })
  it('every refused row fails at least one guard or is refused by the owner\'s words', () => {
    for (const c of COMBINATIONS.filter((x) => x.status === 'refused')) expect(comboFailures(c).length > 0 || /owner/.test(c.note)).toBe(true)
  })
  it('every offered toy row at every travel tier passes every guard (the Moon moved out, the SOI grown)', () => {
    for (const c of combosFor('toy')) for (const t of TRAVEL_TIERS) expect([c.id, t, comboGuards(playedProfile(c, t)).filter((g) => !g.ok).map((g) => g.guard)]).toEqual([c.id, t, []])
  })
  it('the precision bound is a stated proposal', () => {
    expect(MAX_SYSTEM_ULP_M).toBe(0.5)
  })
})
