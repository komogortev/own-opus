/**
 * Universe distances and calendar as axes apart from the grade (INBOX 01c2b984, owner 2026-12-06: "separate the distance
 * versus scale in a toy mode … render the world in a toy level of fidelity, but support custom calibration for distances
 * between planets on overall universe scale"). Vocabulary: `docs/UNIVERSE-TIMINGS.md` §10.
 *
 *  - **Distance calibration**: the star orbits only (each planet's semi-major axis round the star) × a universe factor D
 *    × an optional per-orbit factor. Planet bodies, SOIs, the station's orbit and the Moon's are planet-local and never
 *    scale, so the surface descriptor and the station lap do not move with D (tests hold both).
 *  - **Calendar**: the home planet's day (its spin; home = the station's parent) and the year rule. The toy star does not
 *    pull (`scale.ts` header), so no law ties a year to a distance; the rule says how it is set:
 *      - `grade`: the grade's own years (toy 90 s / 240 s; pseudo-real the real years on the station clock);
 *      - `kepler`: the grade's years × k^1.5 for an orbit scaled by k (Kepler's third law, as if the star had the mass
 *        the grade's years imply);
 *      - `days`: the home planet's year is `days` of its own day, whatever D; the others keep Kepler's ratio to it.
 *
 * The speed session (INBOX 70bb7662) reads these as proportions: `profile.distanceFactor`, `profile.distance` and the
 * effective orbits (`profile.planets[i].orbit`), never a hard-coded distance.
 */
import type { PlanetSpec } from './scale'
import type { ScaleProfile } from './profiles'
import { circularPeriod } from './frames'

export interface DistanceCalibration {
  /** Universe distance factor D: every star orbit × this. 1 = the grade's own distances. */
  factor: number
  /** Per-orbit factor on top of D, by planet id (unset = 1). */
  perOrbit?: Readonly<Record<string, number>>
}

export type YearRule = { kind: 'grade' } | { kind: 'kepler' } | { kind: 'days'; days: number }

export interface Calendar {
  /** The home planet's day (spin period), universe s; unset = the grade's own. */
  dayS?: number
  year: YearRule
  /**
   * 'planet-day': the station clock's 24 h last one home-planet day (TS, owner 2026-12-08, "ok, all approved"; closes §8
   * open item 3). Unset = the grade's own clock (toy: 1 universe s = 1 station min, a 24 min station day).
   */
  stationDay?: 'planet-day'
}

/** The grade's own distances and calendar. */
export const DISTANCE_IDENTITY: DistanceCalibration = { factor: 1 }
export const CALENDAR_IDENTITY: Calendar = { year: { kind: 'grade' } }

/** Effective factor on one planet's star orbit. */
export const orbitFactor = (c: DistanceCalibration, planetId: string): number => c.factor * (c.perOrbit?.[planetId] ?? 1)

/**
 * The profile with its star orbits and calendar calibrated. `distanceFactor`, `distance` and `calendar` record what was
 * applied; bodies, SOIs and planet-local orbits are the grade's.
 */
export function withUniverse(p: ScaleProfile, dist: DistanceCalibration, cal: Calendar = CALENDAR_IDENTITY): ScaleProfile {
  if (!(dist.factor > 0) || Object.values(dist.perOrbit ?? {}).some((k) => !(k > 0))) throw new RangeError('distance factors must be > 0')
  if (cal.dayS !== undefined && !(cal.dayS > 0)) throw new RangeError('day must be > 0')
  if (cal.year.kind === 'days' && !(cal.year.days > 0)) throw new RangeError('a year needs > 0 days')
  const homeId = p.station.parent.id
  const scaled = p.planets.map((x) => {
    const k = orbitFactor(dist, x.id)
    const rotationPeriodS = x.id === homeId && cal.dayS !== undefined ? cal.dayS : x.rotationPeriodS
    const period = cal.year.kind === 'kepler' ? x.orbit.period * k ** 1.5 : x.orbit.period
    return { ...x, rotationPeriodS, orbit: { ...x.orbit, semiMajorAxis: x.orbit.semiMajorAxis * k, period } }
  })
  const year = cal.year
  if (year.kind === 'days') {
    const home = scaled.find((x) => x.id === homeId)!
    const homeYear = year.days * (home.rotationPeriodS ?? NaN)
    if (!(homeYear > 0)) throw new RangeError('a year in days needs a home planet with a spin')
    for (const x of scaled) x.orbit.period = homeYear * (x.orbit.semiMajorAxis / home.orbit.semiMajorAxis) ** 1.5
  }
  // keep unchanged planets identical (the toy identity holds by reference where nothing moved)
  const planets = scaled.map((x, i) => {
    const o = p.planets[i]
    return x.rotationPeriodS === o.rotationPeriodS && x.orbit.semiMajorAxis === o.orbit.semiMajorAxis && x.orbit.period === o.orbit.period ? o : x
  })
  const parent = planets.find((x) => x.id === homeId) ?? p.station.parent
  const clock = cal.stationDay === 'planet-day' ? { stationMinPerUniverseS: 1440 / (parent.rotationPeriodS ?? NaN) } : {}
  return { ...p, planets, station: { ...p.station, parent }, distanceFactor: dist.factor, distance: dist, calendar: cal, ...clock }
}

/** Periapsis and apoapsis distance from the star, m. */
export const periapsis = (p: PlanetSpec): number => p.orbit.semiMajorAxis * (1 - p.orbit.eccentricity)
export const apoapsis = (p: PlanetSpec): number => p.orbit.semiMajorAxis * (1 + p.orbit.eccentricity)
export const soiM = (p: PlanetSpec): number => p.radiusM * p.soiFactor

