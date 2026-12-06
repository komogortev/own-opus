/**
 * Exterior r2, item 1: which decks see the planet, for today's cap-nadir and the tilts on the table. Known positives
 * first: a direction straight out through the strip's middle is seen, one straight up is not; the roof sees overhead.
 */
import { describe, expect, it } from 'vitest'
import { deckView, facetSees, ledgeHides, roofSees, ROOF_HALF_ANGLE, type V3 } from './deckView'
import { PSEUDO_REAL, TOY } from './profiles'
import { stationOrbit } from './station'

const alphaOf = (p: typeof TOY) => Math.asin(p.station.parent.radiusM / stationOrbit(p.station).semiMajorAxis)

describe('deck view of the planet (exterior r2)', () => {
  it('KNOWN POSITIVE: facet 0 sees straight out (+z) and not straight up; the roof sees up, not sideways', () => {
    const out: V3 = [0, 0, 1]
    expect(facetSees(2, 0, out, 1)).toBe(true)
    expect(facetSees(2, 8, out, 1)).toBe(false) // the facet on the far side
    expect(facetSees(2, 0, [0, 1, 0], 1)).toBe(false)
    expect(roofSees([0, 1, 0])).toBe(true)
    expect(roofSees(out)).toBe(false)
    expect((ROOF_HALF_ANGLE * 180) / Math.PI).toBeCloseTo(54.3, 0)
    // the ledge, planted as the station stood before Q126 (108 m drum under decks 2–3 at 72 m): from deck 2 a sight line
    // 20° down through facet 0 lands on it; from deck 1 (the wide drum) nothing is under it. Built (one drum): nothing hides it
    const down: V3 = [0, -Math.sin((20 * Math.PI) / 180), Math.cos((20 * Math.PI) / 180)]
    const twoDrums = [{ apothem: 108, y0: -6, y1: 12.4, decks: [1] }, { apothem: 72, y0: 12.4, y1: 24.4, decks: [2, 3] }]
    expect(ledgeHides(2, down, down[2], twoDrums)).toBe(true)
    expect(ledgeHides(1, down, down[2], twoDrums)).toBe(false)
    expect(ledgeHides(2, out, 1, twoDrums)).toBe(false)
    expect(ledgeHides(2, down, down[2])).toBe(false)
  })

  it('KNOWN POSITIVE: cap-nadir (toy) the planet is seen from the roof only (the owner report), 2 m from the glass', () => {
    // Q140's screens (head 4.9 m, was 3.4) let a decks 1-3 eye 1 m from the glass catch the rim at cap-nadir (16/16);
    // from 2 m none does, so the report's "roof only" (made with the 1.0-3.4 m strip) holds there
    for (const r of deckView(0, alphaOf(TOY), 2)) expect(r.facets, `deck ${r.deck}`).toBe(r.deck === 'roof' ? 16 : 0)
    for (const r of deckView(0, alphaOf(TOY), 1)) expect(r.facets, `deck ${r.deck} at 1 m`).toBe(16)
  })

  it('MEASURED: the table, toy and pseudo-real, standing 1 m and 3 m from the glass', async () => {
    const tilts = [0, 30, 45, 60, 67.5, 75, 90, 95, 100, 105, 110, 112.5, 135, 157.5, 180]
    const lines: string[] = []
    for (const p of [TOY, PSEUDO_REAL]) {
      const a = alphaOf(p)
      lines.push(`${p.grade}: planet half-angle ${((a * 180) / Math.PI).toFixed(1)}°`)
      for (const stand of [1, 3]) {
        for (const t of tilts) {
          const rows = deckView(t, a, stand)
          const cell = rows.map((r) => `${r.deck === 'roof' ? 'roof' : 'd' + r.deck} ${r.facets}/16 ${(r.bestDisc * 100).toFixed(0)}%`).join(' | ')
          lines.push(`  stand ${stand} m  tilt ${String(t).padStart(5)}°: ${cell}`)
        }
      }
    }
    console.log(lines.join('\n'))
    // the built tilt (Q124 amended, 100°): every deck sees at least 15 % of the disc at the glass (the roof does not);
    // KNOWN POSITIVE: 157.5° fails that bar on every deck (the planet behind the hull); 180° none. Q126's one drum took the
    // ledge away: 112.5° (deck 2 blind before, the Q124 re-entry) now clears the bar on every deck
    const BAR = 0.15
    for (const row of deckView(157.5, alphaOf(TOY), 1)) if (row.deck !== 'roof') expect(row.bestDisc, `deck ${row.deck} at 157.5°`).toBeLessThan(BAR)
    for (const row of deckView(112.5, alphaOf(TOY), 1)) if (row.deck !== 'roof') expect(row.bestDisc, `deck ${row.deck} at 112.5°`).toBeGreaterThanOrEqual(BAR)
    const { STATION_A } = await import('./station')
    for (const row of deckView(STATION_A.capTiltDeg!, alphaOf(TOY), 1)) if (row.deck !== 'roof') expect(row.bestDisc, `deck ${row.deck}`).toBeGreaterThanOrEqual(BAR)
    for (const row of deckView(180, alphaOf(TOY), 1)) expect(row.facets, `deck ${row.deck} at 180°`).toBe(0)
  })
})
