import { afterEach, describe, expect, it, vi } from 'vitest'
import { fpsReadoutWanted, isTouchDevice, pixelRatioFor, probeDevice, resolveQuality } from './device'

const phone = { coarse: true, hover: false, maxTouchPoints: 5 }
const desktop = { coarse: false, hover: true, maxTouchPoints: 0 }
const touchLaptop = { coarse: false, hover: true, maxTouchPoints: 10 }
const oldTouch = { coarse: false, hover: false, maxTouchPoints: 5 } // no pointer media query, touch points only

describe('isTouchDevice', () => {
  it('a coarse primary pointer is touch', () => expect(isTouchDevice(phone)).toBe(true))
  it('a desktop is not', () => expect(isTouchDevice(desktop)).toBe(false))
  it('a touch laptop with a mouse stays a desktop', () => expect(isTouchDevice(touchLaptop)).toBe(false))
  it('touch points without any hover pointer count', () => expect(isTouchDevice(oldTouch)).toBe(true))
})

describe('probeDevice', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('reads the media queries and touch points', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' }))
    vi.stubGlobal('navigator', { maxTouchPoints: 5 })
    expect(probeDevice()).toEqual({ coarse: true, hover: false, maxTouchPoints: 5 })
    expect(isTouchDevice()).toBe(true)
  })
  it('without matchMedia, touch points alone decide', () => {
    vi.stubGlobal('matchMedia', undefined)
    vi.stubGlobal('navigator', { maxTouchPoints: 2 })
    expect(isTouchDevice()).toBe(true)
  })
})

describe('quality preset', () => {
  it('touch defaults to low, desktop to high', () => {
    expect(resolveQuality('', true)).toBe('low')
    expect(resolveQuality('', false)).toBe('high')
  })
  it('?quality= overrides both ways; junk is ignored', () => {
    expect(resolveQuality('?quality=high', true)).toBe('high')
    expect(resolveQuality('?quality=low', false)).toBe('low')
    expect(resolveQuality('?quality=ultra', true)).toBe('low')
  })
  it('low renders at pixel ratio 1, high at min(dpr, 2)', () => {
    expect(pixelRatioFor('low', 3)).toBe(1)
    expect(pixelRatioFor('high', 3)).toBe(2)
    expect(pixelRatioFor('high', 1.5)).toBe(1.5)
    expect(pixelRatioFor('high', 0)).toBe(1)
  })
})

describe('fps readout switch', () => {
  it('shows on touch, hides on desktop, ?fps forces it, ?fps=0 hides it', () => {
    expect(fpsReadoutWanted('', true)).toBe(true)
    expect(fpsReadoutWanted('', false)).toBe(false)
    expect(fpsReadoutWanted('?fps', false)).toBe(true)
    expect(fpsReadoutWanted('?fps=0', true)).toBe(false)
  })
})
