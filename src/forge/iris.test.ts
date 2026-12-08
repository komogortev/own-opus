/**
 * Owner L31: an iris door shrinks its disc to a ring at the rim. Known positive first: shut, the disc covers its
 * centre; open, the centre is clear and only the rim (IRIS_RIM of the radius) is left. And `open: 'iris'` survives a save.
 */
import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import type { Part } from '@/entities/types'
import { Forge } from './forge'
import { IRIS_RIM, irisGeometry } from './iris'

const disc: Part = { name: 'discR', prim: { kind: 'cylinder', segments: 20 }, at: [2.79, 4.745, 5], size: [6, 0.16, 6], rot: [0, 0, -1.78], slot: 'yacht.lens', shader: 'unlit' }

/** Radial extent of the annulus' vertices in the unit cell (xz plane). */
function radii(open: number) {
  const g = irisGeometry(disc, open)
  const p = g.attributes.position!
  const v = new Vector3()
  let min = Infinity
  let max = 0
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    expect(v.y).toBeCloseTo(0.5, 6) // mid-thickness, in the disc's plane
    const r = Math.hypot(v.x, v.z)
    min = Math.min(min, r)
    max = Math.max(max, r)
  }
  expect(g.attributes.color!.count).toBe(p.count)
  return { min, max }
}

describe('iris door (L31)', () => {
  it('known positive: shut it is the full disc (covers the centre)', () => {
    const r = radii(0)
    expect(r.min).toBe(0)
    expect(r.max).toBeCloseTo(0.5, 6)
  })

  it('open it is a ring at the rim: the hole is clear to (1 − IRIS_RIM) of the radius', () => {
    const r = radii(1)
    expect(r.max).toBeCloseTo(0.5, 6)
    expect(r.min).toBeCloseTo(0.5 * (1 - IRIS_RIM), 6)
    expect(radii(0.5).min).toBeCloseTo(0.25 * (1 - IRIS_RIM), 6)
  })

  it("a door's open: 'iris' is saved and read back", () => {
    const f = new Forge().load({ name: 'IRIS_TEST', lods: [{ def: 'x', collider: { mode: 'none' }, instancing: 'unique', parts: [disc] }], lodDistances: [], doors: [{ name: 'discR', center: [2.8, 3.5, 5], normal: [1, 0, 0], width: 2.4, height: 3, slide: [0, 0, 0], open: 'iris' }] })
    expect(f.source()).toMatch(/open: 'iris'|"open": ?"iris"/)
    expect(f.describe().doors[0]!.open).toBe('iris')
  })
})
