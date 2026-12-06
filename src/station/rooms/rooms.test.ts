/**
 * The room dresser (scene detail grade, slice 0): determinism, keep-outs, the glass, overlaps, surface anchors, the
 * collider size rule, nav reachability and the draw-call count. Every rule has its known positive: a planted room
 * that breaks it must fail.
 */
import { Scene } from 'three'
import { describe, expect, it } from 'vitest'
import { EntityWorld, createPalette, type ColliderBox, type ColliderPort, type EntityDef, type Placement } from '@/entities'
import { NavGrid } from '../npc/navGrid'
import { SECTOR_BOXES } from '../sectorLayout'
import { SECTOR_VOLUMES } from '../venues'
import { PAVILIONS } from '../pavilions'
import { closePropCells } from '../stationProps'
import { ARCHETYPES, ROOM_DEFS, ROOM_SKINS, ROOM_SPECS, SKIN_DEFS } from './catalog'
import { PALETTE } from '@/render/palette'
import { ROOM_DRAW_BUDGET, ROOM_SET, ROOM_SMALL_SET, mountRooms, outdoorPlacements, roomPlacements, skinPlacements, solveRooms } from './mount'
import { DRESSINGS, DRESSING_DEFAULTS } from '../venueDressings'
import { deckAt } from '../sectorLayout'
import { roomReach } from './reach'
import { footprint, obbPointDist, sizeCollider, solveRoom, type SolvedRoom } from './solve'
import type { RoomSpec } from './types'

const pav = (id: string) => PAVILIONS.find((p) => p.id === id)!

// ─── Planted defs (unit-cell primitives; their own palette) ─────────────────

const box = (name: string, at: [number, number, number], size: [number, number, number], slot = 'quarters.table') => ({ name, prim: { kind: 'box' as const }, at, size, slot })
const DESK: EntityDef = {
  def: 'test.desk',
  parts: [box('top', [0, 0.72, 0], [1.4, 0.04, 0.7]), box('leg-l', [-0.65, 0, 0], [0.06, 0.72, 0.6]), box('leg-r', [0.65, 0, 0], [0.06, 0.72, 0.6])],
  collider: { mode: 'bounds' },
  instancing: 'batch',
}
const CHAIR: EntityDef = { def: 'test.chair', parts: [box('seat', [0, 0.42, 0], [0.45, 0.05, 0.45]), box('back', [0, 0.45, 0.2], [0.45, 0.45, 0.04]), box('stem', [0, 0, 0], [0.06, 0.42, 0.06], 'lab.ivPole')], collider: { mode: 'bounds' }, instancing: 'batch' }
const MUG: EntityDef = { def: 'test.mug', parts: [{ name: 'body', prim: { kind: 'cylinder', segments: 8 }, at: [0, 0, 0], size: [0.08, 0.1, 0.08], slot: 'lab.bed' }], collider: { mode: 'none' }, instancing: 'batch' }
const WARDROBE: EntityDef = { def: 'test.wardrobe', parts: [box('body', [0, 0, 0], [1.2, 2.0, 0.6])], collider: { mode: 'bounds' }, instancing: 'batch' }
const lamp = (profile: [number, number][], def = 'test.lamp'): EntityDef => ({
  def,
  parts: [{ name: 'shade', prim: { kind: 'lathe', sides: 7, profile }, at: [0, 0, 0], size: [0.3, 0.3, 0.3], slot: 'lab.bed' }],
  collider: { mode: 'none' },
  instancing: 'batch',
})
const LAMP = lamp([[0.5, 0], [0.3, 1]])
const DEFS = [DESK, CHAIR, MUG, WARDROBE, LAMP]
const byId = new Map(DEFS.map((d) => [d.def, d]))
const palette = () => createPalette({ slots: PALETTE })

