/**
 * The pseudo-real grade since 2026-12-07 (first a dev view, owner 2026-12-07: "Make the 5174 render pseudo-real at real settings. So real distances.
 * And scales modified by same scale. The time is real too, 24 hours a day"). Owner 2026-12-07: "The real scale seems good to be default as first profile
 * pseudo-real"; the earlier SolarHitchHiker balance stays as `PSEUDO_REAL_HITCHHIKER` (`profiles.ts`).
 *
 * Every length is real × `REAL_VIEW_SCALE` (1/100): bodies, orbits round the Sun, the Moon's distance, the station's
 * height, the SOI (the real Laplace SOI × the factor). Time is real: spins, years and months in real seconds.
 * Orbit periods follow T = 2π√(a³ / gR²); with every length × s they stay real only if gravity is × s too, so the planets'
 * (and the Moon's) surface gravity is real × s here: the station laps in ≈ 92 min, the Moon in ≈ 27 d. Walking keeps the
 * real value: `walkGravity` (planets, owner 2026-12-08) and the station's `artificialG` (9.81).
 * The station clock runs on real time too (`REAL_MIN_PER_UNIVERSE_S`, owner 2026-12-07: "Hookup HUD clock to real time"):
 * at pace ×1 a station day lasts 24 real hours.
 */
import { EARTH_G, PLANET_A, PLANET_B, STAR_SPEC, type PlanetSpec } from './scale'
import { STATION_A, stationOrbit } from './station'
import { moonFor } from './moon'
import { circularPeriod } from './frames'
import { HIGHEST_POINT_M, SOLAR, SUN, type RealBody } from './solarData'
import { heightmapRange } from './heightmaps'
import type { ScaleProfile } from './profiles'
import { REAL_MIN_PER_UNIVERSE_S } from './time'

export const REAL_VIEW_SCALE = 1 / 100

/**
 * Pseudo-real's modifiers on real values (owner 2026-12-08: "it seems one number is not good enough, propose realistic
 * modifiers for comfortable world synchronization", then "ok, all approved" for PS + TS, docs/UNIVERSE-TIMINGS.md §12).
 * Distances (star orbits, the Moon's distance, the SOIs) are real × the view scale s; the rest are separate:
 *  - body: planet, Moon and Sun radii and the station's height above the ground, × real;
 *  - gravity: what the ship feels (μ = g·R²), × real; on foot it is always real (`walkGravity`);
 *  - time: spins, years and the station clock, × real.
 * The planet-local orbits (station lap, Moon month) stay physical; they keep their real ratio to the day only when
 * √(body / gravity) = time (`modifierDrift`). P1 (s, s, 1) and PS (s, 1, √s: Froude similarity) both hold it.
 */
export interface PseudoRealModifiers {
  body: number
  gravity: number
  time: number
}

/** P1: everything × s, the ship's gravity × s so the orbits run on real time (owner 2026-12-07). */
export const P1_MODIFIERS: PseudoRealModifiers = { body: REAL_VIEW_SCALE, gravity: REAL_VIEW_SCALE, time: 1 }
/** PS: lengths × s, real gravity, time × √s (Froude): every clock ratio real (owner 2026-12-08, "ok, all approved"). */
export const PS_MODIFIERS: PseudoRealModifiers = { body: REAL_VIEW_SCALE, gravity: 1, time: Math.sqrt(REAL_VIEW_SCALE) }

/** How far the planet-local orbits drift from the calendar: √(body / gravity) / time − 1 (0 = laps per day stay real). */
export const modifierDrift = (m: PseudoRealModifiers): number => Math.sqrt(m.body / m.gravity) / m.time - 1

const DEG = Math.PI / 180
const H = 3600
/** Real Laplace SOI, km `[inferred]` (well-known values, not on the NASA sheets). */
const SOI_KM = { earth: 924_000, mars: 577_000 } as const

function planet(base: PlanetSpec, real: RealBody, highestM: number, soiKm: number, s: number, m: PseudoRealModifiers, extra: Partial<PlanetSpec>): PlanetSpec {
  const radiusM = (real.diameterKm / 2) * 1000 * m.body
  return {
    ...base,
    ...extra,
    radiusM,
    surfaceGravity: real.gravity * m.gravity,
    walkGravity: real.gravity, // on the ground (owner 2026-12-08: "Yes, walk at 9.81")
    soiFactor: (soiKm * 1000 * s) / radiusM,
    relief: highestM / ((real.diameterKm / 2) * 1000),
    orbit: {
      semiMajorAxis: real.distanceMkm * 1e9 * s,
      eccentricity: real.eccentricity,
      period: real.periodD * 24 * H * m.time,
      phase: base.orbit.phase,
      inclination: real.inclinationDeg * DEG,
    },
    rotationPeriodS: Math.abs(real.rotationH) * H * m.time,
    obliquityDeg: real.obliquityDeg,
  }
}

export function realScaleProfile(s = REAL_VIEW_SCALE, m: PseudoRealModifiers = { body: s, gravity: s, time: 1 }): ScaleProfile {
  const earth0 = planet(PLANET_A, SOLAR.earth, HIGHEST_POINT_M.earth, SOI_KM.earth, s, m, { heightmap: { id: 'earth', seaValue: 2.5 }, palette: 'earth' })
  const mars = planet(PLANET_B, SOLAR.mars, HIGHEST_POINT_M.mars, SOI_KM.mars, s, m, { heightmap: { id: 'mars', seaValue: heightmapRange('mars').min }, palette: 'mars' })
  const station = { ...STATION_A, altitudeM: 400_000 * m.body, artificialG: EARTH_G, parent: earth0 }
  // the Moon at its real distance × s (not `moonFor`'s sky rule), real eccentricity; period physical at the scaled gravity
  const m0 = moonFor(earth0, stationOrbit(station).semiMajorAxis)
  const a = SOLAR.moon.distanceMkm * 1e9 * s
  const period = circularPeriod(earth0.surfaceGravity, earth0.radiusM, a)
  const moon: PlanetSpec = { ...m0, walkGravity: SOLAR.moon.gravity, orbit: { ...m0.orbit, semiMajorAxis: a, period }, rotationPeriodS: period }
  const earth = { ...earth0, moon }
  return {
    grade: 'pseudo-real',
    distanceFactor: 1,
    label: m.time === 1 ? 'Pseudo-real (real × 1/100)' : `Pseudo-real synced (lengths × 1/${Math.round(1 / s)}, time × 1/${Math.round(1 / m.time)})`,
    available: true,
    star: { ...STAR_SPEC, radiusM: SUN.radiusKm * 1000 * m.body },
    planets: [earth, mars],
    station: { ...station, parent: earth },
    standsFor: { [earth.id]: 'earth', [mars.id]: 'mars' },
    starVsOrbit: m.body / s,
    stationMinPerUniverseS: REAL_MIN_PER_UNIVERSE_S / m.time, // 24 station h = one real day × time
    modifiers: { distance: s, ...m },
  }
}
