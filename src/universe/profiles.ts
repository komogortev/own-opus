/**
 * Scale profiles (owner 2026-12-03): scale is graded. **Toy** is the project's setting now (2 km planets; distances and
 * rotation cycles free to tinker); **pseudo-real** is the maximum offered for now; **real** is a later grade.
 *
 * A profile holds every body, orbit and rotation value of one grade. Toy is exactly today's specs (`scale.ts`,
 * `station.ts`). Pseudo-real comes from NASA's data (`solarData.ts`) and the factors below. The game modules build
 * their layers from the profile picked in Settings (`activeProfile.ts`); calibration and tests keep toy.
 *
 * Pseudo-real rules (balance = SolarHitchHiker's, owner 2026-12-03; `docs/UNIVERSE-TIMINGS.md` §8):
 *  - planets: real diameter × `size` (1/100), real surface gravity; planets are 1,000× too big against distances;
 *  - orbits round the star: real distance × `distance` (1/100,000), real eccentricity and inclination;
 *  - the star: real radius × `distance` × `starVsOrbit` (10), about Earth's size: a star scaled with the distances
 *    alone (6.96 km) would be smaller than Earth, one scaled with the planets would swallow Earth's orbit;
 *  - SOI = radius × `soiFactor` (4): the toy rule (8) makes Earth's and Mars's SOIs overlap at these distances;
 *  - terrain: real elevation maps (Earth, Mars) in place of noise, shaded by the toon colour bands (`heightmaps/`);
 *  - relief: the real highest point ÷ the real radius (owner 2026-12-03: "Real ÷100"), so Earth's mountains reach
 *    8,849 m × 1/100 ≈ 88 m and Mars's ≈ 219 m (toy keeps 3 %);
 *  - calendar: real days, years and spins on the station clock (1 station min = 1/STATION_MIN_PER_UNIVERSE_S universe s);
 *  - near a planet orbits stay physical (μ = g·R²), so the station's lap follows from size and gravity.
 * planet-a stands for Earth, planet-b for Mars (the toy system's two planets). The Moon (Q100, `moon.ts`) is pulled in
 * to fit Earth's reach in both profiles: at these factors its true orbit (384,400 km × size = 3,844 km) would lie
 * beyond Earth's distance from the star (1,496 km).
 */
import { EARTH_G, PLANET_A, PLANET_B, PLANET_SPECS, STAR_SPEC, type PlanetSpec, type StarSpec } from './scale'
import { STATION_A, stationOrbit, type StationSpec } from './station'
import { moonFor } from './moon'
import { STATION_MIN_PER_UNIVERSE_S } from './time'
import { HIGHEST_POINT_M, SOLAR, SUN, type RealBody } from './solarData'
import { heightmapRange, type HeightmapId } from './heightmaps'
import type { Calendar, DistanceCalibration } from './distance'
import { realScaleProfile } from './realScaleProfile'

export type ScaleGrade = 'toy' | 'pseudo-real' | 'real'
export const SCALE_GRADES: readonly ScaleGrade[] = ['toy', 'pseudo-real', 'real']

export interface ScaleProfile {
  grade: ScaleGrade
  label: string
  /** Selectable in Settings (toy and pseudo-real; real has no profile yet). */
  available: boolean
  star: StarSpec
  planets: readonly PlanetSpec[]
  station: StationSpec
  /** Which real body each planet stands for (pseudo-real); empty for toy. */
  standsFor: Readonly<Record<string, string>>
  /** Star radius / orbit as a multiple of the real ratio (pseudo-real 10); unset = no promise (toy). */
  starVsOrbit?: number
  /**
   * Universe distance factor D (INBOX 01c2b984, `distance.ts`): the star orbits in `planets` are the grade's own × D
   * (× any per-orbit factor in `distance`). 1 = the grade's own distances. Planet-local orbits never scale.
   */
  distanceFactor: number
  /** The distance calibration applied (unset = the grade's own distances). */
  distance?: DistanceCalibration
  /** The calendar applied: home planet's day and the year rule (unset = the grade's own). */
  calendar?: Calendar
  /** The combination this profile was built from (`combinations.ts`); unset = its grade's own profile. */
  comboId?: string
  /** The travel tier the Moon carries (Earth → Moon one-way at first cosmic, s; `withMoonTier`); unset = the grade's Moon. */
  moonTierS?: number
  /** Station minutes per universe second; unset = `STATION_MIN_PER_UNIVERSE_S` (toy: 1 s = 1 station min). */
  stationMinPerUniverseS?: number
  /**
   * Pseudo-real's modifiers on real values (`realScaleProfile.ts`, UNIVERSE-TIMINGS §12): distance, body size, the gravity
   * the ship feels, time. Unset on toy (its bodies are not real × anything).
   */
  modifiers?: { distance: number; body: number; gravity: number; time: number }
}

