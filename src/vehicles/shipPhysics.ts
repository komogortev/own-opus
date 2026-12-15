/**
 * Ship flight rules, as pure functions (no scene, no input). Units: layer units and seconds.
 *
 * - **Speed cap ∝ altitude:** top speed = `perSecond` × altitude above the nearest body's surface,
 *   clamped to [min, max]. Deep space is fast, a planet's neighbourhood is slow, and closing on a
 *   body at the cap is an exponential approach (altitude halves every ln 2 / perSecond seconds).
 * - **Velocity controller:** the ship steers its velocity toward a target (input × cap, or zero
 *   for the inertial dampers) with acceleration limited by thrust / mass.
 * - **Orbit assist:** inside a body's SOI with no input, the velocity relaxes toward a circular
 *   orbit at √(μ/r) along the current direction of travel, plus a slow radial term toward
 *   `targetRadius` (the host picks it, clamped to [minRadius, maxRadius]). The radial term is what
 *   stops drift: the discrete step leaves an O(dt) radial bias that a pure circular-speed target
 *   would integrate into a steady climb. Gravity (μ/r²) is applied whenever the frame is locked
 *   and the ship is not thrusting.
 */
import { Vector3 } from 'three'
import { SYSTEM_UNITS_PER_METRE } from '@/universe/scale'

export interface SpeedCapParams {
  /** Cap per unit of altitude, 1/s. */
  perSecond: number
  /** Floor, units/s (so a ship on the ground can still lift off). */
  min: number
  /** Ceiling, units/s. */
  max: number
}

/**
 * The cap in METRES (S3c scale source; calibration 2026-11-30, `docs/CALIBRATION.md`):
 * ×0.4 per second of altitude (40 m/s at 100 m up), floor 2 m/s (touchdown), ceiling 24 km/s
 * (planet-a → planet-b, 125–325 km apart: 25.9 s / 17.3 s at orbit phases t = 0 / 45). Inside an SOI the TANGENTIAL part of the
 * cap never drops below `ORBIT_FLOOR` × circular speed (see `Ship`), so low orbit stays reachable
 * while a descent follows this altitude cap. Convert with `speedCapFor(unitsPerMetre)`.
 */
export const SPEED_CAP_M: SpeedCapParams = { perSecond: 0.4, min: 2, max: 24_000 }

/** Tangential cap floor inside an SOI, × circular speed at the current radius. */
export const ORBIT_FLOOR = 1.5

export function speedCapFor(unitsPerMetre: number): SpeedCapParams {
  return { perSecond: SPEED_CAP_M.perSecond, min: SPEED_CAP_M.min * unitsPerMetre, max: SPEED_CAP_M.max * unitsPerMetre }
}

/** System-layer cap (1 unit = 250 m): 0.2–250 units/s, the S3a numbers. */
export const SPEED_CAP: SpeedCapParams = speedCapFor(SYSTEM_UNITS_PER_METRE)

export function speedCap(altitude: number, p: SpeedCapParams = SPEED_CAP): number {
  const v = p.perSecond * Math.max(0, altitude)
  return Math.min(p.max, Math.max(p.min, v))
}

/** √(μ/r); 0 for μ ≤ 0 or r ≤ 0. */
export function circularSpeed(mu: number, r: number): number {
  return mu > 0 && r > 0 ? Math.sqrt(mu / r) : 0
}

const _dv = new Vector3()

/**
 * Moves `vel` toward `target` by at most `accel · dt` (in place). Returns `vel`.
 */
export function steerVelocity(vel: Vector3, target: Vector3, accel: number, dt: number): Vector3 {
  _dv.subVectors(target, vel)
  const max = accel * dt
  const len = _dv.length()
  if (len > max) _dv.multiplyScalar(max / len)
  return vel.add(_dv)
}

const _dr = new Vector3()

/**
 * As `steerVelocity`, but the change along `axis` (a unit vector) is served first and the rest gets what is left of
 * `accel · dt` (H4.4: her braking toward the ground must not be spent on a sideways error, live check 2026-12-12: at the
 * station-to-ground handover 685 m/s sideways took the budget and she touched down at 22.6 m/s). Returns `vel`.
 */
export function steerVelocityAxisFirst(vel: Vector3, target: Vector3, accel: number, dt: number, axis: Vector3): Vector3 {
  _dv.subVectors(target, vel)
  const max = accel * dt
  const along = _dv.dot(axis)
  const a = Math.max(-max, Math.min(max, along))
  _dr.copy(axis).multiplyScalar(along)
  _dv.sub(_dr) // the rest, across the axis
  const left = Math.sqrt(Math.max(0, max * max - a * a))
  const len = _dv.length()
  if (len > left) _dv.multiplyScalar(left / len)
  return vel.add(_dv).addScaledVector(axis, a)
}

export interface OrbitAssistParams {
  /** Time constant of the velocity relaxation toward the circular target, s. */
  tau: number
  /** Time constant of the radial correction toward `targetRadius`, s. */
  radialTau: number
  /** Radius the assist holds; clamped to [minRadius, maxRadius]. */
  targetRadius: number
  minRadius: number
  maxRadius: number
  /** Acceleration limit (thrust / mass), units/s². */
  accel: number
}

const _rh = new Vector3()
const _th = new Vector3()
const _target = new Vector3()
const _fallbackAxis = new Vector3()

/**
 * Applies one step of gravity and (if `assist`) the circularisation assist to `vel`, for a ship at
 * `rel` from the body's centre. Does not move the ship; the caller integrates position after this
 * (semi-implicit Euler, which keeps a bare orbit's energy bounded).
 */
export function orbitStep(
  rel: Vector3,
  vel: Vector3,
  mu: number,
  dt: number,
  assist: OrbitAssistParams | null,
): void {
  const r = rel.length()
  if (!(r > 0)) return
  _rh.copy(rel).divideScalar(r)
  vel.addScaledVector(_rh, (-mu / (r * r)) * dt)
  if (!assist) return

  // Direction of travel around the body; a ship hovering with no tangential speed picks the
  // prograde direction of an equatorial orbit (world up × radial), or any perpendicular.
  _th.copy(vel).addScaledVector(_rh, -vel.dot(_rh))
  if (_th.lengthSq() < 1e-12) {
    _th.crossVectors(_fallbackAxis.set(0, 1, 0), _rh)
    if (_th.lengthSq() < 1e-12) _th.crossVectors(_fallbackAxis.set(1, 0, 0), _rh)
  }
  _th.normalize()
  const rStar = Math.min(assist.maxRadius, Math.max(assist.minRadius, assist.targetRadius))
  _target.copy(_th).multiplyScalar(circularSpeed(mu, r)).addScaledVector(_rh, (rStar - r) / assist.radialTau)
  // Exact exponential relaxation, then the thrust limit.
  const k = 1 - Math.exp(-dt / assist.tau)
  _target.sub(vel).multiplyScalar(k).add(vel)
  steerVelocity(vel, _target, assist.accel, dt)
}
