/** Spawn in the waiting area by the lift (owner 2026-12-08). Known positive: the old spawn, the hall at (0, 30), is not in it. */
import { describe, expect, it } from 'vitest'
import { PAVILIONS } from './pavilions'
import { SECTOR, SECTOR_SPAWN, deckFloorY } from './sectorLayout'
import { solveRooms } from './rooms'

describe('spawn: the waiting area by the lift', () => {
  const seat = PAVILIONS.find((p) => p.id === 'seat')!
  const inSeat = (x: number, z: number) => ((x - seat.x) / seat.rx) ** 2 + ((z - seat.z) / seat.rz) ** 2 < 1

  it('deck 1, inside the seating pavilion, facing the lift', () => {
    const [x, y, z] = SECTOR_SPAWN.feet
    expect(y).toBe(deckFloorY(1))
    expect(inSeat(x, z)).toBe(true)
    expect(inSeat(0, 30)).toBe(false) // known positive: the old spawn
    const [hx, , hz] = SECTOR_SPAWN.heading
    const lift = [0 - x, (SECTOR.lift.z0 + SECTOR.lift.z1) / 2 - z]
    expect((hx * lift[0]! + hz * lift[1]!) / Math.hypot(lift[0]!, lift[1]!)).toBeCloseTo(1, 9)
  })

  it('clear of the furniture: 2 m or more from every piece in the room', () => {
    const [x, , z] = SECTOR_SPAWN.feet
    const room = solveRooms('base').find((r) => r.placements.some((p) => p.id.startsWith('room:seat:')))!
    expect(room.placements.length).toBeGreaterThan(8)
    for (const p of room.placements) expect(Math.hypot(p.at[0] - x, p.at[2] - z), p.id).toBeGreaterThan(2)
  })
})