/** A planet with its Moon (Q100), for a station of `station`'s orbit round it. */
function withMoon(planet: PlanetSpec, station: StationSpec): PlanetSpec {
  return { ...planet, moon: moonFor(planet, stationOrbit({ ...station, parent: planet }).semiMajorAxis) }
}

const TOY_EARTH = withMoon(PLANET_A, STATION_A)

/** Today's specs (`scale.ts`, `station.ts`), and the Moon round planet-a (Q100). */
export const TOY: ScaleProfile = {
  grade: 'toy',
  label: 'Toy',
  available: true,
  star: STAR_SPEC,
  planets: PLANET_SPECS.map((p) => (p.id === PLANET_A.id ? TOY_EARTH : p)),
  station: { ...STATION_A, parent: TOY_EARTH },
  standsFor: {},
  distanceFactor: 1,
}

export interface PseudoRealFactors {
  /** Planet diameters × this. */
  size: number
  /** Distances round the star × this. */
  distance: number
  /** The star's radius against its orbits, × the real ratio (SolarHitchHiker: ≈ 10). */
  starVsOrbit: number
  /** SOI = planet radius × this. */
  soiFactor: number
  /** Station altitude above the planet, real metres before × size (≈ ISS, `[inferred]`, not from the fact sheet). */
  stationAltitudeRealM: number
}

/** Owner 2026-12-03: SolarHitchHiker's balance (planets 1,000× against distances, star ≈ 10× against its orbit). */
export const PSEUDO_REAL_FACTORS: PseudoRealFactors = { size: 1 / 100, distance: 1 / 100_000, starVsOrbit: 10, soiFactor: 4, stationAltitudeRealM: 400_000 }

const DEG = Math.PI / 180
/** Station-clock hours → universe seconds. */
const hoursToUniverseS = (h: number) => (h * 60) / STATION_MIN_PER_UNIVERSE_S

function pseudoPlanet(toy: PlanetSpec, real: RealBody, highestM: number, f: PseudoRealFactors, map: { id: HeightmapId; seaValue: number }): PlanetSpec {
  return {
    ...toy,
    radiusM: (real.diameterKm / 2) * 1000 * f.size,
    surfaceGravity: real.gravity,
    soiFactor: f.soiFactor,
    relief: highestM / ((real.diameterKm / 2) * 1000),
    heightmap: map,
    orbit: {
      semiMajorAxis: real.distanceMkm * 1e9 * f.distance,
      eccentricity: real.eccentricity,
      period: hoursToUniverseS(real.periodD * 24),
      phase: toy.orbit.phase,
      inclination: real.inclinationDeg * DEG,
    },
    rotationPeriodS: hoursToUniverseS(Math.abs(real.rotationH)),
    obliquityDeg: real.obliquityDeg,
  }
}

/** The pseudo-real profile for given factors. */
export function pseudoReal(f: PseudoRealFactors = PSEUDO_REAL_FACTORS): ScaleProfile {
  // Earth: bytes ≤ 2 are ocean (68 % of the map; real Earth ≈ 71 %); Mars: no sea, its lowest point is height 0.
  const station = { ...STATION_A, altitudeM: f.stationAltitudeRealM * f.size, artificialG: EARTH_G }
  // Earth's own colours on its real heights (outside-world 2026-12-05); toy keeps the temperate bands (Q104).
  const a = withMoon({ ...pseudoPlanet(PLANET_A, SOLAR.earth, HIGHEST_POINT_M.earth, f, { id: 'earth', seaValue: 2.5 }), palette: 'earth' }, station)
  const b = { ...pseudoPlanet(PLANET_B, SOLAR.mars, HIGHEST_POINT_M.mars, f, { id: 'mars', seaValue: heightmapRange('mars').min }), palette: 'mars' }
  return {
    grade: 'pseudo-real',
    label: 'Pseudo-real',
    available: true,
    star: { ...STAR_SPEC, radiusM: SUN.radiusKm * 1000 * f.distance * f.starVsOrbit },
    planets: [a, b],
    station: { ...station, parent: a },
    standsFor: { [a.id]: 'earth', [b.id]: 'mars' },
    starVsOrbit: f.starVsOrbit,
    distanceFactor: 1,
  }
}

