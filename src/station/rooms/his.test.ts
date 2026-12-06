/**
 * His quarters (room 201) and his shower at the base grade (scene detail grade slice 2): every planned item placed in
 * its own room, the episodes' bed and table boxes unchanged under their skins and drawn only at the prototype grade,
 * the bed's prompt, the Resident start and the shower still reached from the street door with the furniture on the grid.
 * The sleep cycle and the cassette's quarters ↔ stage move keep their own tests (`episodes/dayCycle.test.ts`,
 * `episodes/cassetteDevice.test.ts`); the boxes hiding at the base grade: `episodes/quartersBed.test.ts`.
 */
import { Scene } from 'three'
import { describe, expect, it } from 'vitest'
import { EntityWorld, createPalette, type ColliderPort, type EntityDef } from '@/entities'
import { PALETTE } from '@/render/palette'
import { QUARTERS_BED, QUARTERS_BED_REACH, QUARTERS_TABLE } from '../quarters'
import { NavGrid } from '../npc/navGrid'
import { SECTOR_BOXES, deckAt, type SectorBox } from '../sectorLayout'
import { SECTOR_VOLUMES } from '../venues'
import { PAVILIONS, doorOf, inRoom, nameplates } from '../pavilions'
import { plateLightMount } from '../pavilionMesh'
import { deckFloorY } from '../sectorLayout'
import { closePropCells } from '../stationProps'
import { ROOM_DEFS, ROOM_SKINS, SKIN_DEFS } from './catalog'
import { HIS_SPEC, HISW_SPEC } from './his'
import { FIXED_BOXES } from './fixed'
import { roomPlacements, skinPlacements, solveRooms, wornObstacles } from './mount'
import { footprint, solveRoom } from './solve'

const HIS = PAVILIONS.find((p) => p.id === 'his')!
const HISW = PAVILIONS.find((p) => p.id === 'hisw')!
const byId = new Map(ROOM_DEFS.map((d) => [d.def, d]))
const rect = (b: SectorBox) => ({ deck: deckAt(b.center[1] - b.half[1]), rect: { x0: b.center[0] - b.half[0], x1: b.center[0] + b.half[0], z0: b.center[2] - b.half[2], z1: b.center[2] + b.half[2] } })

/** The station grid with the episodes' bed and table closed and, with `withRooms`, the rooms' furniture too. */
function quartersNav(withRooms: boolean): NavGrid {
  const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
  nav.setBlocks('fixed:his', FIXED_BOXES.his.map(rect))
  if (withRooms) {
    const defs = [...ROOM_DEFS, ...SKIN_DEFS]
    const port: ColliderPort = { setGroup() {}, commit() {} }
    const world = new EntityWorld({ scene: new Scene(), palette: createPalette({ slots: PALETTE }), defs, colliders: port })
    world.build([...roomPlacements(solveRooms('base'), defs), ...skinPlacements('base')])
    closePropCells(nav, world, 'rooms')
  }
  return nav
}

