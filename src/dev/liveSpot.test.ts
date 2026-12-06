import { describe, expect, it } from 'vitest'
import { SECTOR_BOXES, SECTOR_SPAWN, type SectorBox } from '@/station/sectorLayout'
import { freeSpotNear, solidAt } from './liveSpot'

const floor: SectorBox = { kind: 'floor', center: [0, -0.1, 0], half: [20, 0.1, 20], collide: true, walkable: true }
const wall: SectorBox = { kind: 'wall', center: [0, 1.5, 0], half: [0.15, 1.5, 4], collide: true, walkable: false }
/** A 4 m wall turned 90° about Y: its long side runs along world Z. */
const turned: SectorBox = { kind: 'wall', center: [5, 1.5, 5], half: [2, 1.5, 0.1], rotY: Math.PI / 2, collide: true, walkable: false }

describe('live layout: his feet after a rebuild', () => {
  it('a floor under the feet is not a solid, a wall through the body is', () => {
    expect(solidAt([floor], 3, 0, 3)).toBe(false)
    expect(solidAt([floor, wall], 0, 0, 1)).toBe(true)
    expect(solidAt([floor, wall], 0.2, 0, 1)).toBe(true) // within the body radius
    expect(solidAt([floor, wall], 1, 0, 1)).toBe(false)
  })

  it('a wall turned about Y is tested in its own axes', () => {
    expect(solidAt([floor, turned], 5, 0, 6.5)).toBe(true)
    expect(solidAt([floor, turned], 6.5, 0, 5)).toBe(false)
  })

  it('inside a new wall: moved to the nearest free spot with floor under it', () => {
    const spot = freeSpotNear([floor, wall], [0, 0, 1])
    expect(spot).not.toBeNull()
    expect(solidAt([floor, wall], spot![0], spot![1], spot![2])).toBe(false)
    expect(Math.hypot(spot![0], spot![2] - 1)).toBeLessThan(0.8)
    expect(spot![1]).toBeCloseTo(0, 5)
  })

  it('a free spot stays where it is', () => {
    expect(freeSpotNear([floor, wall], [2, 0, 2])).toEqual([2, 0, 2])
  })

  it('on the real station: the spawn is free, and a point inside a solid wall is moved out', () => {
    const [x, y, z] = SECTOR_SPAWN.feet
    expect(freeSpotNear(SECTOR_BOXES, [x, y, z])).toEqual([x, y, z])
    const w = SECTOR_BOXES.find((b) => b.kind === 'wall' && b.collide && !b.rotY && !b.rotX && b.half[1] > 1 && b.center[1] - b.half[1] < 0.5 && b.center[1] > 0)!
    const inside: [number, number, number] = [w.center[0], w.center[1] - w.half[1], w.center[2]]
    expect(solidAt(SECTOR_BOXES, ...inside)).toBe(true)
    const out = freeSpotNear(SECTOR_BOXES, inside)!
    expect(solidAt(SECTOR_BOXES, ...out)).toBe(false)
  })
})