/** The first pseudo-real profile (SolarHitchHiker balance, 2026-12-03): kept for comparison, not offered in Settings. */
export const PSEUDO_REAL_HITCHHIKER: ScaleProfile = { ...pseudoReal(), label: 'Pseudo-real (SolarHitchHiker balance)', available: false }

/** Pseudo-real (owner 2026-12-07: "The real scale seems good to be default as first profile pseudo-real"): real × 1/100, real time. */
export const PSEUDO_REAL: ScaleProfile = realScaleProfile()

export function profileFor(grade: ScaleGrade): ScaleProfile | undefined {
  return grade === 'toy' ? TOY : grade === 'pseudo-real' ? PSEUDO_REAL : undefined
}

/** Station minutes per universe second for a profile. */
export const stationMinPerUniverseS = (p: ScaleProfile): number => p.stationMinPerUniverseS ?? STATION_MIN_PER_UNIVERSE_S

/** Station lap in universe seconds for a profile (physical: μ = g·R²). */
export const stationPeriodS = (p: ScaleProfile): number => stationOrbit(p.station).period

export interface RatioRow {
  what: string
  profile: number
  real: number
}

/**
 * The ratios pseudo-real promises to keep, measured on a profile against the real data: planet size b/a, orbit b/a, year
 * b/a, spin/year per planet, eccentricity and inclination per planet, star radius / orbit of a. Returns rows off by
 * more than `tol` (relative; absolute for values near 0).
 */
export function ratioErrors(p: ScaleProfile, tol = 0.01): RatioRow[] {
  const [a, b] = p.planets
  const ra = SOLAR.earth
  const rb = SOLAR.mars
  const yearA = a.orbit.period
  const rows: RatioRow[] = [
    { what: 'radius b/a', profile: b.radiusM / a.radiusM, real: rb.diameterKm / ra.diameterKm },
    { what: 'orbit b/a', profile: b.orbit.semiMajorAxis / a.orbit.semiMajorAxis, real: rb.distanceMkm / ra.distanceMkm },
    { what: 'year b/a', profile: b.orbit.period / yearA, real: rb.periodD / ra.periodD },
    { what: 'spin/year a', profile: (a.rotationPeriodS ?? NaN) / yearA, real: Math.abs(ra.rotationH) / (ra.periodD * 24) },
    { what: 'spin/year b', profile: (b.rotationPeriodS ?? NaN) / b.orbit.period, real: Math.abs(rb.rotationH) / (rb.periodD * 24) },
    { what: 'relief a', profile: a.relief, real: HIGHEST_POINT_M.earth / ((ra.diameterKm / 2) * 1000) },
    { what: 'relief b', profile: b.relief, real: HIGHEST_POINT_M.mars / ((rb.diameterKm / 2) * 1000) },
    { what: 'eccentricity a', profile: a.orbit.eccentricity, real: ra.eccentricity },
    { what: 'eccentricity b', profile: b.orbit.eccentricity, real: rb.eccentricity },
    { what: 'inclination b', profile: b.orbit.inclination / DEG, real: rb.inclinationDeg },
    { what: 'star radius / orbit a', profile: p.star.radiusM / a.orbit.semiMajorAxis, real: (SUN.radiusKm / (ra.distanceMkm * 1e6)) * (p.starVsOrbit ?? 1) },
  ]
  return rows.filter((r) => {
    const d = Math.abs(r.profile - r.real)
    return !(Math.abs(r.real) < 1e-6 ? d <= tol : d / Math.abs(r.real) <= tol)
  })
}