/** Closest possible centre gap between two star orbits (coplanar bound, ignores inclination: the small one). */
export function closestGapM(a: PlanetSpec, b: PlanetSpec): number {
  const [inner, outer] = a.orbit.semiMajorAxis <= b.orbit.semiMajorAxis ? [a, b] : [b, a]
  return periapsis(outer) - apoapsis(inner)
}

/** Farthest possible centre gap (both at apoapsis, opposite sides of the star). */
export const farthestGapM = (a: PlanetSpec, b: PlanetSpec): number => apoapsis(a) + apoapsis(b)

export interface SoiOverlap {
  a: string
  b: string
  /** Closest gap minus both SOIs (or periapsis minus SOI minus star radius), m; < 0 = they can overlap. */
  clearanceM: number
}

/** Pairs of planets whose SOIs can overlap at their closest approach, and SOIs that can reach into the star. */
export function soiOverlaps(p: ScaleProfile): SoiOverlap[] {
  const out: SoiOverlap[] = []
  const ps = p.planets
  for (let i = 0; i < ps.length; i++) {
    const starClear = periapsis(ps[i]) - soiM(ps[i]) - p.star.radiusM
    if (starClear < 0) out.push({ a: ps[i].id, b: p.star.id, clearanceM: starClear })
    for (let j = i + 1; j < ps.length; j++) {
      const clearanceM = closestGapM(ps[i], ps[j]) - soiM(ps[i]) - soiM(ps[j])
      if (clearanceM < 0) out.push({ a: ps[i].id, b: ps[j].id, clearanceM })
    }
  }
  return out
}

/** The smallest uniform D at which no two planets' SOIs overlap. */
export function minFactorNoOverlap(p: ScaleProfile): number {
  let d = 0
  const ps = p.planets
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++) d = Math.max(d, (soiM(ps[i]) + soiM(ps[j])) / closestGapM(ps[i], ps[j]))
  return d
}

/** float32 spacing (one ulp) at magnitude x. */
export const f32Ulp = (x: number): number => 2 ** (Math.floor(Math.log2(Math.abs(x))) - 23)

/** Mean orbital speed round the star, m/s. */
export const orbitSpeedMs = (p: PlanetSpec): number => (2 * Math.PI * p.orbit.semiMajorAxis) / p.orbit.period

/** Fastest orbital speed round the star (at periapsis, Kepler: mean × √((1 + e) / (1 − e)) for the circular-speed scale), m/s. */
export const periapsisSpeedMs = (p: PlanetSpec): number => orbitSpeedMs(p) * Math.sqrt((1 + p.orbit.eccentricity) / (1 - p.orbit.eccentricity))

/**
 * Travel tiers (owner 2026-12-07, speed session: "in toy mode i d expect getting from earth to moon in about minute max …
 * realistic adult expectations draws my intuition as 5 minutes. would like to stretch to 10 for dedicated users";
 * confirmed as a player setting). Ids as on the speed branch (`calibration/travelTiers.ts`); a tier is not the `toy`
 * grade. Earth → Moon one-way, s.
 */
export type TravelTier = 'toy' | 'adult' | 'dedicated'
export const TRAVEL_TIER_S: Readonly<Record<TravelTier, number>> = { toy: 60, adult: 300, dedicated: 600 }
export const TRAVEL_TIERS = Object.keys(TRAVEL_TIER_S) as TravelTier[]

/** First cosmic speed at a planet's surface, √(gR), m/s: the slowest a ship can go and still hold an orbit there. */
export const firstCosmicMs = (p: PlanetSpec): number => Math.sqrt(p.surfaceGravity * p.radiusM)

/** SOI share the Moon may reach (Q100's fit: the Moon inside 0.8 of its planet's SOI). */
export const MOON_SOI_SHARE = 0.8

/**
 * The Moon carries the travel tier (owner 2026-12-07, "Distance (Recommended)", `docs/UNIVERSE-TIMINGS.md` §11): its
 * orbit radius = planet radius + first cosmic × tier time, so the Earth → Moon leg at first cosmic takes the tier; never
 * nearer than the grade's Moon (the arcade tier keeps it). The home planet's SOI grows to hold it (0.8 rule); its period
 * stays physical (μ = g·R²) and tidally locked. Nothing else moves: planet, station, star orbits.
 */
export function withMoonTier(p: ScaleProfile, tierS: number): ScaleProfile {
  if (!(tierS > 0)) throw new RangeError('a travel tier needs a time > 0')
  const home = p.station.parent
  const moon = home.moon
  if (!moon) return p
  const a = Math.max(moon.orbit.semiMajorAxis, home.radiusM + firstCosmicMs(home) * tierS)
  if (a === moon.orbit.semiMajorAxis) return p
  const period = circularPeriod(home.surfaceGravity, home.radiusM, a)
  const soiFactor = Math.max(home.soiFactor, a / (MOON_SOI_SHARE * home.radiusM))
  const newHome: PlanetSpec = { ...home, soiFactor, moon: { ...moon, orbit: { ...moon.orbit, semiMajorAxis: a, period }, rotationPeriodS: period } }
  const planets = p.planets.map((x) => (x.id === home.id ? newHome : x))
  return { ...p, planets, station: { ...p.station, parent: newHome }, moonTierS: tierS }
}
