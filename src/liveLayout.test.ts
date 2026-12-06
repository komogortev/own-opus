import { describe, expect, it } from 'vitest'
import { liveParams, parseSnapshot, type LiveSnapshot } from './liveLayout'

describe('live layout: the dev entry', () => {
  it('?live=layout turns it on, the crowd runs unless crowd=0', () => {
    expect(liveParams('')).toEqual({ on: false, crowd: true })
    expect(liveParams('?live=layout')).toEqual({ on: true, crowd: true })
    expect(liveParams('?live=layout&crowd=0')).toEqual({ on: true, crowd: false })
    expect(liveParams('?live=other')).toEqual({ on: false, crowd: true })
  })

  it('a saved snapshot survives the round trip through sessionStorage text', () => {
    const s: LiveSnapshot = { v: 1, feet: [1, 6, -3], heading: [0, 0, 1], t: 812.5, narrative: { version: 3, flags: { a: true } }, savedAt: 1 }
    expect(parseSnapshot(JSON.stringify(s))).toEqual(s)
  })

  it('a broken or foreign value restores nothing', () => {
    expect(parseSnapshot(null)).toBeNull()
    expect(parseSnapshot('{oops')).toBeNull()
    expect(parseSnapshot(JSON.stringify({ v: 2, feet: [0, 0, 0] }))).toBeNull()
    expect(parseSnapshot(JSON.stringify({ v: 1, feet: [0, 'x', 0], heading: [1, 0, 0], t: 0 }))).toBeNull()
  })
})
