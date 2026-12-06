/**
 * The underdeck workshop (owner order O98, playthrough 2026-12-05 round 3: "the mechanic and the machines move to the
 * underdeck … reached by a technical door at the bottom of the lift; underdeck is underutilized"). A room on deck 0
 * beside the spawn room, through a sliding technical door in the spawn room's west wall; the workshop's machines and
 * the mechanic's post move there from deck 1 (the deck 1 room becomes the music room, O97). The visitors' route from
 * the spawn room to the lift is unchanged.
 */
import { Scene, Texture } from 'three'
import { describe, expect, it } from 'vitest'
import { CREW, postAccess } from './personnel'
import { LIFT_FRONT } from '@/station/Lift'
import { NavGrid } from '@/station/npc/navGrid'
import { ARCHETYPES } from '@/station/npc/archetypes'
import { DOORS, mayEnter } from '@/station/doors'
import { SECTOR, SECTOR_BOXES, boxPlanDistance, deckFloorY } from '@/station/sectorLayout'
import { SECTOR_PORTALS, SECTOR_VOLUMES } from '@/station/venues'
import { closePropCells, mountStationProps } from '@/station/stationProps'
import { mountRooms } from '@/station/rooms/mount'
import { ROOM_DEFS } from '@/station/rooms/catalog'
import { sizeCollider } from '@/station/rooms/solve'
import { UNDERDECK_DOOR, UNDERDECK_GROUP, UNDERDECK_PLACEMENTS, UNDERDECK_SPOTS } from '@/station/rooms/underdeck'

const Y0 = deckFloorY(0)
const W = SECTOR.underdeck
const port = { setGroup: () => {}, commit: () => {} }
const inside = (x: number, z: number, m = 0) => x > W.x0 + m && x < W.x1 - m && z > W.z0 + m && z < W.z1 - m

function grid(closed = true) {
  const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
  if (closed) {
    closePropCells(nav, mountStationProps(new Scene(), port, new Texture()))
    closePropCells(nav, mountRooms(new Scene(), port, new Texture(), 'base').world, 'rooms')
  }
  return nav
}

describe('the underdeck workshop (O98): the room and its technical door', () => {
  it('a room on deck 0 west of the spawn room, sharing its west wall; floored, walled, lit', () => {
    expect(W.x1).toBe(SECTOR.spawnRoom.x0)
    expect(W.z0).toBeGreaterThanOrEqual(SECTOR.spawnRoom.z0)
    expect(W.z1).toBeLessThanOrEqual(SECTOR.spawnRoom.z1)
    const cx = (W.x0 + W.x1) / 2
    const cz = (W.z0 + W.z1) / 2
    const floor = SECTOR_BOXES.find((b) => b.kind === 'floor' && b.walkable && Math.abs(b.center[1] + b.half[1] - Y0) < 0.05 && boxPlanDistance(b, cx, cz) === 0)
    expect(floor).toBeDefined()
    const walls = SECTOR_BOXES.filter((b) => b.kind === 'wall' && b.collide && Math.abs(b.center[1] - b.half[1] - Y0) < 0.05)
    for (const [x, z] of [[W.x0, cz], [cx, W.z0], [cx, W.z1]]) expect(Math.min(...walls.map((b) => boxPlanDistance(b, x, z))), `${x},${z}`).toBeLessThan(0.2)
    expect(SECTOR_BOXES.some((b) => b.kind === 'light' && boxPlanDistance(b, cx, cz) < 3)).toBe(true)
  })

  it('KNOWN POSITIVE then the gap: a point 2 m along the shared wall is wall; the door centre is open (no wall within 0.9 m)', () => {
    const walls = SECTOR_BOXES.filter((b) => b.kind === 'wall' && b.collide && Math.abs(b.center[1] - b.half[1] - Y0) < 0.05)
    const near = (x: number, z: number) => Math.min(...walls.map((b) => boxPlanDistance(b, x, z)))
    expect(near(UNDERDECK_DOOR.x, UNDERDECK_DOOR.z + 2.5)).toBeLessThan(0.2)
    expect(near(UNDERDECK_DOOR.x, UNDERDECK_DOOR.z)).toBeGreaterThan(0.9)
    expect(UNDERDECK_DOOR.x).toBe(SECTOR.spawnRoom.x0)
  })

  it('at the bottom of the lift: the door is level with the lift, within 11 m of its front (the spawn room is 20 m wide)', () => {
    expect(Math.abs(UNDERDECK_DOOR.z - (SECTOR.lift.z0 + SECTOR.lift.z1) / 2)).toBeLessThan(2)
    expect(Math.hypot(UNDERDECK_DOOR.x - LIFT_FRONT.x, UNDERDECK_DOOR.z - LIFT_FRONT.z)).toBeLessThan(11)
  })

  it('a sliding technical door on the door data (`doors.ts`), its access a rule: open to him and the crew [assumed, Q60]', () => {
    const d = DOORS.find((q) => q.id === 'underdeck')!
    expect(d).toMatchObject({ kind: 'technical', deck: 0, x: UNDERDECK_DOOR.x, z: UNDERDECK_DOOR.z })
    expect(d.width).toBeGreaterThanOrEqual(2.4)
    // n points out of the spawn room into the workshop (west).
    expect(d.n[0]).toBeLessThan(-0.99)
    const open = () => false
    expect(mayEnter(d, { keys: false }, open)).toBe(true)
    expect(mayEnter(d, { keys: true }, open)).toBe(true)
  })

  it('a private volume of the premises, joined to the spawn room by the technical door; the public never routes through it', () => {
    const v = SECTOR_VOLUMES.find((q) => q.id === 'underdeck-workshop')!
    expect(v).toMatchObject({ deck: 0, access: 'private', premises: true })
    expect(SECTOR_PORTALS.some((p) => p.a === 'spawn-room' && p.b === 'underdeck-workshop')).toBe(true)
    expect(ARCHETYPES.visitor.access).not.toContain('underdeck-workshop')
  })
})

