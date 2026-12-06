import { describe, expect, it } from 'vitest'
import { DECK_DRUMS, hullApothem } from '@/universe/stationShape'
import { DECK_SECTION_MID_M, clampToHull, interiorToExterior } from './orbitFocus'

describe('orbit focus: one station, one frame', () => {
  it('his interior metres are the exterior metres; the default centre is inside the deck section', () => {
    expect(interiorToExterior([12, 6, -40])).toEqual([12, 6, -40])
    expect(DECK_SECTION_MID_M).toBeGreaterThan(DECK_DRUMS[0].y0)
    expect(DECK_SECTION_MID_M).toBeLessThan(DECK_DRUMS[DECK_DRUMS.length - 1].y1)
  })

  it('a deck corner (deck 1 at 50, 50 since Q126) stands inside the hull of its drum', () => {
    const [x, , z] = interiorToExterior([50, 6, 50])
    expect(Math.hypot(x, z)).toBeLessThan(hullApothem(1))
  })
})

describe('hull stop: the camera never passes the wall', () => {
  it('KNOWN POSITIVE: a zoom past the wall is held at the wall plus the gap', () => {
    expect(clampToHull(1, 40, 3, 2)).toBe(43)
  })
  it('a camera outside the wall keeps its distance', () => {
    expect(clampToHull(120, 40, 3, 2)).toBe(120)
  })
  it('no hull on the line of sight: only the floor holds', () => {
    expect(clampToHull(0.5, null, 3, 2)).toBe(2)
  })
})
