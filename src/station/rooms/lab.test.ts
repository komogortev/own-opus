/**
 * The lab at the base grade (scene detail grade slice 1): every planned item placed, the Doctor's mug on her desk, the
 * Opening's start and the way out of the bed bay still open with the room's furniture on the grid, nothing in the
 * apparatus room (reserved for the freezer), the bay's boxes unchanged under their skins.
 */
import { Scene } from 'three'
import { describe, expect, it } from 'vitest'
import { EntityWorld, createPalette, type ColliderPort } from '@/entities'
import { PALETTE } from '@/render/palette'
import { NavGrid } from '../npc/navGrid'
import { SECTOR_BOXES, deckAt } from '../sectorLayout'
import { SECTOR_VOLUMES } from '../venues'
import { PAVILIONS, inRoom, insidePavilion } from '../pavilions'
import { closePropCells } from '../stationProps'
import { DRESSINGS, LAB_BED, LAB_DOOR, LAB_START } from '../venueDressings'
import { ROOM_DEFS, ROOM_SKINS, SKIN_DEFS } from './catalog'
import { LAB_SPEC } from './lab'
import { roomPlacements, skinPlacements, solveRooms, wornObstacles } from './mount'
import { footprint, obbPointDist, solveRoom } from './solve'

const LAB = PAVILIONS.find((p) => p.id === 'lab')!
const APP = PAVILIONS.find((p) => p.id === 'app')!
const byId = new Map(ROOM_DEFS.map((d) => [d.def, d]))
const solved = () => solveRoom(LAB, LAB_SPEC, byId, PAVILIONS, wornObstacles(LAB))

/** The station grid with the lab's worn dressing and the rooms' furniture closed, as `StationLayer` sets it. */
function dressedNav(withRooms: boolean): NavGrid {
  const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
  const boxes = DRESSINGS.lab.boxes.filter((b) => b.collide)
  nav.setBlocks('dressing:room-ne-a', boxes.map((b) => ({ deck: deckAt(b.center[1] - b.half[1]), rect: { x0: b.center[0] - b.half[0], x1: b.center[0] + b.half[0], z0: b.center[2] - b.half[2], z1: b.center[2] + b.half[2] } })))
  if (withRooms) {
    const defs = [...ROOM_DEFS, ...SKIN_DEFS]
    const port: ColliderPort = { setGroup() {}, commit() {} }
    const world = new EntityWorld({ scene: new Scene(), palette: createPalette({ slots: PALETTE }), defs, colliders: port })
    world.build([...roomPlacements(solveRooms('base'), defs), ...skinPlacements('base')])
    closePropCells(nav, world, 'rooms')
  }
  return nav
}

describe('the lab at the base grade', () => {
  it('every planned item is placed (the solver rejects none)', () => {
    const r = solved()
    expect(r.rejected).toEqual([])
    expect(r.items.map((i) => i.key)).toEqual(LAB_SPEC.items.map((i) => i.key))
  })
  it('the Doctor\'s morning mug stands on her desk top (owner O6)', () => {
    const r = solved()
    const desk = r.items.find((i) => i.key === 'desk')!
    const mug = r.items.find((i) => i.key === 'mug')!
    expect(mug.pose.y).toBeCloseTo(footprint(byId.get('med.desk')!).y1, 6)
    expect(obbPointDist(desk.obb!, mug.pose.u, mug.pose.v)).toBe(0)
  })
  it('KNOWN POSITIVE: an item inside the apparatus room is caught by the containment check below', () => {
    expect(insidePavilion(APP, APP.x, APP.z)).toBe(true)
    expect(inRoom(LAB, APP.x, APP.z)).toBe(false)
  })
  it('nothing stands in the apparatus room (kept for the freezer, plan §8 Q3); every placement is in the lab', () => {
    const pls = [...solved().placements, ...skinPlacements('base', { lab: ROOM_SKINS.lab })]
    expect(pls.filter((p) => insidePavilion(APP, p.at[0], p.at[2]) && !inRoom(LAB, p.at[0], p.at[2]))).toEqual([])
    expect(pls.filter((p) => !inRoom(LAB, p.at[0], p.at[2])).map((p) => p.id)).toEqual([])
  })
  it('the bay\'s ten boxes are the same boxes (positions, sizes, colliders), all skinned; no other dressing is', () => {
    expect(DRESSINGS.lab.boxes).toHaveLength(10)
    expect(DRESSINGS.lab.boxes.every((b) => b.skinned)).toBe(true)
    expect(Object.values(DRESSINGS).filter((d) => d.id !== 'lab').flatMap((d) => d.boxes).some((b) => b.skinned)).toBe(false)
    const bed = DRESSINGS.lab.boxes[0]
    expect(bed.center[0]).toBeCloseTo(LAB_BED.x, 9)
    expect(bed.center[2]).toBeCloseTo(LAB_BED.z, 9)
    expect(bed.half[0]).toBeCloseTo(0.5, 9)
    expect(bed.half[2]).toBeCloseTo(1.05, 9)
    expect(bed.collide).toBe(true)
  })
})

describe('the Opening keeps its ways with the lab furnished', () => {
  /** Path end distance to the target, or Infinity when the grid has no path. */
  const reach = (nav: NavGrid, from: { x: number; z: number }, to: { x: number; z: number }) => {
    const path = nav.path(2, from.x, from.z, to.x, to.z, null)
    if (!path) return Infinity
    const end = path[path.length - 1]
    return Math.hypot(end.x - to.x, end.z - to.z)
  }
  // Just inside the street door.
  const inside = { x: LAB_DOOR.x + (LAB.x - LAB_DOOR.x) * 0.2, z: LAB_DOOR.z + (LAB.z - LAB_DOOR.z) * 0.2 }
  it('KNOWN POSITIVE: the cells round the street door closed, his start no longer reaches it', () => {
    const nav = dressedNav(true)
    nav.setBlocks('planted', [{ deck: 2, rect: { x0: inside.x - 1.8, x1: inside.x + 1.8, z0: inside.z - 1.8, z1: inside.z + 1.8 } }])
    expect(reach(nav, LAB_START, inside)).toBeGreaterThan(1)
  })
  it('from his start at the bed\'s foot and from both sides of the bed to the street door, with and without the rooms\' furniture', () => {
    const sides = [LAB_START, { x: LAB_BED.x - 1.3, z: LAB_BED.z }, { x: LAB_BED.x + 1.3, z: LAB_BED.z + 0.6 }]
    for (const withRooms of [false, true]) {
      const nav = dressedNav(withRooms)
      const out = sides.map((s) => +reach(nav, s, inside).toFixed(2))
      console.info('[lab] path ends from start / bed sides to the door, rooms', withRooms, out.join(' '))
      expect(out.every((d) => d < 1)).toBe(true)
    }
  })
})
