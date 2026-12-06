import { describe, expect, it } from 'vitest'
import { FRAME_WINDOW, FrameStats } from './frameStats'

describe('FrameStats (M4.1)', () => {
  it('is all zeros before the first frame and after reset', () => {
    const s = new FrameStats()
    const zero = { frames: 0, fps: 0, avgFrameMs: 0, p95FrameMs: 0, avgWorkMs: 0, maxWorkMs: 0, avgStepMs: 0, avgRenderMs: 0 }
    expect(s.stats()).toEqual(zero)
    s.record(16, 5, 3, 2)
    s.reset()
    expect(s.stats()).toEqual(zero)
  })

  it('averages, takes the max work and the p95 frame by hand-computed values', () => {
    const s = new FrameStats()
    // 20 frames: frame ms 1..20, work 2·i, step i, render 0.5·i (all exact in float32).
    for (let i = 1; i <= 20; i++) s.record(i, 2 * i, i, 0.5 * i)
    const r = s.stats()
    expect(r.frames).toBe(20)
    expect(r.avgFrameMs).toBe(10.5)
    expect(r.fps).toBeCloseTo(1000 / 10.5, 10)
    expect(r.p95FrameMs).toBe(20) // sorted[min(19, floor(19))] = 20
    expect(r.avgWorkMs).toBe(21)
    expect(r.maxWorkMs).toBe(40)
    expect(r.avgStepMs).toBe(10.5)
    expect(r.avgRenderMs).toBe(5.25)
  })

  it('reads only the last window once it wraps, and counts every frame', () => {
    const s = new FrameStats()
    for (let i = 0; i < FRAME_WINDOW; i++) s.record(100, 1, 1, 1)
    for (let i = 0; i < FRAME_WINDOW; i++) s.record(10, 1, 1, 1)
    const r = s.stats()
    expect(r.frames).toBe(2 * FRAME_WINDOW)
    expect(r.avgFrameMs).toBe(10)
    expect(r.p95FrameMs).toBe(10)
  })
})