/** A lodging-like planted room: wardrobe and desk on the walls, a chair at the desk, a mug and a lamp on it. */
const PLANTED: RoomSpec = {
  archetype: 'lodging',
  mirror: true,
  items: [
    { key: 'wardrobe', def: 'test.wardrobe', at: 'wall', t: 0.3 },
    { key: 'desk', def: 'test.desk', at: 'wall', t: -0.32 },
    { key: 'chair', def: 'test.chair', at: 'by', parent: 'desk', out: 0.25 },
    { key: 'mug', def: 'test.mug', at: 'on', parent: 'desk', anchor: 'top', dx: 0.4 },
    { key: 'lamp', def: 'test.lamp', at: 'on', parent: 'desk', anchor: 'top', dx: -0.5, optional: 0.5 },
  ],
}

const fails = (r: SolvedRoom) => r.rejected.filter((x) => x.why !== 'dropped by the seed')

describe('solver: deterministic per pavilion', () => {
  it('same pavilion and spec → identical placements; the seven lodgings vary by the seed', () => {
    const a = solveRoom(pav('lodw1'), PLANTED, byId)
    const b = solveRoom(pav('lodw1'), PLANTED, byId)
    expect(b).toEqual(a)
    expect(fails(a)).toEqual([])
    const mirrors = ['lodnw', 'lodw1', 'lodw2', 'lodw3', 'lodsw1', 'lodsw2', 'lodsw3'].map((id) => solveRoom(pav(id), PLANTED, byId).mirrored)
    console.info('[rooms] lodging mirrors', mirrors.join(' '))
    expect(new Set(mirrors).size).toBe(2)
  })
  it('an item added at the end leaves the earlier ones where they were (two draws per item, always)', () => {
    const a = solveRoom(pav('lodw2'), PLANTED, byId)
    const b = solveRoom(pav('lodw2'), { ...PLANTED, items: [...PLANTED.items, { key: 'extra', def: 'test.mug', at: 'floor', u: 0, v: -0.4 }] }, byId)
    expect(b.placements.slice(0, a.placements.length)).toEqual(a.placements)
  })
})

describe('solver: keep-outs, glass and overlaps', () => {
  const room = (items: RoomSpec['items'], story?: RoomSpec['story']) => solveRoom(pav('lodw1'), { archetype: 'lodging', items, story }, byId)
  it('KNOWN POSITIVE: a wardrobe in the street door is rejected; one on the wall at the door too', () => {
    expect(fails(room([{ key: 'w', def: 'test.wardrobe', at: 'floor', u: 0, v: 0.75 }]))[0].why).toMatch(/street door/)
    expect(fails(room([{ key: 'w', def: 'test.wardrobe', at: 'wall', t: 0 }]))[0].why).toMatch(/street door/)
  })
  it('KNOWN POSITIVE: through the glass, on a story anchor, on the path to it, over another item', () => {
    expect(fails(room([{ key: 'w', def: 'test.wardrobe', at: 'floor', u: 0.97, v: 0 }]))[0].why).toBe('through the glass')
    const story = [{ key: 'bed-side', u: 0, v: -0.6, r: 0.8 }]
    expect(fails(room([{ key: 'w', def: 'test.wardrobe', at: 'floor', u: 0, v: -0.6 }], story))[0].why).toMatch(/story anchor/)
    expect(fails(room([{ key: 'w', def: 'test.wardrobe', at: 'floor', u: 0, v: 0.1 }], story))[0].why).toMatch(/path to bed-side/)
    const two = room([
      { key: 'a', def: 'test.wardrobe', at: 'floor', u: 0.3, v: 0 },
      { key: 'b', def: 'test.wardrobe', at: 'floor', u: 0.32, v: 0.05 },
    ])
    expect(fails(two)).toEqual([{ key: 'b', why: 'overlaps a' }])
  })
  it('KNOWN POSITIVE: an item in the lens a neighbour owns is rejected (the lab, where the apparatus room cuts in)', () => {
    const lab = pav('lab')
    const app = pav('app')
    const [u, v] = [(app.x - lab.x) * Math.cos(lab.rot) + (app.z - lab.z) * Math.sin(lab.rot), -(app.x - lab.x) * Math.sin(lab.rot) + (app.z - lab.z) * Math.cos(lab.rot)]
    const r = solveRoom(lab, { archetype: 'medical', items: [{ key: 'w', def: 'test.mug', at: 'floor', u: (0.8 * u) / lab.rx, v: (0.8 * v) / lab.rz }] }, byId)
    expect(fails(r)[0]?.why).toMatch(/neighbour|glass|inner door/)
  })
  it('a wall item stands inside the glass with its back toward it; a chair may sit under its own desk', () => {
    const r = solveRoom(pav('lodw1'), PLANTED, byId)
    const w = r.items.find((i) => i.key === 'wardrobe')!
    const p = pav('lodw1')
    const back = Math.hypot(w.pose.u, w.pose.v)
    expect(back).toBeGreaterThan(1)
    expect((w.pose.u / p.rx) ** 2 + (w.pose.v / p.rz) ** 2).toBeLessThan(1)
    expect(r.items.map((i) => i.key)).toContain('chair')
  })
  it('a mug on the desk stands on its top and inside its footprint', () => {
    const r = solveRoom(pav('lodw3'), PLANTED, byId)
    const desk = r.items.find((i) => i.key === 'desk')!
    const mug = r.items.find((i) => i.key === 'mug')!
    expect(mug.pose.y).toBeCloseTo(footprint(DESK).y1, 6)
    expect(obbPointDist(desk.obb!, mug.pose.u, mug.pose.v)).toBe(0)
  })
  it('a spec error throws: unknown def, child before parent, duplicate key', () => {
    expect(() => room([{ key: 'x', def: 'nope', at: 'floor', u: 0, v: 0 }])).toThrow(/unknown def/)
    expect(() => room([{ key: 'm', def: 'test.mug', at: 'on', parent: 'desk', anchor: 'top' }, { key: 'desk', def: 'test.desk', at: 'wall', t: 0.3 }])).toThrow(/before it is listed/)
    expect(() => room([{ key: 'a', def: 'test.mug', at: 'floor', u: 0, v: 0 }, { key: 'a', def: 'test.mug', at: 'floor', u: 0.2, v: 0 }])).toThrow(/duplicate/)
  })
})

