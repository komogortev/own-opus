/**
 * Owner L19/L20 (2026-12-06): a live draft is solid as drawn. Its parts all say `collide: false` (the def's collider
 * mode is 'none'), so the bench's 'auto' rule builds every part except the mast; a 22° tilted plank (the draft's
 * rampL/rampR form, a box turned about z) is a walkable slope up to a deck; a tilted wall stops him.
 * Known negative first: under 'flags' nothing of the draft collides, so he walks on the stage under the deck.
 */
import { describe, expect, it } from 'vitest'
import type { EntityDef, Part } from '@/entities/types'
import { StationPhysics } from '@/station/StationPhysics'
import { StationWalker } from '@/station/StationWalker'
import { YardDoors, mountYard, outOfAll, resolveRule, yardLayout, type ColliderRule } from './yard'

const TH = 0.39 // the draft's plank angle, rad (22.3°)
const DECK = 1.5
const L = DECK / Math.sin(TH)
const part = (name: string, at: [number, number, number], size: [number, number, number], rot?: [number, number, number]): Part => ({ name, prim: { kind: 'box' }, at, size, ...(rot ? { rot } : {}), slot: 'yacht.hull', collide: false })
const draft: EntityDef = {
  def: 'yacht.draft',
  collider: { mode: 'none' },
  instancing: 'unique',
  parts: [
    part('deck', [0, DECK - 0.1, 0], [4, 0.1, 4]), // top at 1.5, x -2..2
    part('plank', [2 + (L / 2) * Math.cos(TH), DECK / 2, 0], [L, 0.2, 2], [0, 0, -TH]), // from the stage up to the deck edge
    part('wall', [-2.3, DECK, 0], [0.1, 3, 4], [0, 0, 0.05]), // a leaning side panel past the deck's far edge
    part('mast', [-1, -20, 0], [0.5, 60, 0.5]), // in his path across the deck
  ],
}

async function walkAcross(rule: ColliderRule, seconds = 6) {
  const layout = yardLayout(draft, [], undefined, rule)
  const physics = await StationPhysics.create(layout.boxes)
  mountYard(physics, layout, new YardDoors([]))
  const w = new StationWalker(physics, layout.boxes)
  w.placeAt({ x: 9, y: 0, z: 0 }, { x: -1, y: 0, z: 0 })
  let maxFeet = -Infinity
  let minX = Infinity
  for (let t = 0; t < seconds; t += 1 / 60) {
    w.step(1 / 60, { forward: 1, right: 0, jump: false })
    maxFeet = Math.max(maxFeet, w.feetY)
    minX = Math.min(minX, w.position.x)
  }
  const out = { feetY: w.feetY, x: w.position.x, maxFeet, minX }
  physics.dispose()
  return out
}

describe('walk colliders for a live draft (L19/L20)', () => {
  it('auto resolves to all for a draft (mode none), to flags for a def with per-part colliders; the mast is out of all', () => {
    expect(resolveRule(draft, 'auto')).toBe('all')
    expect(resolveRule({ ...draft, collider: { mode: 'parts' } }, 'auto')).toBe('flags')
    expect(draft.parts.filter(outOfAll).map((p) => p.name)).toEqual(['mast'])
  })

  it('known negative: under flags nothing of the draft collides, he walks the stage under the deck and past the wall', async () => {
    const r = await walkAcross('flags')
    expect(r.maxFeet).toBeLessThan(0.1)
    expect(r.minX).toBeLessThan(-3)
  })

  it('all: up the 22° plank onto the deck, across it past the (excluded) mast, stopped by the tilted wall', async () => {
    const r = await walkAcross('auto')
    expect(r.feetY).toBeGreaterThan(DECK - 0.1) // on the deck, not the stage
    expect(r.minX).toBeLessThan(-1.3) // past the mast line at x -1
    expect(r.minX).toBeGreaterThan(-2.3) // never through the wall
  })
})
