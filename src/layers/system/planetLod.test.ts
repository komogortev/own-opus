import { describe, expect, it } from 'vitest'
import { LOD_HYSTERESIS, LOD_THRESHOLDS, pickLevel, screenFraction } from './planetLod'

describe('planet detail selection', () => {
  it('screenFraction: radius over half the view height; Infinity inside the sphere', () => {
    // fov 90° → tan(45°) = 1, so fraction = r / d.
    expect(screenFraction(10, 100, 90)).toBeCloseTo(0.1, 12)
    expect(screenFraction(10, 10, 90)).toBe(Infinity)
    expect(screenFraction(10, 5, 90)).toBe(Infinity)
  })

  it('moves up at each threshold, and jumps several levels at once', () => {
    expect(pickLevel(LOD_THRESHOLDS.mid - 1e-9, 'low')).toBe('low')
    expect(pickLevel(LOD_THRESHOLDS.mid, 'low')).toBe('mid')
    expect(pickLevel(LOD_THRESHOLDS.high, 'mid')).toBe('high')
    expect(pickLevel(1, 'low')).toBe('high')
    expect(pickLevel(0, 'high')).toBe('low')
  })

  it('hysteresis: a fraction between threshold × H and threshold keeps the current level', () => {
    const f = LOD_THRESHOLDS.mid * (LOD_HYSTERESIS + 1) / 2 // inside the band
    expect(pickLevel(f, 'mid')).toBe('mid')
    // Negative control: the same fraction does not lift low to mid, so the band is real.
    expect(pickLevel(f, 'low')).toBe('low')
    expect(pickLevel(LOD_THRESHOLDS.mid * LOD_HYSTERESIS - 1e-9, 'mid')).toBe('low')
    const g = LOD_THRESHOLDS.high * (LOD_HYSTERESIS + 1) / 2
    expect(pickLevel(g, 'high')).toBe('high')
    expect(pickLevel(g, 'mid')).toBe('mid')
  })
})