describe('the collider size rule (plan §4)', () => {
  /** Defs whose collider mode is not what the size rule asks for. */
  const ruleProblems = (defs: readonly EntityDef[]) => defs.filter((d) => d.collider.mode !== sizeCollider(d)).map((d) => `${d.def}: ${d.collider.mode}, rule ${sizeCollider(d)}`)
  it('KNOWN POSITIVE: a mug that collides and a wardrobe that does not are caught', () => {
    expect(ruleProblems([{ ...MUG, collider: { mode: 'bounds' } }, { ...WARDROBE, collider: { mode: 'none' } }])).toHaveLength(2)
    expect(ruleProblems(DEFS)).toEqual([])
  })
  it('every room def follows it', () => {
    expect(ruleProblems(ROOM_DEFS)).toEqual([])
  })
})

describe('nav: a dressed room stays reachable from its door (plan §4)', () => {
  const colliders: ColliderPort = { setGroup() {}, commit() {} }
  const dressed = (rooms: SolvedRoom[]) => {
    const world = new EntityWorld({ scene: new Scene(), palette: palette(), defs: DEFS, colliders })
    world.build(roomPlacements(rooms))
    const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
    closePropCells(nav, world, 'rooms')
    return { nav, world }
  }
  it('every room of the station is connected on the bare grid (the baseline the dressing must keep)', () => {
    const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
    const bad = PAVILIONS.map((p) => ({ id: p.id, ...roomReach(nav, p) })).filter((r) => !r.doorOpen || r.cutOff > 0)
    console.info('[rooms] bare grid: rooms with cut-off cells', bad.map((r) => `${r.id} ${r.cutOff}/${r.open}${r.doorOpen ? '' : ' door closed'}`).join(', ') || 'none')
    expect(bad.map((r) => r.id)).toEqual([])
  })
  it('KNOWN POSITIVE: a row of wardrobes across the lodging cuts its far end off', () => {
    const items = [-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9].map((u, i) => ({ key: `w${i}`, def: 'test.wardrobe', at: 'floor' as const, u, v: -0.2, yaw: 0 }))
    const r = solveRoom(pav('lodw1'), { archetype: 'lodging', items }, byId)
    const { nav, world } = dressed([r])
    expect(world.colliderBoxes().length).toBeGreaterThan(3)
    expect(roomReach(nav, pav('lodw1')).cutOff).toBeGreaterThan(0)
  })
  it('the planted lodging in all seven lodgings keeps every open cell connected', () => {
    const ids = ['lodnw', 'lodw1', 'lodw2', 'lodw3', 'lodsw1', 'lodsw2', 'lodsw3']
    const { nav } = dressed(ids.map((id) => solveRoom(pav(id), PLANTED, byId)))
    expect(ids.map((id) => ({ id, ...roomReach(nav, pav(id)) })).filter((r) => r.cutOff > 0 || !r.doorOpen)).toEqual([])
  })
  it('the shipped specs keep every room connected, with the worn dressings\' blocks too, and reject nothing but seed drops', () => {
    const rooms = solveRooms('base')
    expect(rooms.flatMap((r) => fails(r).map((x) => `${r.pavilion}:${x.key} ${x.why}`))).toEqual([])
    const defs = [...ROOM_DEFS, ...SKIN_DEFS]
    const world = new EntityWorld({ scene: new Scene(), palette: palette(), defs, colliders })
    world.build([...roomPlacements(rooms, defs), ...skinPlacements('base')])
    const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
    closePropCells(nav, world, 'rooms')
    for (const [slot, id] of Object.entries(DRESSING_DEFAULTS)) {
      const boxes = id ? DRESSINGS[id].boxes.filter((b) => b.collide) : []
      nav.setBlocks(`dressing:${slot}`, boxes.map((b) => ({ deck: deckAt(b.center[1] - b.half[1]), rect: { x0: b.center[0] - b.half[0], x1: b.center[0] + b.half[0], z0: b.center[2] - b.half[2], z1: b.center[2] + b.half[2] } })))
    }
    // The baseline: the same grid with the worn dressings only. The lab's bay already leaves a 2-cell pocket
    // (behind the cabinet and the monitor, 2026-12-04, slice 1): the furniture may not make any room worse than that.
    const bare = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
    for (const [slot, id] of Object.entries(DRESSING_DEFAULTS)) {
      const boxes = id ? DRESSINGS[id].boxes.filter((b) => b.collide) : []
      bare.setBlocks(`dressing:${slot}`, boxes.map((b) => ({ deck: deckAt(b.center[1] - b.half[1]), rect: { x0: b.center[0] - b.half[0], x1: b.center[0] + b.half[0], z0: b.center[2] - b.half[2], z1: b.center[2] + b.half[2] } })))
    }
    const reach = rooms.map((r) => ({ id: r.pavilion, ...roomReach(nav, pav(r.pavilion)), before: roomReach(bare, pav(r.pavilion)).cutOff }))
    console.info('[rooms] shipped rooms reach:', reach.map((r) => `${r.id} ${r.open - r.cutOff}/${r.open} (cut off ${r.cutOff}, worn dressing alone ${r.before})`).join(', '))
    expect(reach.filter((r) => r.cutOff > r.before || !r.doorOpen)).toEqual([])
  })
})

