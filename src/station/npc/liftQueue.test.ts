/**
 * Guests waiting for the lift stand in a queue, one place each (playtest 2026-12-04 C2: fifteen of them stood within
 * 0.2 m of one point and read as three or four bodies). Headless: Rapier in node, the scene's layout, lift and crowd.
 */
import { describe, expect, it } from 'vitest'
import { StationPhysics } from '../StationPhysics'
import { SECTOR_BOXES, deckFloorY } from '../sectorLayout'
import { StationCrowd } from './crowd'
import type { NpcPawn } from './NpcPawn'

const DT = 1 / 60

function closest(pawns: readonly NpcPawn[]): number {
  let min = Infinity
  for (let i = 0; i < pawns.length; i++)
    for (let j = i + 1; j < pawns.length; j++) {
      const a = pawns[i].feet
      const b = pawns[j].feet
      min = Math.min(min, Math.hypot(a[0] - b[0], a[2] - b[2]))
    }
  return min
}

describe('the lift queue', () => {
  it('15 waiting guests keep 0.5 m apart, and all of them still ride down', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const crowd = new StationCrowd(physics, { seed: 5 })
    crowd.lift.enabled = false // the car stays on deck 0: everyone upstairs has to wait
    const guests = crowd.spawnCrowd('lobby', [15, 15], { zones: ['floor'], schedule: () => [{ leave: true }], loop: false })
    expect(guests).toHaveLength(15)
    for (let t = 0; t < 60; t += DT) crowd.step(DT)
    expect(guests.map((p) => p.state)).toEqual(Array(15).fill('lift-wait'))
    for (const p of guests) expect(Math.abs(p.feet[1] - deckFloorY(1))).toBeLessThan(0.1)
    const apart = closest(guests)
    console.info('[lift queue] closest pair', apart.toFixed(2), 'm')
    expect(apart).toBeGreaterThanOrEqual(0.5)

    crowd.lift.enabled = true
    let t = 0
    for (; t < 240 && crowd.pawns.length; t += DT) crowd.step(DT)
    console.info('[lift queue] emptied in', t.toFixed(0), 's, left', crowd.pawns.map((p) => p.state))
    expect(crowd.pawns).toHaveLength(0)
    crowd.dispose()
    physics.dispose()
  }, 60_000)
})