describe('the machines and the mechanic move down (O98)', () => {
  const defs = new Map(ROOM_DEFS.map((d) => [d.def, d]))
  it('the workshop kit (benches, tool wall, shelf, crates, lockers, his cot) stands inside the underdeck room, one collider group', () => {
    expect(UNDERDECK_PLACEMENTS.filter((p) => p.def === 'amen.workbench')).toHaveLength(2)
    const kinds = UNDERDECK_PLACEMENTS.map((p) => p.def)
    for (const k of ['amen.workbench', 'amen.tool-wall', 'amen.cot', 'amen.lockers', 'med.shelf']) expect(kinds, k).toContain(k)
    for (const p of UNDERDECK_PLACEMENTS) {
      expect(defs.has(p.def), p.def).toBe(true)
      expect(p.at[1]).toBe(Y0)
      expect(inside(p.at[0], p.at[2], 0.1), p.id).toBe(true)
      expect(p.colliderGroup).toBe(UNDERDECK_GROUP)
    }
  })

  it('the door front stays clear: no colliding item within 2.5 m of the technical door', () => {
    for (const p of UNDERDECK_PLACEMENTS) if (sizeCollider(defs.get(p.def)!) === 'bounds') expect(Math.hypot(p.at[0] - UNDERDECK_DOOR.x, p.at[2] - UNDERDECK_DOOR.z), p.id).toBeGreaterThan(2.5)
  })

  it('the mechanic posts in the underdeck workshop, facing the door; reached from the lift on deck 0 with props and rooms closed', () => {
    const post = CREW.mechanic.post()
    expect(post.volume).toBe('underdeck-workshop')
    expect(post.at).toEqual([UNDERDECK_SPOTS.mechanic.x, Y0, UNDERDECK_SPOTS.mechanic.z])
    expect(inside(post.at[0], post.at[2], 1)).toBe(true)
    const nav = grid()
    const g = nav.decks[0]
    const allowed = nav.mask(postAccess(post))
    const c = nav.nearest(g, post.at[0], post.at[2], allowed, 1)
    expect(c).toBeGreaterThanOrEqual(0)
    const at = nav.centre(g, c)
    expect(nav.volumeAt(0, at.x, at.z)).toBe('underdeck-workshop')
    expect(nav.path(0, LIFT_FRONT.x, LIFT_FRONT.z, at.x, at.z, allowed)).not.toBeNull()
  })

  it('KNOWN POSITIVE: with the door gap closed on the grid the mechanic has no path; the visitors still reach the lift from the spawn room', () => {
    const nav = grid()
    const post = CREW.mechanic.post()
    const allowed = nav.mask(postAccess(post))
    nav.setBlock('planted', 0, { x0: UNDERDECK_DOOR.x - 0.3, x1: UNDERDECK_DOOR.x + 0.3, z0: UNDERDECK_DOOR.z - 2, z1: UNDERDECK_DOOR.z + 2 })
    expect(nav.path(0, LIFT_FRONT.x, LIFT_FRONT.z, post.at[0], post.at[2], allowed)).toBeNull()
    nav.setBlock('planted', 0, null)
    const pub = nav.mask(ARCHETYPES.visitor.access)
    for (const [x, z] of [[-6, -54], [7, -66], [-7, -52], [8, -52]]) expect(nav.path(0, x + (x < 0 ? 1.5 : -1.5), z + (z < -60 ? 1.5 : -1.5), LIFT_FRONT.x, LIFT_FRONT.z, pub), `${x},${z}`).not.toBeNull()
  })
})