describe('draw calls: a prop kind shared by rooms costs one call (plan §6)', () => {
  const batches = (rooms: SolvedRoom[], defs: readonly EntityDef[] = DEFS) => {
    const world = new EntityWorld({ scene: new Scene(), palette: palette(), defs })
    world.build(roomPlacements(rooms))
    return world.stats()
  }
  it('one room or seven: the same number of batches', () => {
    const one = batches([solveRoom(pav('lodw1'), PLANTED, byId)])
    const seven = batches(['lodnw', 'lodw1', 'lodw2', 'lodw3', 'lodsw1', 'lodsw2', 'lodsw3'].map((id) => solveRoom(pav(id), PLANTED, byId)))
    console.info('[rooms] batches one room', one.batches, 'seven rooms', seven.batches, 'instances', seven.instances)
    expect(seven.batches).toBe(one.batches)
    expect(seven.instances).toBeGreaterThan(one.instances * 5)
  })
  it('KNOWN POSITIVE: a lamp with its own lathe profile adds a call', () => {
    const LAMP2 = lamp([[0.5, 0], [0.2, 1]], 'test.lamp-2')
    const defs = [...DEFS, LAMP2]
    const ids = new Map(defs.map((d) => [d.def, d]))
    const spec: RoomSpec = { ...PLANTED, items: [...PLANTED.items.filter((i) => i.key !== 'lamp'), { key: 'lamp', def: 'test.lamp', at: 'on', parent: 'desk', anchor: 'top', dx: -0.5 }] }
    const spec2: RoomSpec = { ...spec, items: [...spec.items, { key: 'lamp-2', def: 'test.lamp-2', at: 'on', parent: 'desk', anchor: 'top', dx: -0.2 }] }
    const a = batches([solveRoom(pav('lodw1'), spec, ids)], defs)
    const b = batches([solveRoom(pav('lodw1'), spec2, ids)], defs)
    expect(b.batches).toBe(a.batches + 1)
  })
  it('the shipped rooms stay within the budget: ≤ 34 batches for every room together (Concert peak 141 → ≤ 175)', () => {
    expect(ROOM_DRAW_BUDGET).toBe(34)
    const defs = [...ROOM_DEFS, ...SKIN_DEFS]
    const world = new EntityWorld({ scene: new Scene(), palette: palette(), defs })
    world.build([...roomPlacements(solveRooms('base'), defs), ...skinPlacements('base'), ...outdoorPlacements('base', defs)])
    const s = world.stats()
    console.info('[rooms] shipped: batches', s.batches, 'instances', s.instances, 'colliders', s.colliders)
    expect(s.batches).toBeLessThanOrEqual(ROOM_DRAW_BUDGET)
  })
  /** Rapier cuboids the room dressing adds, outdoor furniture included (plan §6: ≤ 800 station-wide since Q49, bounds mode). */
  const cuboids = (extra: Placement[] = []) => {
    const defs = [...ROOM_DEFS, ...SKIN_DEFS]
    const world = new EntityWorld({ scene: new Scene(), palette: palette(), defs, colliders: { setGroup() {}, commit() {} } })
    world.build([...roomPlacements(solveRooms('base'), defs), ...skinPlacements('base'), ...outdoorPlacements('base', defs), ...extra])
    return world.stats().colliders
  }
  it('KNOWN POSITIVE: one more colliding table outside pushes the cuboid count up by one', () => {
    expect(cuboids([{ id: 'room:mini-terrace:planted', def: 'amen.cafe-table', at: [0, 6, -30], yaw: 0, colliderGroup: 'room:mini-terrace' }])).toBe(cuboids() + 1)
  })
  it('the shipped rooms add at most 800 Rapier cuboids (plan §6; cap raised from 400 by Q49, 2026-12-05)', () => {
    const n = cuboids()
    console.info('[rooms] shipped: Rapier cuboids', n)
    expect(n).toBeLessThanOrEqual(800)
  })
})

