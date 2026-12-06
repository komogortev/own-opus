import { describe, expect, it } from 'vitest'
import { orbitPosition, solveEccentricAnomaly, type KeplerOrbit } from './orbit'

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** The check the exit test relies on: one full period brings the body back to where it started. */
function returnsAfter(orbit: KeplerOrbit, candidatePeriod: number, tol = 1e-6): boolean {
  const p0 = orbitPosition(orbit, 0, [0, 0, 0])
  const p1 = orbitPosition(orbit, candidatePeriod, [0, 0, 0])
  return dist(p0, p1) <= tol * orbit.semiMajorAxis
}

const ellipse: KeplerOrbit = {
  semiMajorAxis: 400,
  eccentricity: 0.3,
  period: 120,
  phase: 0.7,
  inclination: 0.2,
}

describe('orbitPosition', () => {
  it('position at t = period equals position at t = 0 (known positive)', () => {
    expect(returnsAfter(ellipse, ellipse.period)).toBe(true)
    expect(returnsAfter({ ...ellipse, eccentricity: 0 }, ellipse.period)).toBe(true)
    expect(returnsAfter(ellipse, ellipse.period * 1000)).toBe(true)
  })

  it('a wrong period fails the same check (negative control)', () => {
    expect(returnsAfter(ellipse, ellipse.period * 1.01)).toBe(false)
    expect(returnsAfter(ellipse, ellipse.period / 2)).toBe(false)
    expect(returnsAfter(ellipse, ellipse.period * 0.999)).toBe(false)
  })

  it('circular orbit keeps constant radius = a in the XZ plane', () => {
    const circle = { ...ellipse, eccentricity: 0, inclination: 0 }
    for (const t of [0, 13, 37.5, 99]) {
      const p = orbitPosition(circle, t)
      expect(Math.hypot(p[0], p[1], p[2])).toBeCloseTo(400, 9)
      expect(p[1]).toBeCloseTo(0, 12)
    }
  })

  it('ellipse spans periapsis a(1−e) and apoapsis a(1+e)', () => {
    const o = { ...ellipse, phase: 0 }
    expect(Math.hypot(...orbitPosition(o, 0))).toBeCloseTo(400 * 0.7, 9)
    expect(Math.hypot(...orbitPosition(o, o.period / 2))).toBeCloseTo(400 * 1.3, 9)
  })

  it('rejects a non-positive period and e >= 1', () => {
    expect(() => orbitPosition({ ...ellipse, period: 0 }, 1)).toThrow(RangeError)
    expect(() => orbitPosition({ ...ellipse, eccentricity: 1 }, 1)).toThrow(RangeError)
  })
})

describe('solveEccentricAnomaly', () => {
  it('satisfies Kepler’s equation at high eccentricity', () => {
    for (const M of [0.01, 1, 3, 5.5]) {
      const E = solveEccentricAnomaly(M, 0.95)
      expect(E - 0.95 * Math.sin(E)).toBeCloseTo(M, 10)
    }
  })
})