describe('room 201 and its shower at the base grade', () => {
  it('every planned item is placed, in its own room', () => {
    for (const [p, spec] of [[HIS, HIS_SPEC], [HISW, HISW_SPEC]] as const) {
      const r = solveRoom(p, spec, byId, PAVILIONS, wornObstacles(p))
      expect(r.rejected).toEqual([])
      expect(r.items.map((i) => i.key)).toEqual(spec.items.map((i) => i.key))
      expect(r.placements.filter((pl) => !inRoom(p, pl.at[0], pl.at[2])).map((pl) => pl.id)).toEqual([])
    }
  })
  it('the bedside table stands at the bed (its own gap), nothing else within the worn gap of the bed or the table', () => {
    const r = solveRoom(HIS, HIS_SPEC, byId, PAVILIONS, wornObstacles(HIS))
    const side = r.placements.find((p) => p.id === 'room:his:bedside')!
    expect(Math.hypot(side.at[0] - QUARTERS_BED.center[0], side.at[2] - QUARTERS_BED.center[2])).toBeLessThan(1.6)
  })
  it('KNOWN POSITIVE: without the fixed boxes as obstacles, an item laid on the bed is accepted; with them it is not', () => {
    const onBed = { archetype: 'lodging' as const, items: [{ key: 'w', def: 'lodge.wardrobe', at: 'floor' as const, u: 0.6, v: -0.3 }] }
    expect(solveRoom(HIS, onBed, byId, PAVILIONS, []).rejected).toEqual([])
    expect(solveRoom(HIS, onBed, byId, PAVILIONS, wornObstacles(HIS)).rejected.map((x) => x.why)).toEqual(['by the room’s worn dressing'])
  })
  it('the bed and the cassette table are the same boxes; their skins cover them within 12 cm and never collide', () => {
    expect(FIXED_BOXES.his).toEqual([QUARTERS_BED, QUARTERS_TABLE])
    expect(QUARTERS_TABLE.center[1] + QUARTERS_TABLE.half[1] - deckFloorY(2)).toBeCloseTo(0.75, 9) // the player's height
    for (const pl of ROOM_SKINS.his) {
      const d: EntityDef = SKIN_DEFS.find((x) => x.def === pl.def)!
      expect(d.collider.mode).toBe('none')
      const f = footprint(d)
      const [x0, x1] = [pl.at[0] + Math.min(f.x0, -f.x1), pl.at[0] + Math.max(f.x1, -f.x0)]
      const [z0, z1] = [pl.at[2] + Math.min(f.z0, -f.z1), pl.at[2] + Math.max(f.z1, -f.z0)]
      const b = FIXED_BOXES.his.find((q) => Math.abs(q.center[0] - pl.at[0]) < 0.01 && Math.abs(q.center[2] - pl.at[2]) < 0.01)!
      expect(b).toBeDefined()
      expect(x0).toBeGreaterThanOrEqual(b.center[0] - b.half[0] - 0.12)
      expect(x1).toBeLessThanOrEqual(b.center[0] + b.half[0] + 0.12)
      expect(z0).toBeGreaterThanOrEqual(b.center[2] - b.half[2] - 0.12)
      expect(z1).toBeLessThanOrEqual(b.center[2] + b.half[2] + 0.12)
      expect(f.y1).toBeLessThanOrEqual(2 * b.half[1] + 0.05)
    }
    const table = SKIN_DEFS.find((x) => x.def === 'lodge.cassette-table')!
    expect(footprint(table).y1).toBeCloseTo(0.75, 6)
  })
  it('the base grade has the skins, the prototype grade none (the boxes hide at base: `episodes/quartersBed.test.ts`)', () => {
    expect(skinPlacements('base').map((p) => p.id)).toEqual(expect.arrayContaining(['room:his:skin-bed', 'room:his:skin-table']))
    expect(skinPlacements('prototype')).toEqual([])
  })
  it('the door light has its mount on top of the "201" plate, and none on a room without a plate', () => {
    const plates = nameplates()
    expect(plates.find((n) => n.id === 'his')!.text).toBe('201')
    const m = plateLightMount(plates, 'his', deckFloorY)!
    expect(m.y - deckFloorY(2)).toBeGreaterThan(2.3)
    expect(plateLightMount(plates, 'hisw', deckFloorY)).toBeNull()
  })
})

describe('his ways in room 201 with it furnished', () => {
  const reach = (nav: NavGrid, from: { x: number; z: number }, to: { x: number; z: number }) => {
    const path = nav.path(2, from.x, from.z, to.x, to.z, null)
    if (!path) return Infinity
    const end = path[path.length - 1]
    return Math.hypot(end.x - to.x, end.z - to.z)
  }
  const door = doorOf(HIS)!
  const inside = { x: door.x + (HIS.x - door.x) * 0.2, z: door.z + (HIS.z - door.z) * 0.2 }
  const bed = { x: QUARTERS_BED.center[0], z: QUARTERS_BED.center[2] }
  const resident = { x: QUARTERS_TABLE.center[0], z: QUARTERS_TABLE.center[2] - 2.2 }
  const shower = { x: HISW.x, z: HISW.z }
  it('KNOWN POSITIVE: the cells round the street door closed, the bed no longer reaches it', () => {
    const nav = quartersNav(true)
    nav.setBlocks('planted', [{ deck: 2, rect: { x0: inside.x - 1.8, x1: inside.x + 1.8, z0: inside.z - 1.8, z1: inside.z + 1.8 } }])
    expect(reach(nav, bed, inside)).toBeGreaterThan(1)
  })
  it('from the street door: the bed in prompt reach, the Resident start, the shower room; with and without the furniture', () => {
    for (const withRooms of [false, true]) {
      const nav = quartersNav(withRooms)
      const out = [reach(nav, inside, bed), reach(nav, inside, resident), reach(nav, inside, shower)].map((d) => +d.toFixed(2))
      console.info('[201] path ends: bed / Resident start / shower, rooms', withRooms, out.join(' '))
      expect(out[0]).toBeLessThan(QUARTERS_BED_REACH)
      expect(out[1]).toBeLessThan(1)
      expect(out[2]).toBeLessThan(1)
    }
  })
})

// Owner playthrough 2026-12-04: "way too much space for the washroom, shrink the room, say by half".
describe('his shower room: half its v3.2 size (owner 2026-12-04)', () => {
  const V32_R = 4.5 // the generator's radius before the owner's call
  it('has at most half the floor area it had', () => {
    expect(Math.PI * HISW.rx * HISW.rz).toBeLessThanOrEqual(0.5 * Math.PI * V32_R * V32_R * 1.001)
  })
  it('still shares a wall with his room, so the inner door stands', () => {
    expect(Math.hypot(HISW.x - HIS.x, HISW.z - HIS.z)).toBeLessThan(HISW.r + HIS.r - 1)
  })
})
