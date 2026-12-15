/**
 * Readouts R1: the gauge's fill math. Known positives: a radial speed at the tangential cap reads over 1 (the ellipse
 * keeps the two caps apart); a run at walk speed reads under 1 (the boost is the run's own limit).
 */
import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { shipFill, walkFill } from './speedShare'

describe('speed share', () => {
  it('one cap in every direction without a body direction', () => {
    expect(shipFill(new Vector3(3, 4, 0), 10, 999, null)).toBeCloseTo(0.5, 12)
    expect(shipFill(new Vector3(0, 0, 10), 10, 10, null)).toBeCloseTo(1, 12)
  })
  it('locked to a body: the radial part against cap, the part along the orbit against capT', () => {
    const up = new Vector3(0, 1, 0)
    expect(shipFill(new Vector3(0, 10, 0), 10, 100, up)).toBeCloseTo(1, 12)
    expect(shipFill(new Vector3(100, 0, 0), 10, 100, up)).toBeCloseTo(1, 12)
    expect(shipFill(new Vector3(60, 8, 0), 10, 100, up)).toBeCloseTo(1, 12) // 0.6² + 0.8²
    // KNOWN POSITIVE: one cap for both, a tangential speed at capT reads 10× full
    expect(shipFill(new Vector3(100, 0, 0), 10, 100, null)).toBeCloseTo(10, 12)
  })
  it('V folded: inward against the fast cap, outward and across against her own', () => {
    const up = new Vector3(0, 1, 0)
    expect(shipFill(new Vector3(0, -300, 0), 10, 10, up, 300)).toBeCloseTo(1, 12)
    expect(shipFill(new Vector3(0, 10, 0), 10, 10, up, 300)).toBeCloseTo(1, 12)
    expect(shipFill(new Vector3(10, 0, 0), 10, 10, up, 300)).toBeCloseTo(1, 12)
    expect(shipFill(new Vector3(0, -300, 0), 10, 10, up)).toBeCloseTo(30, 12) // KNOWN POSITIVE: no down cap
  })
  it('no cap reads empty, not infinite', () => {
    expect(shipFill(new Vector3(1, 0, 0), 0, 0, null)).toBe(0)
  })
  it('on foot: walk speed × the boost held', () => {
    expect(walkFill(5, 5, 1)).toBe(1)
    expect(walkFill(12.5, 5, 2.5)).toBe(1)
    expect(walkFill(5, 5, 2.5)).toBeCloseTo(0.4, 12) // KNOWN POSITIVE: walk speed with Shift held is not full
    expect(walkFill(1, 0, 1)).toBe(0)
  })
})
