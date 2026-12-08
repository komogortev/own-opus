/**
 * Owner L36 (2026-12-06): an asset with doors stands on the plain stage floor. A door with `dock: false` keeps the
 * flat floor (no dock ring), its leaf collider and its approach; he comes up the asset's own 22° ramp from the ground
 * to the 2.0 m sill, the door opens, and he walks in onto the deck. The rev 17 draft's form, cut down to its walk:
 * a deck at 2.0 inside a side wall with a doorway, a ramp outside it.
 * Known negative first: the same walk with the doors held shut ends on the ramp top, outside the wall.
 */
import { describe, expect, it } from 'vitest'
import type { EntityDef, Part } from '@/entities/types'
import type { Door } from './source'
import { StationPhysics } from '@/station/StationPhysics'
import { StationWalker } from '@/station/StationWalker'
import { FLOOR_HALF, YardDoors, mountYard, resolveStage, yardLayout, type Stage } from './yard'

const SILL = 2.0
const TH = 0.39 // the rev 17 ramp's tilt, rad (22.3°)
const L = SILL / Math.sin(TH)
const WX = 2.47 // the side wall (and the doorway's centre) in x
const part = (name: string, at: [number, number, number], size: [number, number, number], rot?: [number, number, number]): Part => ({ name, prim: { kind: 'box' }, at, size, ...(rot ? { rot } : {}), slot: 'yacht.hull', collide: false })
const draft = (zSpan = 8, zAt = 0): EntityDef => ({
  def: 'yacht.draft',
  collider: { mode: 'none' },
  instancing: 'unique',
  parts: [
    part('deck', [-0.3, SILL - 0.1, zAt], [5.4, 0.1, zSpan]), // top at 2.0, x -3..2.4
    part('wallFar', [-3.05, SILL, 0], [0.1, 3, 8]), // the far side: he ends against it, on the deck
    part('wallA', [WX, SILL, -2.6], [0.1, 3, 2.8]), // z -4..-1.2, beside the doorway
    part('wallB', [WX, SILL, 2.6], [0.1, 3, 2.8]), // z 1.2..4
    part('discR', [WX, SILL, 0], [0.1, 3, 2.4]), // the leaf: no part collider, the door's own leaf box
    part('rampR', [WX + 0.05 + (L / 2) * Math.cos(TH), SILL / 2, 0], [L, 0.2, 2.4], [0, 0, -TH]), // ground → sill
  ],
})
const doorR = (dock?: boolean): Door => ({ name: 'discR', center: [WX, SILL + 1.5, 0], normal: [1, 0, 0], width: 2.4, height: 3, slide: [0.3, 0, -6.4], ...(dock === undefined ? {} : { dock }) })

async function walkIn(lockShut: boolean, seconds = 8) {
  const door = doorR(false)
  const layout = yardLayout(draft(), [door])
  const physics = await StationPhysics.create(layout.boxes)
  const doors = new YardDoors([door])
  doors.lockShut = lockShut
  const yard = mountYard(physics, layout, doors)
  yard.sync()
  const w = new StationWalker(physics, layout.boxes)
  w.placeAt({ x: 9, y: 0, z: 0 }, { x: -1, y: 0, z: 0 })
  let maxFeet = -Infinity
  let minX = Infinity
  let opened = 0
  for (let t = 0; t < seconds; t += 1 / 60) {
    if (doors.step(1 / 60, [{ x: w.position.x, y: w.feetY, z: w.position.z }])) yard.sync()
    w.step(1 / 60, { forward: 1, right: 0, jump: false })
    maxFeet = Math.max(maxFeet, w.feetY)
    minX = Math.min(minX, w.position.x)
    opened = Math.max(opened, doors.openOf('discR'))
  }
  const out = { layout, feetY: w.feetY, x: w.position.x, maxFeet, minX, opened }
  physics.dispose()
  return out
}

describe('doors on the flat stage (L36)', () => {
  it('the stage: a yard while any door docks (the default), flat when every door says dock: false; the override wins', () => {
    expect(resolveStage([])).toBe('flat')
    expect(resolveStage([doorR()])).toBe('yard')
    expect(resolveStage([doorR(true)])).toBe('yard')
    expect(resolveStage([doorR(false)])).toBe('flat')
    expect(resolveStage([doorR(false), doorR()])).toBe('yard')
    for (const [s, want] of [['flat', 'flat'], ['yard', 'yard'], ['auto', 'yard']] as [Stage, string][]) expect(resolveStage([doorR()], s)).toBe(want)
    expect(resolveStage([doorR(false)], 'yard')).toBe('yard')
  })

  it('flat with doors: the floor at 0 and its walls, no dock and no rails', () => {
    const l = yardLayout(draft(), [doorR(false)])
    expect(l.kind).toBe('flat')
    expect(l.dock).toEqual([])
    expect(l.boxes.filter((b) => b.kind === 'rail')).toEqual([])
    const stage = l.boxes.filter((b) => b.kind === 'floor' && b.half[0] >= FLOOR_HALF) // the deck is a floor box too
    expect(stage).toHaveLength(1)
    expect(stage[0]!.center[1] + stage[0]!.half[1]).toBeCloseTo(0, 6)
    expect(l.floorHalf).toBe(FLOOR_HALF)
    expect(yardLayout(draft(), [doorR()]).dock.length).toBeGreaterThan(0) // a docked door still gets its yard
  })

  it('the flat floor grows to fit a hull past the 30 m walls (drafts run to z -32)', () => {
    const l = yardLayout(draft(36, -14), [doorR(false)]) // deck z -32..4
    expect(l.floorHalf).toBeGreaterThanOrEqual(38)
    const wall = l.boxes.find((b) => b.kind === 'wall' && b.half[2] >= FLOOR_HALF)! // the stage's side wall, not a part
    expect(Math.abs(wall.center[0]) - wall.half[0]).toBeGreaterThanOrEqual(38)
  })

  it('known negative: doors held shut, he climbs the ramp to the sill and stays outside the wall', async () => {
    const r = await walkIn(true)
    expect(r.layout.kind).toBe('flat')
    expect(r.opened).toBe(0)
    expect(r.maxFeet).toBeGreaterThan(SILL - 0.3) // he did reach the sill by the ramp
    expect(r.minX).toBeGreaterThan(WX) // the shut leaf stops him
  })

  it('up the 22° ramp from the ground, the door opens, he walks in onto the deck at 2.0', async () => {
    const r = await walkIn(false)
    expect(r.opened).toBeGreaterThan(0.9)
    expect(r.minX).toBeLessThan(-1) // well inside, across the deck
    expect(r.feetY).toBeGreaterThan(SILL - 0.1)
    expect(r.feetY).toBeLessThan(SILL + 0.3)
  })
})
