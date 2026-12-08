import { describe, expect, it } from 'vitest'
import { STATION_A, stationOrbit } from './station'
import { isolatedFallTime, parentMu, STATION_MASS_FRACTION, STATION_SOFTENING_M, stationMu, stationPull, stationPullAt, tideAt, tideBalanceRadius } from './stationGravity'

describe('station mass and pull (owner 2026-12-07: (a) station pulls ships, 1 % of planet-a)', () => {
  const mu = stationMu(STATION_A)
  const muP = parentMu(STATION_A)
  const R = stationOrbit(STATION_A).semiMajorAxis

  it('mass is 1 % of planet-a: μ ≈ 3.9e5 m³/s²', () => {
    expect(STATION_MASS_FRACTION).toBe(0.01)
    expect(muP).toBeCloseTo(9.81 * 2000 * 2000, -3)
    expect(mu).toBeCloseTo(3.924e5, -2)
  })

  it('the figures the decision quotes: 0.044 m/s² at 3 km, a ~4.9 min fall from 3 km, felt inside ~1 km of the tide', () => {
    expect(stationPullAt(3000, mu)).toBeCloseTo(0.0430, 3) // softened; unsoftened 0.0436
    expect(isolatedFallTime(3000, mu) / 60).toBeCloseTo(4.85, 1)
    expect(R).toBe(6000)
    const rb = tideBalanceRadius(mu, muP, R)
    expect(rb).toBeGreaterThan(950)
    expect(rb).toBeLessThan(1100)
    // at 3 km the planet's tide is ~25× the station's pull (the measurement behind the call)
    expect(tideAt(3000, muP, R) / stationPullAt(3000, mu)).toBeGreaterThan(20)
  })

  it('pulls toward the station, zero at the centre, bounded peak 2μ/(3√3ε²) at r = ε/√2', () => {
    const a = stationPull([1000, 0, 0], mu)
    expect(a[0]).toBeLessThan(0)
    expect(a[1]).toBe(-0)
    expect(stationPull([0, 0, 0], mu)).toEqual([-0, -0, -0])
    const eps = STATION_SOFTENING_M
    const peak = (2 * mu) / (3 * Math.sqrt(3) * eps * eps)
    expect(stationPullAt(eps / Math.SQRT2, mu)).toBeCloseTo(peak, 6)
    for (let r = 1; r < 5000; r += 7) expect(stationPullAt(r, mu)).toBeLessThanOrEqual(peak + 1e-9)
    expect(peak).toBeLessThan(2) // < 2 m/s² anywhere: gentle
    // KNOWN POSITIVE for the bound: an unsoftened point mass at 100 m pulls 39 m/s², over 10× the peak; the softening
    // is what keeps the hull free of a spike
    expect(mu / 100 ** 2).toBeGreaterThan(peak * 10)
  })
})
