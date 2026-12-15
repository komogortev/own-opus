/**
 * `boomOverGround` stops at the first crossing (review of the camera clamp, 2026-12-15: a bisection alone could leave
 * the camera beyond a rise, with ground between it and his head).
 */
import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { boomOverGround } from './groundClamp'

/** Flat ground at y = 0 with a 3 m rise from x 2 to 4; the anchor 4 m up at x 0, the camera buried at x 10 (y −1). */
const height = (p: Vector3) => p.y - (p.x >= 2 && p.x <= 4 ? 3 : 0)
const anchor = new Vector3(0, 4, 0)
const cam = () => new Vector3(10, -1, 0)

/** The first build: bisection only (the known positive). */
function bisectOnly(a: Vector3, c: Vector3, h: (p: Vector3) => number, margin: number): Vector3 {
  const d = c.clone().sub(a)
  let lo = 0
  let hi = 1
  for (let k = 0; k < 20; k++) {
    const m = (lo + hi) / 2
    if (h(a.clone().addScaledVector(d, m)) >= margin) lo = m
    else hi = m
  }
  return a.clone().addScaledVector(d, lo)
}

describe('boomOverGround', () => {
  it('KNOWN POSITIVE: bisection alone stops beyond the rise', () => {
    const p = bisectOnly(anchor, cam(), height, 0.6)
    console.info(`[boom KP] bisection only: camera at x ${p.x.toFixed(2)} (the rise at 2–4)`)
    expect(p.x).toBeGreaterThan(4)
  })

  it('stops short of the rise, clear of the ground', () => {
    const p = cam()
    const kept = boomOverGround(anchor, p, height, 0.6)
    console.info(`[boom] camera at x ${p.x.toFixed(2)}, ${height(p).toFixed(3)} m clear; boom kept ${(100 * kept).toFixed(1)} %`)
    expect(p.x).toBeLessThan(2)
    expect(height(p)).toBeGreaterThanOrEqual(0.6 - 1e-6)
  })

  it('leaves a clear camera alone, and an anchor under the margin keeps no boom', () => {
    const clear = new Vector3(-5, 4, 0)
    expect(boomOverGround(anchor, clear, height, 0.6)).toBe(1)
    expect(clear.toArray()).toEqual([-5, 4, 0])
    const low = new Vector3(0, 0.2, 0)
    const p = cam()
    expect(boomOverGround(low, p, height, 0.6)).toBe(0)
    expect(p.toArray()).toEqual([0, 0.2, 0])
  })
})
