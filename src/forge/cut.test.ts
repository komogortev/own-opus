/**
 * The cut tool (owner L19 via live-main, 2026-12-06): an opening through a panel, as pieces round it.
 * Known positives first: the pieces cover exactly the panel minus the hole (area), and an uncut wall stops him.
 */
import { describe, expect, it } from 'vitest'
import type { EntityDef, Part } from '@/entities/types'
import { gateChecks } from './gate'
import { StationPhysics } from '@/station/StationPhysics'
import { StationWalker } from '@/station/StationWalker'
import { clipToRect, cutPart, outlineArea, outlineOf } from './cut'
import { Forge } from './forge'
import { YardDoors, mountYard, yardLayout } from './yard'

const trapezoid: Part = {
  name: 'p2_sideL',
  prim: { kind: 'extrude', outline: [[-0.3, 0], [0.3, 0], [0.5, 1], [-0.5, 1]] },
  at: [-2.88, 5.4, 2],
  size: [7.6, 6, 0.1],
  rot: [-1.570796, 1.358664, -3.141593],
  slot: 'yacht.hull',
  collide: false,
}
const hole = { u0: -0.1, u1: 0.15, v0: 0.3, v1: 0.7 }

describe('cut: an opening through a panel', () => {
  it('known positive: the pieces cover the panel minus the hole, no more, no less', () => {
    const pieces = cutPart(trapezoid, hole)
    const whole = outlineArea(outlineOf(trapezoid))
    const gap = outlineArea(clipToRect(outlineOf(trapezoid), hole.u0, hole.u1, hole.v0, hole.v1))
    const sum = pieces.reduce((s, p) => s + outlineArea(outlineOf(p)), 0)
    expect(gap).toBeCloseTo((hole.u1 - hole.u0) * (hole.v1 - hole.v0), 9) // the hole lies inside the panel
    expect(sum).toBeCloseTo(whole - gap, 6)
    expect(sum).not.toBeCloseTo(whole, 3) // control: something was taken out
  })

  it('pieces keep the placement, slot and flags; names say where they sit; each validates', () => {
    const pieces = cutPart(trapezoid, hole)
    expect(pieces.map((p) => p.name)).toEqual(['p2_sideL_cutB', 'p2_sideL_cutT', 'p2_sideL_cutL', 'p2_sideL_cutR'])
    for (const p of pieces) expect({ at: p.at, size: p.size, rot: p.rot, slot: p.slot, collide: p.collide }).toEqual({ at: trapezoid.at, size: trapezoid.size, rot: trapezoid.rot, slot: trapezoid.slot, collide: false })
    const def: EntityDef = { def: 'x', collider: { mode: 'none' }, instancing: 'unique', parts: pieces }
    expect(gateChecks({ name: 'X', lods: [def], lodDistances: [] }, null).find((c) => c.id === 'lod0.valid')?.measured).toBe('ok')
  })

  it('a hole at the edge drops the empty band; a box cuts like the unit square; bad rectangles are refused', () => {
    expect(cutPart(trapezoid, { u0: -0.2, u1: 0.2, v0: 0, v1: 0.5 }).map((p) => p.name)).toEqual(['p2_sideL_cutT', 'p2_sideL_cutL', 'p2_sideL_cutR'])
    const box: Part = { name: 'wall', prim: { kind: 'box' }, at: [0, 0, 0], size: [4, 3, 0.1], slot: 'yacht.hull' }
    expect(cutPart(box, { u0: -0.1, u1: 0.1, v0: 0, v1: 0.7 }).reduce((s, p) => s + outlineArea(outlineOf(p)), 0)).toBeCloseTo(1 - 0.2 * 0.7, 9)
    expect(() => cutPart(box, { u0: 0.2, u1: 0.1, v0: 0, v1: 1 })).toThrow(/u0 < u1/)
    expect(() => cutPart(box, { u0: -0.6, u1: 0.1, v0: 0, v1: 1 })).toThrow(/unit cell/)
    expect(() => cutPart({ ...box, prim: { kind: 'cylinder', segments: 8 } }, { u0: -0.1, u1: 0.1, v0: 0, v1: 1 })).toThrow(/box and extrude/)
  })

  it('forge.cut replaces the part in place, as one undo step', () => {
    const f = new Forge().load({ def: 'x', collider: { mode: 'none' }, instancing: 'unique', parts: [trapezoid, { ...trapezoid, name: 'after' }] }, 'X')
    f.cut('p2_sideL', hole)
    expect(f.get().lods[0]!.parts.map((p) => p.name)).toEqual(['p2_sideL_cutB', 'p2_sideL_cutT', 'p2_sideL_cutL', 'p2_sideL_cutR', 'after'])
    expect(f.undo()).toBe(true)
    expect(f.get().lods[0]!.parts.map((p) => p.name)).toEqual(['p2_sideL', 'after'])
  })
})

// a 6 m wall standing across his path (local x along world z), 3 m high
const wall: Part = { name: 'wall', prim: { kind: 'box' }, at: [-2, 0, 0], size: [6, 3, 0.1], rot: [0, Math.PI / 2, 0], slot: 'yacht.hull', collide: false }
const door = { u0: -0.1, u1: 0.1, v0: 0, v1: 0.75 } // 1.2 m wide, 2.25 m high, at the floor

async function walkAt(parts: Part[]) {
  const def: EntityDef = { def: 'x', collider: { mode: 'none' }, instancing: 'unique', parts }
  const layout = yardLayout(def, [], undefined, 'all')
  const physics = await StationPhysics.create(layout.boxes)
  mountYard(physics, layout, new YardDoors([]))
  const w = new StationWalker(physics, layout.boxes)
  w.placeAt({ x: 3, y: 0, z: 0 }, { x: -1, y: 0, z: 0 })
  for (let t = 0; t < 3; t += 1 / 60) w.step(1 / 60, { forward: 1, right: 0, jump: false })
  const x = w.position.x
  physics.dispose()
  return x
}

describe('cut: the opening is walkable', () => {
  it('known negative: the uncut wall stops him', async () => {
    expect(await walkAt([wall])).toBeGreaterThan(-2)
  })

  it('through the cut door he walks on past the wall line', async () => {
    expect(await walkAt(cutPart(wall, door))).toBeLessThan(-4)
  })
})
