/**
 * The guards every universe combination is held to (`combinations.ts`, `docs/UNIVERSE-TIMINGS.md` §10). Apart from the
 * table, in calibration because the `catchable` guard reads the ship's cap (universe sits below vehicles).
 */
import type { ScaleProfile } from '@/universe/profiles'
import { apoapsis, f32Ulp, periapsisSpeedMs, soiM, soiOverlaps } from '@/universe/distance'
import { combination, comboProfile, type Combination } from '@/universe/combinations'
import { surfaceSunCycle } from '@/universe/skyCycles'
import { stationOrbit } from '@/universe/station'
import { SYSTEM_UNITS_PER_METRE } from '@/universe/scale'
import { MAX_SYSTEM_ULP_M, reachNeeds, systemReach, type SystemReach } from '@/universe/reach'
import { SPEED_CAP_M } from '@/vehicles/shipPhysics'

export { MAX_SYSTEM_ULP_M } from '@/universe/reach'

/**
 * Float32 spacing, m, of a body's centre seen from one radius above its ground, in system units: the biggest body a
 * player lands on (planets and moons). The star is left out: no surface to fly along, and its 32-segment sphere already
 * errs by 0.5 % of its radius (33 km on pseudo-real), far above any float32 spacing.
 */
export function renderUlpM(p: ScaleProfile): { ulpM: number; radiusM: number } {
  const bodies = [...p.planets, ...p.planets.flatMap((x) => (x.moon ? [x.moon] : []))]
  const radiusM = Math.max(...bodies.map((b) => b.radiusM))
  return { ulpM: f32Ulp(2 * radiusM * SYSTEM_UNITS_PER_METRE) / SYSTEM_UNITS_PER_METRE, radiusM }
}

/** The reaches the system layer draws a profile with (`universe/reach.ts`, the same call the layers make). */
export const profileReach = (p: ScaleProfile): SystemReach => systemReach(p.star, p.planets, p.station.parent, SYSTEM_UNITS_PER_METRE)

/**
 * A system layer's reaches against what the profile needs, system units; the misses. `r` defaults to what the layers
 * draw with; pass fixed numbers (the toy constants before 2026-12-08) to see the check fire.
 */
export function reachMisses(p: ScaleProfile, r: SystemReach & { shellCentre?: 'camera' | 'star' } = profileReach(p)): string[] {
  const home = p.station.parent
  const { starU, planetU } = reachNeeds(p.star, p.planets, home, SYSTEM_UNITS_PER_METRE)
  const orbitU = apoapsis(home) * SYSTEM_UNITS_PER_METRE
  const misses: string[] = []
  // a shell round the star must hold the home orbit; one round the camera must sit inside both far planes
  if ((r.shellCentre ?? 'camera') === 'star' ? orbitU > r.shellU : r.shellU > Math.min(r.windowFarU, r.systemFarU)) misses.push(`starfield shell ${Math.round(r.shellU)} u (${r.shellCentre ?? 'camera'}) misses home orbit ${Math.round(orbitU)} u / far planes`)
  if (starU > r.windowFarU) misses.push(`window far ${Math.round(r.windowFarU)} u < star ${Math.round(starU)} u`)
  if (starU > r.systemFarU) misses.push(`system far ${Math.round(r.systemFarU)} u < star ${Math.round(starU)} u`)
  if (planetU > r.systemFarU) misses.push(`system far ${Math.round(r.systemFarU)} u < farthest planet ${Math.round(planetU)} u`)
  return misses
}

export interface GuardResult {
  guard: string
  ok: boolean
  detail: string
}

/**
 * The guards every combination is held to:
 *  - soi: no two SOIs overlap, no SOI reaches the star;
 *  - sun-east: on the home planet the sun rises in the east (its year is long against its day);
 *  - catchable: no planet laps the star faster than the ship's cap (read live from `SPEED_CAP_M`);
 *  - precision: float32 spacing of what the GPU gets (camera-relative: the biggest body from one radius up) ≤ `MAX_SYSTEM_ULP_M`;
 *  - reach: the starfield shell sits inside the far planes, the window pass reaches the star, the system camera the star and the farthest planet;
 *  - moon-fit: the Moon lies past twice the station's orbit and inside 0.8 of its planet's SOI (Q100).
 */
export function comboGuards(p: ScaleProfile): GuardResult[] {
  const overlaps = soiOverlaps(p)
  const sun = surfaceSunCycle(p)
  const fastest = Math.max(...p.planets.map(periapsisSpeedMs))
  const { ulpM, radiusM } = renderUlpM(p)
  const reach = reachMisses(p)
  const home = p.station.parent
  const moon = home.moon
  const st = stationOrbit(p.station).semiMajorAxis
  const moonOk = !moon || (moon.orbit.semiMajorAxis >= 2 * st - 1e-6 && moon.orbit.semiMajorAxis <= 0.8 * soiM(home) + 1e-6)
  return [
    { guard: 'soi', ok: overlaps.length === 0, detail: overlaps.length ? overlaps.map((o) => `${o.a}–${o.b} ${Math.round(o.clearanceM)} m`).join(', ') : 'clear' },
    { guard: 'sun-east', ok: sun.sense === 1, detail: `sun every ${Math.round(sun.periodS)} s, ${sun.sense === 1 ? 'rises east' : 'rises west'}` },
    { guard: 'catchable', ok: fastest < SPEED_CAP_M.max, detail: `fastest planet ${Math.round(fastest)} m/s, cap ${SPEED_CAP_M.max} m/s` },
    { guard: 'precision', ok: ulpM <= MAX_SYSTEM_ULP_M, detail: `${(ulpM * 1000).toFixed(1)} mm at a ${Math.round(radiusM / 1000)} km body` },
    { guard: 'reach', ok: reach.length === 0, detail: reach.join('; ') || 'within' },
    { guard: 'moon-fit', ok: moonOk, detail: moon ? `Moon at ${Math.round(moon.orbit.semiMajorAxis)} m, station ${Math.round(st)} m, SOI ${Math.round(soiM(home))} m` : 'no Moon' },
  ]
}

/** Guards that fail for a combination. */
export const comboFailures = (c: Combination | string): string[] => comboGuards(comboProfile(typeof c === 'string' ? combination(c) : c)).filter((g) => !g.ok).map((g) => g.guard)
