/**
 * Analytic (Keplerian) orbits — planets are kinematic: position is a pure function of time.
 * Units are whatever the caller passes for `semiMajorAxis`; the result is in the same units.
 */

export interface KeplerOrbit {
  /** Semi-major axis (length units). */
  semiMajorAxis: number
  /** 0 = circle, 0 < e < 1 = ellipse. */
  eccentricity: number
  /** Orbital period in seconds of sim time. Must be > 0. */
  period: number
  /** Mean anomaly at t = 0, radians. */
  phase: number
  /** Inclination of the orbital plane about the X axis, radians. */
  inclination: number
}

const TWO_PI = Math.PI * 2

/** Solves Kepler's equation E − e·sin E = M for E (Newton, converges for e < 1). */
export function solveEccentricAnomaly(meanAnomaly: number, e: number): number {
  const M = ((meanAnomaly % TWO_PI) + TWO_PI) % TWO_PI
  let E = e < 0.8 ? M : Math.PI
  for (let i = 0; i < 30; i++) {
    const f = E - e * Math.sin(E) - M
    const dE = f / (1 - e * Math.cos(E))
    E -= dE
    if (Math.abs(dE) < 1e-12) break
  }
  return E
}

/**
 * Position on the orbit at time `t`, written into `out` ([x, y, z]); returns `out`.
 * Orbit plane = XZ (Y up), tilted by `inclination` about X. Periapsis on +X.
 * Throws RangeError when period <= 0 or eccentricity is outside [0, 1).
 */
export function orbitPosition(
  orbit: KeplerOrbit,
  t: number,
  out: [number, number, number] = [0, 0, 0],
): [number, number, number] {
  const { semiMajorAxis: a, eccentricity: e, period, phase, inclination } = orbit
  if (!(period > 0)) throw new RangeError(`orbit period must be > 0, got ${period}`)
  if (!(e >= 0 && e < 1)) throw new RangeError(`eccentricity must be in [0, 1), got ${e}`)
  const M = phase + (TWO_PI * t) / period
  const E = solveEccentricAnomaly(M, e)
  // Perifocal coordinates.
  const px = a * (Math.cos(E) - e)
  const pz = a * Math.sqrt(1 - e * e) * Math.sin(E)
  // Tilt about X: z rotates into y.
  out[0] = px
  out[1] = pz * Math.sin(inclination)
  out[2] = pz * Math.cos(inclination)
  return out
}
