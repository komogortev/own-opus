/**
 * The Sunjammer race sets the Tern's raised-sail top speed (owner 2026-12-07): course from the profile, time from the
 * player's 5–10 min. KNOWN POSITIVE first: today's raised cap (the game ship's altitude cap) finishes far too fast.
 */
import { describe, expect, it } from 'vitest'
import { PSEUDO_REAL, TOY } from '@/universe/profiles'
import { SPEED_CAP_M } from '@/vehicles/shipPhysics'
import { TERN_RACE, moonRaceCourse, raceTimeS, raceTopSpeed, sailAccelMs2, ternRaceTopSpeedMs } from './moonRace'
import { TERN_SLOW_MS } from '@/vehicles/tern'

const inWindow = (s: number) => s >= TERN_RACE.windowS[0] - 1e-6 && s <= TERN_RACE.windowS[1]

describe('Moon race → Tern top speed', () => {
  it('KNOWN POSITIVE: at today’s raised cap the race misses the 5–10 min window; at the derived top it lands on par', () => {
    const c = moonRaceCourse(TERN_RACE.spins)
    // ternCap('full') at the station's height, reached at once (ship accel 25 km/s²): the course over that speed
    const today = Math.min(SPEED_CAP_M.max, SPEED_CAP_M.perSecond * TOY.station.altitudeM)
    expect(inWindow(c.totalM / today)).toBe(false)
    const { topMs } = ternRaceTopSpeedMs(TOY)
    expect(raceTimeS(c, topMs)).toBeCloseTo(TERN_RACE.parS, 3)
    expect(inWindow(raceTimeS(c, topMs))).toBe(true)
  })

  it('the course grows with the spins and passes round the Moon', () => {
    const one = moonRaceCourse(1)
    const two = moonRaceCourse(2)
    expect(two.spinsM).toBeGreaterThan(1.8 * one.spinsM)
    expect(one.homeM).toBe(TOY.planets[0].moon!.orbit.semiMajorAxis - TOY.planets[0].radiusM)
    // planted: an impossible race time has no top speed
    expect(raceTopSpeed(two, 0.1)).toBe(Infinity) // planted: a race no speed under 1,000 km/s can finish
    // the sail reaches the top speed exactly as the spins end: v² = v0² + 2aL
    const top = raceTopSpeed(two, TERN_RACE.parS)
    expect(Math.sqrt(TERN_SLOW_MS * TERN_SLOW_MS + 2 * sailAccelMs2(two, top) * two.spinsM)).toBeCloseTo(top, 6) // launched at the folded top speed
  })

  it('proportions: every profile’s race takes the same time; the top speed follows its course length', () => {
    const toy = ternRaceTopSpeedMs(TOY)
    const pr = ternRaceTopSpeedMs(PSEUDO_REAL)
    for (const r of [toy, pr]) expect(raceTimeS(r.course, r.topMs)).toBeCloseTo(TERN_RACE.parS, 3)
    expect(pr.course.totalM).toBeGreaterThan(toy.course.totalM)
    // same time, so the top speed scales with the course length (the launch speed bends it only slightly)
    expect(pr.topMs / toy.topMs / (pr.course.totalM / toy.course.totalM)).toBeCloseTo(1, 1)
    for (const [n, r] of [['toy', toy], ['pseudo-real', pr]] as const) console.log(`race ${n}: ${(r.course.totalM / 1000).toFixed(1)} km (spins ${(r.course.spinsM / 1000).toFixed(1)}, Moon ${(r.course.aroundMoonM / 1000).toFixed(2)}, home ${(r.course.homeM / 1000).toFixed(1)}) → top ${r.topMs.toFixed(0)} m/s, sail ${r.accelMs2.toFixed(2)} m/s², Moon pass ${(r.course.aroundMoonM / r.topMs).toFixed(1)} s`)
  })
})
