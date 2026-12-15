/**
 * Sky cycles measured from the one frame tree (INBOX 01c2b984, owner 2026-12-07: "assess projections of time scales
 * based on directions for race to moon"): how long the sun takes to come round in the planet's sky and in the station's
 * windows, and which way it goes. Measured by stepping `UniverseFrames`, not derived from a formula, so a sign error in
 * the spin or the orbit sense shows here as it would in play.
 */
import { Vector3 } from 'three'
import { UniverseFrames, starDirectionInBody } from './station'
import type { ScaleProfile } from './profiles'
import { makePose } from './frames'

export interface SunCycle {
  /** Time for the sun to come back to the same place, universe s (Infinity: it does not turn). */
  periodS: number
  /** +1: the sun turns the way the planet's own spin carries the sky (rises in the east, as on Earth); −1: backwards. */
  sense: 1 | -1
}

/** Signed angle of `v` about +Y in the XZ plane, radians. */
const azimuth = (v: Vector3) => Math.atan2(v.z, v.x)

/** Unwraps a series of angles and fits the mean rate, rad/s. */
function meanRate(angles: number[], dt: number): number {
  let total = 0
  for (let i = 1; i < angles.length; i++) {
    let d = angles[i] - angles[i - 1]
    while (d > Math.PI) d -= 2 * Math.PI
    while (d < -Math.PI) d += 2 * Math.PI
    total += d
  }
  return total / (dt * (angles.length - 1))
}

function cycle(rate: number, skyRate: number): SunCycle {
  if (Math.abs(rate) < 1e-12) return { periodS: Infinity, sense: 1 }
  return { periodS: (2 * Math.PI) / Math.abs(rate), sense: Math.sign(rate) === Math.sign(skyRate) ? 1 : -1 }
}

/**
 * The sun's cycle on the surface of the station's planet: its azimuth in the planet's own turning frame, stepped over
 * `spanS` (default: two of the shortest cycle involved). The sky's own turn (the planet spinning under a fixed star) is
 * the reference sense.
 */
export function surfaceSunCycle(p: ScaleProfile, spanS?: number): SunCycle {
  const planet = p.station.parent
  const frames = new UniverseFrames(p.planets, p.station)
  const spin = planet.rotationPeriodS ?? Infinity
  const span = spanS ?? 2 * Math.min(spin, planet.orbit.period)
  const n = 4000
  const dt = span / n
  const angles: number[] = []
  const v = new Vector3()
  for (let i = 0; i <= n; i++) angles.push(azimuth(starDirectionInBody(frames, planet, i * dt, v)))
  // the sky's own sense: a star fixed in the world, seen from the turning planet
  const fixed: number[] = []
  const still = { ...planet, orbit: { ...planet.orbit, period: 1e18 } }
  const stillFrames = new UniverseFrames([still], undefined)
  for (let i = 0; i <= n; i++) fixed.push(azimuth(starDirectionInBody(stillFrames, still, i * dt, v)))
  return cycle(meanRate(angles, dt), meanRate(fixed, dt))
}

/**
 * The sun's cycle through the station's windows: the angle of the star direction about the station's orbit normal,
 * relative to the station's radial (its "up" away from the planet), stepped over `spanS`.
 */
export function stationSunCycle(p: ScaleProfile, spanS?: number): SunCycle {
  const frames = new UniverseFrames(p.planets, p.station)
  const lap = frames.station!.orbit.period
  const span = spanS ?? 2 * Math.min(lap, p.station.parent.orbit.period)
  const n = 4000
  const dt = span / n
  const sp = makePose()
  const pp = makePose()
  const up = new Vector3()
  const toStar = new Vector3()
  const rel: number[] = []
  const lapAngles: number[] = []
  for (let i = 0; i <= n; i++) {
    frames.pose(p.station.id, i * dt, sp)
    frames.pose(p.station.parent.id, i * dt, pp)
    up.copy(sp.position).sub(pp.position)
    toStar.copy(pp.position).negate()
    // project both into the planet's orbital (XZ) plane: the station's tilt is ignored for the cycle length
    const a = Math.atan2(up.z, up.x)
    rel.push(Math.atan2(toStar.z, toStar.x) - a)
    lapAngles.push(-a)
  }
  return cycle(meanRate(rel, dt), meanRate(lapAngles, dt))
}