describe('skins: drawn over a worn box, never colliding (plan §5, slice 1)', () => {
  /**
   * A skin that collides, or whose body-height parts (top above 0.3 m) leave the boxes it covers by more than 12 cm.
   * "The boxes it covers" = the union of the skinned boxes its footprint overlaps (the monitor covers stand + screen).
   */
  const skinProblems = (skins: readonly { def: string; at: [number, number, number] }[], defs: readonly EntityDef[], boxes: readonly { center: readonly number[]; half: readonly number[] }[]) =>
    skins.flatMap((pl) => {
      const d = defs.find((x) => x.def === pl.def)!
      const out: string[] = []
      if (d.collider.mode !== 'none') out.push(`${pl.def}: collides`)
      const f = footprint({ ...d, parts: d.parts.filter((q) => q.at[1] + q.size[1] > 0.3) })
      // Skins stand world-axis aligned; a yaw of π swaps the footprint's sides.
      const [x0, x1] = [pl.at[0] + Math.min(f.x0, -f.x1), pl.at[0] + Math.max(f.x1, -f.x0)]
      const [z0, z1] = [pl.at[2] + Math.min(f.z0, -f.z1), pl.at[2] + Math.max(f.z1, -f.z0)]
      const hit = boxes.filter((q) => q.center[0] + q.half[0] > x0 && q.center[0] - q.half[0] < x1 && q.center[2] + q.half[2] > z0 && q.center[2] - q.half[2] < z1)
      const g = 0.12
      const fits =
        hit.length > 0 &&
        x0 >= Math.min(...hit.map((q) => q.center[0] - q.half[0])) - g &&
        x1 <= Math.max(...hit.map((q) => q.center[0] + q.half[0])) + g &&
        z0 >= Math.min(...hit.map((q) => q.center[2] - q.half[2])) - g &&
        z1 <= Math.max(...hit.map((q) => q.center[2] + q.half[2])) + g
      if (!fits) out.push(`${pl.def}: leaves its box`)
      return out
    })
  it('KNOWN POSITIVE: a skin twice the size of its box, and one that collides, are caught', () => {
    const bed = SKIN_DEFS.find((d) => d.def === 'med.bed')!
    const big = { ...bed, def: 'big', parts: bed.parts.map((q) => ({ ...q, size: [q.size[0] * 2, q.size[1], q.size[2] * 2] as [number, number, number], at: [q.at[0] * 2, q.at[1], q.at[2] * 2] as [number, number, number] })) }
    const solid = { ...bed, def: 'solid', collider: { mode: 'bounds' as const } }
    const at = ROOM_SKINS.lab.find((p) => p.def === 'med.bed')!.at
    expect(skinProblems([{ def: 'big', at }, { def: 'solid', at }], [big, solid], DRESSINGS.lab.boxes)).toEqual(['big: leaves its box', 'solid: collides'])
  })
  it('every lab skin fits a lab box and has no collider; every skinned box has a skin over it', () => {
    expect(skinProblems(ROOM_SKINS.lab as never, SKIN_DEFS, DRESSINGS.lab.boxes)).toEqual([])
    const skinned = DRESSINGS.lab.boxes.filter((b) => b.skinned && b.collide)
    const covered = skinned.filter((b) => ROOM_SKINS.lab.some((pl) => Math.abs(pl.at[0] - b.center[0]) < b.half[0] + 0.05 && Math.abs(pl.at[2] - b.center[2]) < b.half[2] + 0.05))
    expect(covered.length).toBe(skinned.length)
  })
})

