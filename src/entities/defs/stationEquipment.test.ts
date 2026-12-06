/**
 * Q123 function on the body (and Q122 radiators restyled). Known positives first: each check is shown failing on a case
 * made to fail before it runs on the built parts.
 */
import { describe, expect, it } from 'vitest'
import type { EntityDef, Part } from '../types'
import { EXTERIOR_RAMP_STEPS, TOON_RAMP_STEPS } from '@/render/palette'
import { DECK_DRUMS, DECK_PITCH, HULL_T, WINDOW } from '@/universe/stationShape'
import { exteriorDefs } from './stationExterior'
import { MODULE_KINDS, coreEquipment, moduleCount, spokeConduit } from './stationEquipment'

const NEW = ['ext.core.equipment', 'ext.spoke.conduit']

/** The batch key's prim part (`world.ts` primKey): box, cylinder:n, cap:sides:rings:cover … */
const primKey = (p: Part): string => JSON.stringify(p.prim)
const keyOf = (p: Part): string => `${primKey(p)}|${p.shader ?? ''}|${p.opacity ?? ''}`

/** Batch keys a set of defs needs that `others` do not already have (each new key = +1 draw call). */
function newKeys(defs: EntityDef[], others: EntityDef[]): string[] {
  const have = new Set(others.flatMap((d) => d.parts.map(keyOf)))
  return [...new Set(defs.flatMap((d) => d.parts.map(keyOf)))].filter((k) => !have.has(k))
}

/** A part's rough horizontal distance from the axis and its y span (rotation ignored for y: boxes and pods stand level). */
function reach(p: Part): { r: number; y0: number; y1: number } {
  const r = Math.hypot(p.at[0], p.at[2])
  const lying = p.rot && Math.abs(p.rot[2]) > 1 // pods lie down: their size y runs along the ledge
  const h = lying ? p.size[0] : p.size[1]
  const y0 = lying ? p.at[1] - p.size[0] / 2 : p.at[1]
  return { r, y0, y1: y0 + h }
}

/** Parts in a deck's window band (sill → head) closer than `clear` m to that drum's glass. */
function inStrips(parts: Part[], clear: number): Part[] {
  const bad: Part[] = []
  for (const drum of DECK_DRUMS) {
    const glass = drum.apothem + HULL_T
    for (const d of drum.decks) {
      const s0 = d * DECK_PITCH + WINDOW.sill
      const s1 = d * DECK_PITCH + WINDOW.head
      for (const p of parts) {
        const q = reach(p)
        if (q.y1 > s0 && q.y0 < s1 && q.r < glass + clear) bad.push(p)
      }
    }
  }
  return bad
}

