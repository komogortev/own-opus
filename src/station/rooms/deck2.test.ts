/**
 * The rest of deck 2 at the base grade (scene detail grade slice 4): the infirmary, the offices, office 3, the archive,
 * the library and the server room. Every item placed in its own room, the staff spots and the archive's tour point kept
 * clear, the archive's third shelf the third from the street door. Reachability of every room against its
 * worn-dressing baseline is the shipped-specs test in `rooms.test.ts`; that the staff spots still match
 * `episodes/personnel.ts` is checked from the episodes side (`episodes/deck2Spots.test.ts`, import direction M0).
 */
import { describe, expect, it } from 'vitest'
import { PAVILIONS, inRoom, toLocal } from '../pavilions'
import { SECTOR_ROUTE } from '../sectorLayout'
import { ROOM_DEFS, ROOM_SPECS } from './catalog'
import { ARCH_SPEC, DECK2_SPECS, DECK2_SPOTS } from './deck2'
import { wornObstacles } from './mount'
import { doorKeepOuts, obbPointDist, solveRoom, type SolvedRoom } from './solve'
import type { RoomSpec } from './types'

const byId = new Map(ROOM_DEFS.map((d) => [d.def, d]))
const pav = (id: string) => PAVILIONS.find((p) => p.id === id)!
const solve = (id: string, spec: RoomSpec = ROOM_SPECS[id]) => solveRoom(pav(id), spec, byId, PAVILIONS, wornObstacles(pav(id)))
const ROOMS = ['inf', 'off', 'off3', 'arch', 'lib', 'srv', 'cafe']
const solved: Record<string, SolvedRoom> = Object.fromEntries(ROOMS.map((id) => [id, solve(id)]))

/** Items standing within `r` m of a world spot (their footprint, not their centre). */
const near = (room: SolvedRoom, id: string, x: number, z: number, r: number) => {
  const [u, v] = toLocal(pav(id), x, z)
  return room.items.filter((i) => i.obb && obbPointDist(i.obb, u, v) < r).map((i) => i.key)
}

describe('deck 2 at the base grade (slice 4)', () => {
  it('the seven rooms have their specs (the canteen came up from deck 1, O82); every item is placed, in its own room', () => {
    expect(Object.keys(DECK2_SPECS).sort()).toEqual([...ROOMS].sort())
    for (const id of ROOMS) {
      const r = solved[id]
      expect(ROOM_SPECS[id], id).toBe(DECK2_SPECS[id])
      expect(r.rejected, id).toEqual([])
      expect(r.items.length, id).toBe(ROOM_SPECS[id].items.length)
      expect(r.placements.filter((pl) => !inRoom(pav(id), pl.at[0], pl.at[2])).map((pl) => pl.id), id).toEqual([])
    }
    console.info('[deck2] items', ROOMS.map((id) => `${id} ${solved[id].items.length}`).join(' · '))
  })
  it('the staff spots and the tour point are inside their rooms with nothing standing within 0.5 m', () => {
    for (const [key, s] of Object.entries(DECK2_SPOTS)) {
      expect(inRoom(pav(s.room), s.x, s.z), key).toBe(true)
      expect(near(solved[s.room], s.room, s.x, s.z, 0.5), key).toEqual([])
    }
  })
  it("the archive's tour point is the sector route's archive stop", () => {
    const stop = SECTOR_ROUTE.find((w) => w.label === 'archive (room-se-a)')!
    expect([stop.p[0], stop.p[2]]).toEqual([DECK2_SPOTS.archiveTour.x, DECK2_SPOTS.archiveTour.z])
  })
  it('the archive has four shelves and `third-shelf` is the third from the street door', () => {
    const door = doorKeepOuts(pav('arch')).find((k) => k.why === 'street door')!
    const shelves = solved.arch.items.filter((i) => i.def === 'prop.archive-shelf.3x4')
    expect(shelves.length).toBe(4)
    const byDist = [...shelves].sort((a, b) => obbPointDist(a.obb!, door.u, door.v) - obbPointDist(b.obb!, door.u, door.v)).map((i) => i.key)
    console.info('[deck2] archive shelves from the street door:', byDist.join(', '))
    expect(byDist[2]).toBe('third-shelf')
  })
  it('KNOWN POSITIVE: a shelf moved onto the historian is rejected, and the spot check sees an item on a spot', () => {
    const p = pav('arch')
    const [u, v] = toLocal(p, DECK2_SPOTS.historian.x, DECK2_SPOTS.historian.z)
    const moved: RoomSpec = { ...ARCH_SPEC, items: ARCH_SPEC.items.map((i) => (i.key === 'shelf-2' ? { ...i, u: u / p.rx, v: v / p.rz } : i)) }
    expect(solve('arch', moved).rejected.map((x) => x.key)).toContain('shelf-2')
    // The spot check itself: with the anchors dropped, the shelf lands on the spot and `near` finds it.
    const unguarded: RoomSpec = { ...moved, story: [] }
    expect(near(solve('arch', unguarded), 'arch', DECK2_SPOTS.historian.x, DECK2_SPOTS.historian.z, 0.5)).toContain('shelf-2')
  })
  it('deterministic: the same build gives the same rooms', () => {
    for (const id of ROOMS) expect(solve(id), id).toEqual(solved[id])
  })
})

describe('the canteen (O82, Q37 settled): the plaza café, smaller, on deck 2', () => {
  it('on deck 2; an order counter with a coffee machine, a fridge, tables with chairs for staff and visitors', () => {
    const r = solved.cafe
    expect(pav('cafe').deck).toBe(2)
    const n = (def: string) => r.items.filter((i) => i.def === def).length
    expect(n('amen.order-counter')).toBe(1)
    expect(n('amen.coffee-machine')).toBe(1)
    expect(n('amen.fridge')).toBeGreaterThanOrEqual(1)
    expect(n('amen.cafe-table')).toBeGreaterThanOrEqual(4)
    expect(n('amen.cafe-chair')).toBe(n('amen.cafe-table') * 2)
  })
})

describe('the library’s public PC (O95, Q51 [assumed]: in the library, with the printer beside it)', () => {
  it('a desk with a computer and a chair, and a large printer beside the desk; props only (no forging yet: Q26)', () => {
    const r = solved.lib
    const desk = r.items.find((i) => i.key === 'pc-desk')!
    expect(desk.def).toBe('med.desk')
    expect(r.items.find((i) => i.key === 'pc')).toMatchObject({ def: 'med.computer' })
    expect(r.items.find((i) => i.key === 'pc-chair')).toMatchObject({ def: 'med.chair' })
    const printer = r.items.find((i) => i.key === 'printer')!
    expect(printer.def).toBe('office.printer-large')
    expect(Math.hypot(printer.pose.u - desk.pose.u, printer.pose.v - desk.pose.v)).toBeLessThan(2.2)
    const def = byId.get('office.printer-large')!
    const f = def.parts.reduce((m, p) => Math.max(m, p.at[1] + p.size[1]), 0)
    expect(f).toBeGreaterThan(1.0) // large: a floor-standing machine, not a desktop printer
  })
  it('KNOWN POSITIVE: the library without the PC group has no computer', () => {
    const bare: RoomSpec = { ...ROOM_SPECS.lib, items: ROOM_SPECS.lib.items.filter((i) => !i.key.startsWith('pc') && i.key !== 'printer') }
    expect(solve('lib', bare).items.some((i) => i.def === 'med.computer')).toBe(false)
  })
})
