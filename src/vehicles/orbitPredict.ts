/**
 * Her predicted path (readouts R5, `docs/research/flight-readouts.md` §3 item 7, A1; owner 2026-12-14: "start R5"):
 * where she goes if he lets go of the keys now. Not a Kepler conic: with no input she coasts on the orbit assist
 * (`Ship.coastStep`: gravity, and a pull to a circular orbit at the radius she settles at), so the prediction replays
 * that same step from her state, one lap ahead. Within the station's reach she is held to it (her coast starts at the
 * station's velocity); within the ground's she hovers with it, which is no orbit: no path.
 */
import { Vector3 } from 'three'
import { coastStep, type CoastState } from './Ship'
import { circularSpeed } from './shipPhysics'

export interface PredictBody {
  mu: number
  /** Sea-level radius, m: the path ends where it meets it. */
  radius: number
  surfaceRadius: number
  soiRadius?: number
}

export interface PredictFrom {
  rel: Vector3
  /** Her velocity relative to the body, after the hold she is under (the station's, inside its reach). */
  vel: Vector3
  orbitRadius: number
  settled: boolean
  accel: number
}

/** Samples on one lap, and steps per sample once the assist has settled. */
export const PATH_SAMPLES = 256
export const STEPS_PER_SAMPLE = 4
/**
 * The first seconds replay at the sim's own step: the assist's pull (τ 1 s, radial 4 s) is stiff against a coarse
 * step, and a 0.5 s step through it put the line 2–3 % of her radius off where she went (R5 exit). After 10 radial τ
 * she is on her circle and a coarse step holds it; settled already (a long coast), the replay is coarse from the start.
 */
export const FINE_S = 40
export const FINE_DT = 1 / 60

export interface Path {
  /** Her places relative to the body, m: the first is where she is. */
  points: Vector3[]
  /** How it ends: a full lap, the ground, out of the body's reach, or a hold catching her (`stop`). */
  end: 'lap' | 'ground' | 'soi' | 'station'
  /** The lap's length, s (2π r / v at her radius). */
  lapS: number
}

/** A hold that would catch her at `rel`, `ahead` s from now ('station' / 'ground'), or null. */
export type PathStop = (rel: Vector3, ahead: number) => 'station' | 'ground' | null

/** One lap of her coast from `s` round `b`, ended where `stop` says a hold catches her. */
export function predictPath(s: PredictFrom, b: PredictBody, stop?: PathStop): Path {
  const r0 = s.rel.length()
  const lapS = (2 * Math.PI * r0) / Math.max(1e-6, circularSpeed(b.mu, r0))
  const dt = lapS / (PATH_SAMPLES * STEPS_PER_SAMPLE)
  const st: CoastState = { rel: s.rel.clone(), vel: s.vel.clone(), orbitRadius: s.orbitRadius, settled: s.settled }
  const points = [st.rel.clone()]
  let t = 0
  for (let i = 0; i < PATH_SAMPLES; i++) {
    const until = (lapS * (i + 1)) / PATH_SAMPLES
    while (t < until - 1e-9) {
      const h = Math.min(t < FINE_S && !s.settled ? FINE_DT : dt, until - t) // settled: on her circle already
      coastStep(st, b, s.accel, h)
      st.rel.addScaledVector(st.vel, h) // as `Ship.update` moves her after the step
      t += h
    }
    const r = st.rel.length()
    if (r <= b.radius) return { points: [...points, st.rel.clone().setLength(b.radius)], end: 'ground', lapS }
    if (b.soiRadius !== undefined && r >= b.soiRadius) return { points: [...points, st.rel.clone()], end: 'soi', lapS }
    const caught = stop?.(st.rel, t)
    if (caught) return { points: [...points, st.rel.clone()], end: caught, lapS }
    points.push(st.rel.clone())
  }
  return { points, end: 'lap', lapS }
}

/** The least distance from `p` to the polyline `pts`, m. */
export function distanceToPath(p: Vector3, pts: readonly Vector3[]): number {
  let best = Infinity
  const ab = new Vector3()
  const ap = new Vector3()
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]!
    ab.subVectors(pts[i + 1]!, a)
    ap.subVectors(p, a)
    const t = Math.max(0, Math.min(1, ap.dot(ab) / Math.max(1e-12, ab.lengthSq())))
    best = Math.min(best, ap.addScaledVector(ab, -t).length())
  }
  return best
}
