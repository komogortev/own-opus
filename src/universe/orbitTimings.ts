/**
 * Orbit timings as one readable record (outside-world calibration, owner 2026-12-05): the station's lap, the planet's
 * spin and the Moon's lap of a profile, and the ratios between them that decide what the orbit view shows (the ground
 * track's wave, how fast the Moon moves), against the real ISS, Earth and Moon (`REAL`).
 */
import type { ScaleProfile } from './profiles'
import { stationOrbit } from './station'
import { TOY_SPIN_PERIOD_S } from './scale'
import { SOLAR } from './solarData'

/** Real references. ISS: period 92.7 min (about 400 km up), inclination 51.6 deg. Earth sidereal day 23.9345 h. Moon 27.3217 d. */
export const REAL = {
  stationPeriodS: 92.7 * 60,
  siderealDayS: 23.9345 * 3600,
  moonPeriodS: SOLAR.moon.periodD * 86400,
  inclinationDeg: 51.6,
} as const

export interface OrbitTimings {
  grade: string
  /** Universe seconds. */
  stationPeriodS: number
  spinPeriodS: number
  moonPeriodS: number
  /** Station laps per planet (sidereal) day. */
  lapsPerDay: number
  /** Degrees the ground turns under the station in one lap, unwrapped (the next lap starts this far west). */
  driftPerLapDeg: number
  /** The same wrapped to (-180, 180]: how far west the next lap's equator crossing lands on a map. */
  driftWrappedDeg: number
  maxLatDeg: number
  /** Station laps per Moon lap. */
  moonPerStation: number
  /** Moon lap in planet days. */
  moonDays: number
  /** Real seconds at `pace` for one station lap / one planet day / one Moon lap. */
  realS: { station: number; day: number; moon: number }
}

const wrap180 = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180

/** Measures one profile at time pace `pace` (universe s per real s); `stationPeriodS` overrides the lap (tests). */
export function measureOrbitTimings(p: ScaleProfile, pace = 1, stationPeriodS?: number): OrbitTimings {
  const T = stationPeriodS ?? stationOrbit(p.station).period
  const spin = p.station.parent.rotationPeriodS ?? TOY_SPIN_PERIOD_S
  const moon = p.station.parent.moon?.orbit.period ?? NaN
  const drift = (T / spin) * 360
  return {
    grade: p.grade,
    stationPeriodS: T,
    spinPeriodS: spin,
    moonPeriodS: moon,
    lapsPerDay: spin / T,
    driftPerLapDeg: drift,
    driftWrappedDeg: wrap180(drift),
    maxLatDeg: p.station.inclinationDeg ?? 0,
    moonPerStation: moon / T,
    moonDays: moon / spin,
    realS: { station: T / pace, day: spin / pace, moon: moon / pace },
  }
}
