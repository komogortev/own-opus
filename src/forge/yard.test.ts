/**
 * Owner L11: Tern's hall is reachable through an open door and not through a shut one. Real Rapier, the station's own
 * walker, the generated stage-1 yacht and the bench's yard (dock at the sill, gangways, per-part colliders).
 * Known negative first: with the doors held shut he stops outside the hull.
 */
import { describe, expect, it } from 'vitest'
import { StationPhysics } from '@/station/StationPhysics'
import { StationWalker } from '@/station/StationWalker'
import { buildTern, SILL_Y, STATIONS } from './build/tern'
import { YardDoors, mountYard, yardLayout } from './yard'

const DT = 1 / 60
const asset = buildTern()

async function walkIn(lockShut: boolean, seconds = 8) {
  const layout = yardLayout(asset.lods[0]!, asset.doors)
  const physics = await StationPhysics.create(layout.boxes)
  const doors = new YardDoors(asset.doors!)
  doors.lockShut = lockShut
  const yard = mountYard(physics, layout, doors)
  const w = new StationWalker(physics, layout.boxes)
  const [x, y, z] = layout.start.feet
  w.placeAt({ x, y, z }, { x: layout.start.heading[0], y: 0, z: layout.start.heading[2] })
  let minX = Infinity
  let opened = 0
  for (let t = 0; t < seconds && w.position.x > 0; t += DT) {
    if (doors.step(DT, [{ x: w.position.x, y: w.feetY, z: w.position.z }])) yard.sync()
    opened = Math.max(opened, doors.openOf('doorR'))
    w.step(DT, { forward: 1, right: 0, jump: false })
    minX = Math.min(minX, w.position.x)
  }
  const out = { x: w.position.x, minX, feetY: w.feetY, above: w.heightAboveFloor(), opened, layout }
  w.dispose?.()
  physics.dispose()
  return out
}

describe('Tern stage 1: enterable hull (L11)', () => {
  it('the yard: a dock at the sill on both flanks, a hole the lower mast hangs in, he starts on the starboard dock', () => {
    const l = yardLayout(asset.lods[0]!, asset.doors)
    expect(l.kind).toBe('yard')
    expect(l.sill).toBeCloseTo(SILL_Y, 6)
    for (const b of l.dock) expect(b.center[1] + b.half[1]).toBeCloseTo(SILL_Y, 6)
    const hullHalfW = Math.max(...STATIONS.map((s) => s[1]))
    expect(l.start.feet[0]).toBeGreaterThan(hullHalfW + 1)
    expect(l.oriented.length).toBeGreaterThan(0) // the tapered side panels collide as rotated cuboids
  })

  it('known negative: doors held shut, he stops outside the hull', async () => {
    const r = await walkIn(true)
    expect(r.opened).toBe(0)
    expect(r.minX).toBeGreaterThan(STATIONS[2]![1]) // never past the hull side (x 1.6)
    expect(r.feetY).toBeCloseTo(SILL_Y, 1) // still on the gangway / dock
  })

  it('door open on approach: he walks through it into the hall and stands on its deck', async () => {
    const r = await walkIn(false)
    expect(r.opened).toBe(1)
    expect(r.x).toBeLessThanOrEqual(0) // across the hull's centre line, inside
    expect(r.feetY).toBeCloseTo(SILL_Y, 1)
    expect(r.above).not.toBeNull()
    expect(Math.abs(r.above!)).toBeLessThan(0.1) // on the hall deck, not falling
  })
})
