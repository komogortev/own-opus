/**
 * One window style (owner 2026-12-08: "these are inconsistencies in the world building, different tech for similar
 * intent ... the windows need to carry one style, use stations for now"; his pick: "Central body's glazed band"). The
 * ring modules' band takes the core's glazing: a tinted glass pane (in the glazing set), dark reveals above and below,
 * mullions, a cyan dash line under it; no lit dashes in the band. Known positive: main's band was 8 lit dashes a face.
 */
import { describe, expect, it } from 'vitest'
import { RING, RING_WINDOW } from '@/universe/stationShape'
import { EXTERIOR, exteriorDefs, exteriorPlacements } from './stationExterior'
import type { Part } from '@/entities/types'

const def = (id: string) => exteriorDefs().find((d) => d.def === id)!
const base = RING.y - EXTERIOR.ring.module[1] / 2
/** Station y span [foot, top] of a part on the ring module (its `at` is its base). */
const span = (p: Part) => [base + p.at[1], base + p.at[1] + p.size[1]]
const inBand = (p: Part) => {
  const [y0, y1] = span(p)
  return y1 > RING_WINDOW[0] + 1e-6 && y0 < RING_WINDOW[1] - 1e-6
}

describe('ring modules: the central body’s glazed band', () => {
  it('nothing lit inside the band on either face', () => {
    const lit = def('ext.ring.segment').parts.filter((p) => p.shader === 'unlit' && inBand(p))
    expect(lit).toEqual([])
  })

  it('a glass pane per face, the core panes’ slot, shader and opacity, in the glazing set placed on every segment', () => {
    const core = def('ext.core.glazing').parts[0]!
    const panes = def('ext.ring.glazing').parts
    expect(panes.map((p) => p.name).sort()).toEqual(['paneIn', 'paneOut'])
    for (const p of panes) {
      expect([p.slot, p.shader, p.opacity]).toEqual([core.slot, core.shader, core.opacity])
      expect(span(p)[0]).toBeCloseTo(RING_WINDOW[0], 6)
      expect(span(p)[1]).toBeCloseTo(RING_WINDOW[1], 6)
    }
    const pl = exteriorPlacements()
    const segs = pl.filter((p) => p.def === 'ext.ring.segment')
    const glaze = pl.filter((p) => p.def === 'ext.ring.glazing')
    expect(glaze.length).toBe(segs.length)
    for (const g of glaze) expect(g.set).toBe('exterior:glazing')
    expect(glaze.map((g) => [g.at, g.yaw])).toEqual(segs.map((s) => [s.at, s.yaw]))
  })

  it('reveals above and below, mullions across, a cyan dash line under: the core strip’s parts', () => {
    const parts = def('ext.ring.segment').parts
    for (const side of ['Out', 'In']) {
      const lo = parts.find((p) => p.name === `revealLo${side}`)!
      const hi = parts.find((p) => p.name === `revealHi${side}`)!
      expect(lo.slot).toBe('tmpl.recess')
      expect(span(lo)[1]).toBeCloseTo(RING_WINDOW[0], 6)
      expect(span(hi)[0]).toBeCloseTo(RING_WINDOW[1], 6)
      expect(parts.filter((p) => p.name.startsWith(`mullion${side}`) && p.slot === 'tmpl.recess').length).toBeGreaterThan(4)
      const dashes = parts.filter((p) => p.name.startsWith(`stripDash${side}`))
      expect(dashes.length).toBeGreaterThan(0)
      for (const d of dashes) {
        expect([d.slot, d.shader]).toEqual(['tmpl.glow.cyan', 'unlit'])
        expect(span(d)[1]).toBeLessThan(RING_WINDOW[0])
      }
    }
  })
})