describe('the grade and the catalog', () => {
  it('every pavilion has an archetype; the body-apparatus room is reserved for the freezer', () => {
    expect(Object.keys(ARCHETYPES).sort()).toEqual(PAVILIONS.map((p) => p.id).sort())
    expect(ARCHETYPES.app).toBe('freezer-reserved')
    expect(ROOM_SPECS.app).toBeUndefined()
  })
  it('KNOWN POSITIVE: the prototype grade builds no room dressing and no skin even with specs', () => {
    expect(solveRooms('base', { lodw1: PLANTED }, DEFS)).toHaveLength(1)
    expect(solveRooms('prototype', { lodw1: PLANTED }, DEFS)).toEqual([])
    expect(skinPlacements('base').length).toBeGreaterThan(0)
    expect(skinPlacements('prototype')).toEqual([])
  })
  it('mountRooms puts every room in the one set with a collider group per room', () => {
    const groups = new Map<string, number>()
    const port: ColliderPort = { setGroup: (k: string, b: readonly ColliderBox[] | null) => void groups.set(k, b?.length ?? 0), commit() {} }
    const m = mountRooms(new Scene(), port, null as never, 'base', { lodw1: PLANTED, lodw2: PLANTED }, DEFS, {})
    expect(m.world.ids().every((id) => id.startsWith('room:'))).toBe(true)
    expect([...groups.keys()].sort()).toEqual(['room:lodw1', 'room:lodw2'])
    const sets = roomPlacements(m.rooms, DEFS)
    expect(sets.filter((p) => p.def === 'test.mug').every((p) => p.set === ROOM_SMALL_SET)).toBe(true)
    expect(sets.filter((p) => p.def === 'test.desk').every((p) => p.set === ROOM_SET)).toBe(true)
  })
})


