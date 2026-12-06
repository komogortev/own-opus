/** The decks' round hull (owner 2026-12-05): the skirts never floor over a slab hole, and the window ring is in a volume. */
import { describe, expect, it } from 'vitest'
import { WINDOW, facetLength, hullApothem } from '@/universe/stationShape'
import { SECTOR, SECTOR_BOXES, boxPlanDistance, deckFloorY, slabHoles, type Rect, type SectorBox } from './sectorLayout'
import { SECTOR_VOLUMES } from './venues'
import { NavGrid } from './npc/navGrid'
import { SCREEN_FRAME, roundHullWalls, roundSkirts, screensOn } from './roundHull'

/** Points of `hole` (0.25 m grid, 5 cm inside its edges) that a turned floor box at height `top` covers. */
function covered(hole: Rect, skirts: readonly SectorBox[], top: number): number {
  let n = 0
  for (let x = hole.x0 + 0.05; x <= hole.x1 - 0.05; x += 0.25) {
    for (let z = hole.z0 + 0.05; z <= hole.z1 - 0.05; z += 0.25) {
      if (skirts.some((b) => b.rotY !== undefined && Math.abs(b.center[1] + b.half[1] - top) < 0.05 && boxPlanDistance(b, x, z) === 0)) n++
    }
  }
  return n
}

describe('round decks: skirts', () => {
  it('KNOWN POSITIVE: without its holes, deck 1\'s skirts floor over the lift shaft (Q126: it lies past the ±50 square); with them, not', () => {
    const bare: SectorBox[] = []
    roundSkirts(hullApothem(1), SECTOR.baseHalf, 6, 0.4, 'floor', true, bare)
    expect(covered(SECTOR.lift, bare, 6)).toBeGreaterThan(0)
    const cut: SectorBox[] = []
    roundSkirts(hullApothem(1), SECTOR.baseHalf, 6, 0.4, 'floor', true, cut, slabHoles(1))
    expect(covered(SECTOR.lift, cut, 6)).toBe(0)
  })

  it('a hole on a turned facet\'s skirt throws rather than being floored over', () => {
    expect(() => roundSkirts(hullApothem(1), SECTOR.baseHalf, 6, 0.4, 'floor', true, [], [{ x0: 44, x1: 46, z0: 44, z1: 46 }])).toThrow(/turned facet/)
  })

  it('no skirt covers a slab hole (the lift shaft, the stair openings, the atrium) on decks 1–3', () => {
    for (const d of [1, 2, 3]) {
      for (const h of slabHoles(d)) expect(covered(h, SECTOR_BOXES, deckFloorY(d)), `deck ${d} ${JSON.stringify(h)}`).toBe(0)
    }
  })

  it('the window ring belongs to the deck\'s open floor (NPC routes plan from it)', () => {
    const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
    // a point past the square's edge, on the walkable skirt, on each hulled deck
    expect(nav.volumeAt(1, SECTOR.baseHalf + 10, 0)).toBe('common-floor') // east: since Q126 the observation lounge stands at the north
    expect(nav.volumeAt(2, 0, SECTOR.half + 10)).toBe('street-d2')
    expect(nav.volumeAt(3, SECTOR.half + 10, 0)).toBe('obs-deck')
  })
})

describe('round decks: window screens (Q140)', () => {
  it('the strip is mirrored three ways: WINDOW, SECTOR.window and the frame pitch', () => {
    expect([SECTOR.window.sill, SECTOR.window.head]).toEqual([WINDOW.sill, WINDOW.head])
    expect(SECTOR.window.mullionEvery).toBe(SCREEN_FRAME.every)
  })

  it('KNOWN POSITIVE: the old 5 m pitch would cut a facet into 6 panes, not 2 screens', () => {
    expect(Math.max(1, Math.round(facetLength(hullApothem(1)) / 5))).toBe(6)
  })

  it('2 screens a facet on decks 1–3 (deck 1 had 3 on its 108 m drum until Q126), each 13–15 m wide', () => {
    for (const [d, n] of [[1, 2], [2, 2], [3, 2]] as const) {
      const len = facetLength(hullApothem(d))
      expect(screensOn(len), `deck ${d}`).toBe(n)
      expect(len / n).toBeGreaterThan(13)
      expect(len / n).toBeLessThan(15)
    }
  })

  it('near floor to near ceiling: the glass spans ≥ 70 % of the clear height, the header hides the slab', () => {
    const clear = SECTOR.pitch - SECTOR.slab
    expect((WINDOW.head - WINDOW.sill) / clear).toBeGreaterThanOrEqual(0.7)
    expect(WINDOW.head).toBeLessThan(clear)
    const out: SectorBox[] = []
    roundHullWalls(2, clear, out)
    const glass = out.filter((b) => b.kind === 'glass')
    const mullions = out.filter((b) => b.kind === 'frame' && Math.abs(b.half[1] * 2 - (WINDOW.head - WINDOW.sill)) < 1e-6)
    expect(glass).toHaveLength(16)
    expect(mullions).toHaveLength(32)
    expect(mullions.every((b) => Math.abs(b.half[0] * 2 - SCREEN_FRAME.mullion) < 1e-6)).toBe(true)
  })
})
