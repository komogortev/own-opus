import { describe, expect, it } from 'vitest'
import { isTouchDevice, watchRequested } from './touch'

describe('watch entry: touch detection (re-exported from universe/device)', () => {
  it('KNOWN POSITIVE: a finger as the primary pointer is a touch device; a mouse is not', () => {
    expect(isTouchDevice({ coarse: true, hover: false, maxTouchPoints: 5 })).toBe(true)
    expect(isTouchDevice({ coarse: false, hover: true, maxTouchPoints: 0 })).toBe(false)
  })
  it('a touch laptop with a mouse stays a desktop; touch points without hover count', () => {
    expect(isTouchDevice({ coarse: false, hover: true, maxTouchPoints: 10 })).toBe(false)
    expect(isTouchDevice({ coarse: false, hover: false, maxTouchPoints: 5 })).toBe(true)
  })
  it('?watch asks for watch mode on desktop', () => {
    expect(watchRequested('?watch')).toBe(true)
    expect(watchRequested('?a=1&watch=1')).toBe(true)
    expect(watchRequested('')).toBe(false)
  })
})
