/**
 * The Sunjammer race course (owner 2026-12-07, speed calibration session: "turn top speed is the race to the moon and
 * back. The ideal scenario is race starting from the Earth surface, making spins according to Sandhammer novel, gaining
 * speed, and then passing around the moon and back"). The Tern's raised-sail top speed follows from the time the race
 * should take over this course (time first, INBOX 70bb7662).
 *
 * Course (toy, planet-local; the distance factor of 01c2b984 does not touch it):
 *  1. spins: an even (Archimedean) spiral of `spins` turns from the planet's surface out to the Moon's orbit radius;
 *  2. round the Moon: half a circle at the Moon's radius + `MOON_CLEARANCE_M` (a swing round its far side);
 *  3. home: straight from the Moon's orbit radius down to the surface.
 * Speed: gained along the spins under a constant sail push (constant acceleration) from `launchMs` to the top speed,
 * reached as the spins end; held at the top speed round the Moon and home. Gravity is not modelled (the caps are what is
 * calibrated). A first draft had speed rising linearly with distance: it spends most of the race near the launch speed
 * and asked ≈ 2.8× the top speed (1,787 m/s against 636 m/s at toy); its planted check caught it.
 */
import { TOY, type ScaleProfile } from '@/universe/profiles'
import { TERN_SLOW_MS } from '@/vehicles/tern'

/** Clearance over the Moon's surface on the swing round it, m `[proposal]`. */
export const MOON_CLEARANCE_M = 500

export interface RaceCourse {
  spinsM: number
  aroundMoonM: number
  homeM: number
  totalM: number
}

export function moonRaceCourse(spins: number, profile: ScaleProfile = TOY): RaceCourse {
  const planet = profile.planets[0]
  const moon = planet.moon!
  const r0 = planet.radiusM
  const r1 = moon.orbit.semiMajorAxis
  const turns = 2 * Math.PI * spins
  const steps = 20_000
  let spinsM = 0
  for (let i = 0; i < steps; i++) {
    const th = ((i + 0.5) / steps) * turns
    const r = r0 + ((r1 - r0) * th) / turns
    const drdth = (r1 - r0) / turns
    spinsM += Math.hypot(r, drdth) * (turns / steps)
  }
  const aroundMoonM = Math.PI * (moon.radiusM + MOON_CLEARANCE_M)
  const homeM = r1 - r0
  return { spinsM, aroundMoonM, homeM, totalM: spinsM + aroundMoonM + homeM }
}

/** Race time at top speed `top`, s: constant acceleration over the spins (mean speed (launch + top) / 2), then held. */
export function raceTimeS(c: RaceCourse, top: number, launchMs = TERN_SLOW_MS): number {
  return (2 * c.spinsM) / (top + launchMs) + (c.aroundMoonM + c.homeM) / top
}

/** The sail's acceleration that reaches `top` as the spins end, m/s². */
export function sailAccelMs2(c: RaceCourse, top: number, launchMs = TERN_SLOW_MS): number {
  return (top * top - launchMs * launchMs) / (2 * c.spinsM)
}

/** The top speed that finishes the course in `targetS`, m/s (bisection on `raceTimeS`). */
export function raceTopSpeed(c: RaceCourse, targetS: number, launchMs = TERN_SLOW_MS): number {
  let lo = launchMs
  let hi = 1e6
  if (raceTimeS(c, hi, launchMs) > targetS) return Infinity
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2
    if (raceTimeS(c, mid, launchMs) > targetS) lo = mid
    else hi = mid
  }
  return hi
}

/**
 * The race (owner 2026-12-07): "If I engage as a player, I would expect perhaps 5 to 10 minutes experience." `parS` is a
 * run at the cap on the ideal line, the floor of that window, so a player's run lands inside it `[inferred]`. Spins:
 * 2 `[proposal]` (the recommended count; the owner had not picked one).
 */
export const TERN_RACE = { spins: 2, parS: 300, windowS: [300, 600] as const }

/** The Tern's raised-sail top speed (m/s) and sail acceleration (m/s²) for a profile: the course over the race time. */
export function ternRaceTopSpeedMs(profile: ScaleProfile = TOY): { course: RaceCourse; topMs: number; accelMs2: number } {
  const course = moonRaceCourse(TERN_RACE.spins, profile)
  const topMs = raceTopSpeed(course, TERN_RACE.parS)
  return { course, topMs, accelMs2: sailAccelMs2(course, topMs) }
}
