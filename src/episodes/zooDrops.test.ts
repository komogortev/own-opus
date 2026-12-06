import { describe, expect, it } from 'vitest'
import { ZooDrops } from './zooDrops'
import { SECTOR, deckFloorY } from '@/station/sectorLayout'

const Y1 = deckFloorY(1)
const Y3 = deckFloorY(3)
const far = { x: 100, y: Y1, z: 100 }

describe('ZooDrops', () => {
  it('a balcony watcher drops things that fall inside the walled core and lie on deck 1; capped per day', () => {
    const d = new ZooDrops({ ratePerS: 1000, cap: 5, rnd: () => 0.5 })
    d.begin()
    for (let i = 0; i < 300; i++) d.step(1 / 60, [{ id: 'v', x: 0, y: Y3, z: 14 }], far)
    expect(d.items).toHaveLength(5)
    for (const it of d.items) {
      expect(it.landed).toBe(true)
      expect(Math.abs(it.y - Y1)).toBeLessThan(0.1)
      expect(Math.max(Math.abs(it.x), Math.abs(it.z))).toBeLessThan(SECTOR.atriumHalf)
    }
  })

  it('KNOWN NEGATIVE: nobody on a balcony (hall floor, or far from the edge) drops anything; nothing after stop()', () => {
    const d = new ZooDrops({ ratePerS: 1000, rnd: () => 0.5 })
    d.begin()
    for (let i = 0; i < 60; i++) d.step(1 / 60, [{ id: 'a', x: 0, y: Y1, z: 14 }, { id: 'b', x: 0, y: Y3, z: 40 }], far)
    expect(d.items).toHaveLength(0)
    d.stop()
    d.step(1, [{ id: 'v', x: 0, y: Y3, z: 14 }], far)
    expect(d.items).toHaveLength(0)
  })

  it('walking onto a landed item finds it once; begin() sweeps the floor', () => {
    const d = new ZooDrops({ ratePerS: 1000, cap: 1, rnd: () => 0.5 })
    d.begin()
    for (let i = 0; i < 200; i++) d.step(1 / 60, [{ id: 'v', x: 0, y: Y3, z: 14 }], far)
    const it = d.items[0]
    expect(d.step(1 / 60, [], { x: it.x + 0.5, y: Y1, z: it.z })).toEqual([it])
    expect(d.step(1 / 60, [], { x: it.x, y: Y1, z: it.z })).toEqual([])
    expect(d.found).toHaveLength(1)
    d.begin()
    expect(d.items).toHaveLength(0)
  })
})
