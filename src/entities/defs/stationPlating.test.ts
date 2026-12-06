/**
 * Q150 hull plating. Known positives first: each check is shown failing on a case made to fail before it runs on the
 * built parts.
 */
import { describe, expect, it } from 'vitest'
import type { EntityDef, Part } from '../types'
import { PALETTE } from '@/render/palette'
import { exteriorDefs, exteriorPlacements } from './stationExterior'
import { coreEquipment, towerDrums } from './stationEquipment'
import { PLATE_TONES, PLATING, corePlating } from './stationPlating'

const keyOf = (p: Part): string => `${JSON.stringify(p.prim)}|${p.shader ?? ''}|${p.opacity ?? ''}`
const newKeys = (defs: EntityDef[], others: EntityDef[]): string[] => {
  const have = new Set(others.flatMap((d) => d.parts.map(keyOf)))
  return [...new Set(defs.flatMap((d) => d.parts.map(keyOf)))].filter((k) => !have.has(k))
}

describe('Q150 hull plating', () => {
  const plating = corePlating()
  const others = exteriorDefs().filter((d) => d.def !== 'ext.core.plating')

  it('is in the exterior, placed once, and every tone is a palette slot', () => {
    expect(exteriorDefs().map((d) => d.def)).toContain('ext.core.plating')
    expect(exteriorPlacements().filter((p) => p.def === 'ext.core.plating')).toHaveLength(1)
    for (const t of PLATE_TONES) expect((PALETTE as Record<string, number>)[t.slot], t.slot).toBeTypeOf('number')
    expect(PLATE_TONES.reduce((a, t) => a + t.share, 0)).toBeCloseTo(1, 9)
  })

  it('+0 draw calls (KNOWN POSITIVE: a 20-sided cylinder is a new batch key)', () => {
    expect(newKeys([{ ...plating, parts: [{ ...plating.parts[0]!, prim: { kind: 'cylinder', segments: 20 } }] }], others)).toHaveLength(1)
    expect(newKeys([plating], others)).toEqual([])
  })

  it('seams: neighbouring plates on a facet leave a gap of PLATING.gap (KNOWN POSITIVE: plates sized to the full pitch leave 0)', () => {
    const facetPlates = (d: EntityDef, drum: string, k: number) => d.parts.filter((p) => p.name.startsWith(`plate${drum}${k}-`))
    const rowGap = (ps: Part[]) => {
      const ys = [...new Set(ps.map((p) => p.at[1]))].sort((a, b) => a - b)
      const h = ps[0]!.size[1]
      return ys[1]! - ys[0]! - h
    }
    const full: EntityDef = { ...plating, parts: plating.parts.map((p) => ({ ...p, size: [p.size[0], p.size[1] + PLATING.gap, p.size[2]] })) }
    expect(rowGap(facetPlates(full, 'A', 0))).toBeCloseTo(0, 6)
    for (const d of towerDrums()) expect(rowGap(facetPlates(plating, d.name, 3)), d.name).toBeCloseTo(PLATING.gap, 6)
  })

  it('covers all three drums on every facet, four tones each present, white the most, foil the least', () => {
    for (const d of towerDrums()) for (let k = 0; k < 16; k++) expect(plating.parts.some((p) => p.name.startsWith(`plate${d.name}${k}-`)), `${d.name}${k}`).toBe(true)
    const count = (slot: string) => plating.parts.filter((p) => p.slot === slot).length
    const n = PLATE_TONES.map((t) => count(t.slot))
    console.log(`Q150: ${plating.parts.length} plates; ${PLATE_TONES.map((t, i) => `${t.slot} ${n[i]}`).join(', ')}`)
    expect(n.every((x) => x > 0)).toBe(true)
    expect(n[0]).toBe(Math.max(...n))
    expect(n[3]).toBe(Math.min(...n))
    expect(plating.parts.length).toBeLessThan(1500)
  })

  it('plates sit on the face, under the modules (a module stands proud of its plate)', () => {
    const maxOut = Math.max(...plating.parts.map((p) => p.size[2]))
    expect(maxOut).toBe(PLATING.t)
    expect(coreEquipment().parts.filter((p) => p.name.startsWith('m')).every((p) => p.size[2] > PLATING.t)).toBe(true)
  })

  it('the same layout every build (seeded)', () => {
    expect(corePlating()).toEqual(plating)
  })
})