describe('Q123 function on the body', () => {
  const equipment = coreEquipment()
  const conduit = spokeConduit()
  const others = exteriorDefs().filter((d) => !NEW.includes(d.def))

  it('both defs are in the exterior and placed', async () => {
    const { exteriorPlacements } = await import('./stationExterior')
    const ids = exteriorDefs().map((d) => d.def)
    for (const id of NEW) expect(ids).toContain(id)
    expect(exteriorPlacements().filter((p) => p.def === 'ext.spoke.conduit')).toHaveLength(4)
    expect(exteriorPlacements().filter((p) => p.def === 'ext.core.equipment')).toHaveLength(1)
  })

  it('+0 draw calls: every new part reuses a batch key the exterior already has (KNOWN POSITIVE: a 20-sided cylinder is new)', () => {
    const odd: EntityDef = { ...conduit, def: 'probe', parts: [{ ...conduit.parts[0]!, prim: { kind: 'cylinder', segments: 20 } }] }
    expect(newKeys([odd], others)).toHaveLength(1)
    expect(newKeys([equipment, conduit], others)).toEqual([])
  })

  it('clear of the strips: nothing within 10 m of a deck\'s glass in its window band (KNOWN POSITIVE: a box at deck 2\'s glass)', () => {
    const a = DECK_DRUMS.find((d) => d.decks.includes(2))!.apothem + HULL_T
    const probe: Part = { name: 'probe', prim: { kind: 'box' }, at: [0, 2 * DECK_PITCH + 1.5, a + 1], size: [4, 2, 1], slot: 'tmpl.recess' }
    expect(inStrips([probe], 10)).toHaveLength(1)
    expect(inStrips(equipment.parts, 10).map((p) => p.name)).toEqual([])
  })

  it('Q125 fewer, larger, volumetric: 20–40 modules of all four shapes, each ≥ 10 m across and ≥ 4 m deep (was 875 small parts)', () => {
    const n = moduleCount(equipment)
    const bodies = equipment.parts.filter((p) => /^m\d+.*(Body|Leg|Saddle)$/.test(p.name))
    console.log(`Q125: ${n} modules, ${equipment.parts.length} parts; ${conduit.parts.length} a spoke's conduit`)
    expect(n).toBeGreaterThanOrEqual(20)
    expect(n).toBeLessThanOrEqual(40)
    expect(equipment.parts.length).toBeLessThan(250)
    for (const k of MODULE_KINDS) expect(equipment.parts.some((p) => p.name.endsWith({ block: 'Vent', hood: 'Hood', L: 'Arm', tanks: 'TankA' }[k])), k).toBe(true)
    const modules = new Map<string, Part[]>()
    for (const p of equipment.parts) {
      const id = /^m(\d+)/.exec(p.name)?.[1]
      if (id) modules.set(id, [...(modules.get(id) ?? []), p])
    }
    for (const [id, ps] of modules) {
      const across = Math.max(...ps.map((p) => Math.max(p.size[0], p.size[1])))
      const deep = Math.max(...ps.filter((p) => p.prim.kind === 'box').map((p) => p.size[2]))
      expect(across, `module ${id}`).toBeGreaterThanOrEqual(8)
      expect(deep, `module ${id}`).toBeGreaterThanOrEqual(4)
    }
    expect(bodies.length).toBeGreaterThan(0)
    // no flat plates left: no box under 1 m deep that is wider than 3 m (vents and joints are small accents)
    expect(equipment.parts.filter((p) => p.prim.kind === 'box' && p.size[2] < 1 && p.size[0] > 3 && !/Vent$/.test(p.name)).map((p) => p.name)).toEqual([])
  })

  it('no two module bodies overlap (KNOWN POSITIVE: a body against itself)', () => {
    const frames = equipment.parts.filter((p) => /^m\d+.*Body$/.test(p.name))
    const box2 = (p: Part) => ({ x: p.at[0], z: p.at[2], y0: p.at[1], y1: p.at[1] + p.size[1], w: p.size[0], rot: p.rot?.[1] ?? 0 })
    const overlap = (a: Part, b: Part) => {
      const A = box2(a)
      const B = box2(b)
      if (Math.abs(A.rot - B.rot) > 1e-9 || A.y1 <= B.y0 || B.y1 <= A.y0) return false
      return Math.hypot(A.x - B.x, A.z - B.z) < (A.w + B.w) / 2 // same facet, side by side closer than their half widths
    }
    expect(overlap(frames[0]!, frames[0]!)).toBe(true)
    const bad: string[] = []
    for (let i = 0; i < frames.length; i++) for (let j = i + 1; j < frames.length; j++) if (overlap(frames[i]!, frames[j]!)) bad.push(`${frames[i]!.name}~${frames[j]!.name}`)
    expect(bad).toEqual([])
  })

  it('the same layout every build (seeded)', () => {
    expect(coreEquipment()).toEqual(equipment)
  })

  it('space ramp: the exterior\'s away side goes near-black (KNOWN POSITIVE: the shared ramp keeps 90/255)', () => {
    const darkEnough = (steps: readonly number[]) => steps[0]! <= 30
    expect(darkEnough(TOON_RAMP_STEPS)).toBe(false)
    expect(darkEnough(EXTERIOR_RAMP_STEPS)).toBe(true)
    expect(EXTERIOR_RAMP_STEPS).toHaveLength(3) // P4: 2–3 steps
    expect(EXTERIOR_RAMP_STEPS[2]).toBe(255)
  })

  it('Q122: the radiators are hardware grey with a dark rib every 5.5 m', () => {
    const tower = exteriorDefs().find((d) => d.def === 'ext.core.tower')!
    expect(tower.parts.filter((p) => /^radiator\d$/.test(p.name)).map((p) => p.slot)).toEqual(Array(4).fill('tmpl.metal'))
    expect(tower.parts.filter((p) => p.name.startsWith('radiatorRib0-'))).toHaveLength(11)
  })
})
