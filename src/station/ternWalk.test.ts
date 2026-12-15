/**
 * Boarding the mated Tern (owner 2026-12-08: "Yes, both"): a body in dock 3's collar chamber walks out through the
 * hatch, across the mouth and the sill, and stands on the Tern's deck. Known positive: with the threshold in place
 * (the hatch shut) the same walk stops at the collar face.
 */
import { describe, expect, it } from 'vitest'
import { YACHT_TERN_DRAFT, YACHT_TERN_DRAFT_DOORS } from '@/entities/defs/yachtTernDraft'
import { EXTERIOR } from '@/entities/defs/stationExterior'
import { EARTH_G } from '@/universe/scale'
import { StationPhysics } from './StationPhysics'
import { StationWalker } from './StationWalker'
import { PASSAGE, WALK_BOXES, collarThreshold } from './passages'
import type { SectorBox } from './sectorLayout'
import { berthPort, ternBerthPose } from './ternBerth'
import { PORT_IRIS, SHUT_AT_BERTH, ternWalkBoxes, ternWalkSkip } from './ternWalk'

const DT = 1 / 60
const DEF = YACHT_TERN_DRAFT[0]!
const tern = (skip = ternWalkSkip(YACHT_TERN_DRAFT_DOORS)) => ternWalkBoxes(DEF, ternBerthPose(), skip, berthPort().marker.axis)

/** Walks out along dock 3's axis (−z) from 1.5 m inside the collar face for `s` seconds. */
async function walkOut(extra: readonly SectorBox[], s = 4) {
  const boxes = [...WALK_BOXES, ...extra]
  const physics = await StationPhysics.create(boxes)
  const walker = new StationWalker(physics, boxes, EARTH_G)
  walker.placeAt({ x: 0, y: PASSAGE.floorY + 0.05, z: -(PASSAGE.collarFace - 1.5) }, { x: 0, y: 0, z: -1 })
  let minFeet = Infinity
  let maxOut = -Infinity
  for (let i = 0; i < s / DT; i++) {
    walker.step(DT, { forward: 1, right: 0, jump: false })
    minFeet = Math.min(minFeet, walker.feetY)
    maxOut = Math.max(maxOut, -walker.position.z - PASSAGE.collarFace)
  }
  const r = { maxOut, out: -walker.position.z - PASSAGE.collarFace, feet: walker.feetY, minFeet, grounded: walker.grounded, x: walker.position.x }
  walker.dispose()
  physics.dispose()
  return r
}

describe('boarding the Tern at dock 3', () => {
  it('dock 3 is on −z (the walk’s direction)', () => {
    expect(Math.abs(Math.cos(EXTERIOR.docks[2]!) + 1)).toBeLessThan(1e-9)
  })

  it('the walk colliders: its decks walkable, door leaves and stowed boards left out', () => {
    const boxes = tern()
    expect(boxes.filter((b) => b.walkable).length).toBeGreaterThan(4)
    expect(boxes.every((b) => b.hidden && b.collide && b.quat)).toBe(false) // the mouth floor is level (no quat)
    expect(boxes.filter((b) => !b.quat)).toHaveLength(1)
    const all = ternWalkBoxes(DEF, ternBerthPose(), () => false, berthPort().marker.axis)
    expect(all.length).toBeGreaterThan(boxes.length) // known positive: without the skip, leaves and boards come in
  })

  it('walks out through the open hatch and stands aboard, on the deck at the dock floor’s height', async () => {
    const r = await walkOut(tern())
    expect(r.out).toBeGreaterThan(2) // 2 m past the collar face: inside the Tern
    // on its deck, heeled 12.15° down to port: across its 4.2 m beam the floor drops about 0.9 m
    expect(r.minFeet).toBeGreaterThan(PASSAGE.floorY - 1.2)
    expect(r.grounded).toBe(true)
    expect(r.maxOut).toBeLessThan(6) // stopped by the port side's shut iris, not walked out into space
  }, 30000)

  it('the port wall stands on the draft’s port iris door', () => {
    const d = YACHT_TERN_DRAFT_DOORS.find((x) => x.name === SHUT_AT_BERTH)!
    expect([PORT_IRIS.center, PORT_IRIS.width, PORT_IRIS.height]).toEqual([d.center, d.width, d.height])
  })

  it('KNOWN POSITIVE: without the port wall he walks across the deck and out the far side', async () => {
    const boxes = tern()
    const wall = boxes.find((b) => !b.walkable && Math.abs(b.half[0] - 0.15) < 1e-9 && Math.abs(b.half[1] - 1.8) < 1e-9)
    expect(wall).toBeDefined()
    const r = await walkOut(boxes.filter((b) => b !== wall))
    expect(r.maxOut).toBeGreaterThan(6)
  }, 30000)

  it('KNOWN POSITIVE: with the threshold (hatch shut) the walk stops at the collar face', async () => {
    const r = await walkOut([...tern(), collarThreshold(EXTERIOR.docks[2]!)])
    expect(r.out).toBeLessThan(0.1)
  }, 30000)

  it('KNOWN POSITIVE: without the Tern’s colliders he walks off the mouth into space', async () => {
    const r = await walkOut([], 3)
    expect(r.minFeet).toBeLessThan(PASSAGE.floorY - 1)
  }, 30000)
})
