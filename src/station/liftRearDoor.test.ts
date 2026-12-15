/**
 * The lift's second door on the underdeck floor (owner 2026-12-08: "make elevator both sides doors on underdock floor"):
 * on deck 0 the shaft opens north (onto the spawn room, as before) and south (toward the dock door), the car's doors
 * at both faces; deck 1 keeps its one north door. Known positives: deck 1's south face stays solid, and the south
 * opening is shut while the car is away.
 */
import { describe, expect, it } from 'vitest'
import { StationPhysics } from './StationPhysics'
import { LIFT_DOOR_Z, LIFT_REAR_DOOR_Z, Lift } from './Lift'
import { LIFT_REAR_DECKS, SECTOR, SECTOR_BOXES, deckFloorY } from './sectorLayout'

/** Free run, m, from 2 m south of the shaft's south face, northward through it at chest height on deck `d`. */
const throughSouth = (p: StationPhysics, d: number) =>
  p.castDistance({ x: 0, y: deckFloorY(d) + 1.2, z: SECTOR.lift.z0 - 2 }, { x: 0, y: 0, z: 1 }, 10)

describe('lift: both sides open on the underdeck floor', () => {
  it('deck 0 has the second door, deck 1 does not', () => {
    expect(LIFT_REAR_DECKS).toEqual([0])
    expect(LIFT_REAR_DOOR_Z).toBe(SECTOR.lift.z0)
    expect(LIFT_DOOR_Z).toBe(SECTOR.lift.z1)
  })

  it('the car at deck 0 with doors open: a body walks through from south to north; away, the south door is shut', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const here = new Lift(physics.world, { startDeck: 0 })
    physics.world.updateSceneQueries()
    // through the south door, the car and out of the north door: nothing in 10 m
    expect(throughSouth(physics, 0)).toBeGreaterThan(6)
    // KNOWN POSITIVE: deck 1's south face is a wall, car there or not
    here.dispose()
    const up = new Lift(physics.world, { startDeck: 1 })
    physics.world.updateSceneQueries()
    expect(throughSouth(physics, 1)).toBeLessThan(2.1)
    // the car away from deck 0: its south door is shut
    expect(throughSouth(physics, 0)).toBeLessThan(2.1)
    up.dispose()
    physics.dispose()
  })

  it('a body in the south doorway holds the doors, as in the north one', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const lift = new Lift(physics.world, { startDeck: 0 })
    expect(lift.inDoorway(0, deckFloorY(0), LIFT_REAR_DOOR_Z, 0)).toBe(true)
    expect(lift.inDoorway(0, deckFloorY(0), LIFT_DOOR_Z, 0)).toBe(true)
    // KNOWN POSITIVE: deck 1 has no south doorway
    expect(lift.inDoorway(0, deckFloorY(1), LIFT_REAR_DOOR_Z, 1)).toBe(false)
    lift.dispose()
    physics.dispose()
  })
})
