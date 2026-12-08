// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FrameWindow, mountFpsReadout, readoutText } from './fpsReadout'

describe('FrameWindow', () => {
  it('median fps and p95 frame time', () => {
    const w = new FrameWindow()
    let t = 0
    for (let i = 0; i < 95; i++) w.push(16, (t += 16)) // 95 frames at 16 ms
    for (let i = 0; i < 5; i++) w.push(50, (t += 50)) // 5 hitches at 50 ms
    const s = w.summary()!
    expect(s.frames).toBe(100)
    expect(s.medianFps).toBeCloseTo(62.5, 6)
    expect(s.p95Ms).toBe(16) // the 95th of 100 sorted is still a 16 ms frame
    w.push(50, (t += 50))
    expect(w.summary()!.p95Ms).toBe(50) // a sixth hitch crosses into the top 5 %
  })
  it('keeps only the last window', () => {
    const w = new FrameWindow(1000)
    w.push(100, 100)
    w.push(100, 1050)
    w.push(100, 1200)
    expect(w.count).toBe(2) // the frame at 100 ms is more than 1 s old at 1200
  })
  it('ignores stalls and junk', () => {
    const w = new FrameWindow()
    w.push(5000, 5000)
    w.push(0, 5001)
    w.push(Number.NaN, 5002)
    expect(w.summary()).toBeNull()
  })
})

describe('readoutText', () => {
  it('names fps, p95, dpr, the render pixel ratio, the preset and the canvas size', () => {
    const text = readoutText({ medianFps: 59.6, p95Ms: 21.04, frames: 300 }, 3, { width: 375, height: 812, clientWidth: 375 }, 'low')
    expect(text).toBe('60 fps · p95 21.0 ms · dpr 3 · px 1 · low · 375×812') // one line: it sits above the ☰ Menu row
  })
  it('reads before any frame or canvas', () => {
    expect(readoutText(null, 1, null, 'high')).toBe('— fps · dpr 1 · px — · high · no canvas')
  })
  it('keeps two decimals only where they say something (an Android dpr)', () => {
    expect(readoutText(null, 2.625, { width: 750, height: 1624, clientWidth: 375 }, 'high')).toContain('dpr 2.63 · px 2 ·')
  })
})

describe('mountFpsReadout', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('mounts on a touch device and tears down', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' }))
    const off = mountFpsReadout()
    expect(document.querySelector('[data-testid="fps-readout"]')).not.toBeNull()
    off()
    expect(document.querySelector('[data-testid="fps-readout"]')).toBeNull()
  })
  it('stays off on a desktop without ?fps', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(hover: hover)' }))
    mountFpsReadout()
    expect(document.querySelector('[data-testid="fps-readout"]')).toBeNull()
  })
})
