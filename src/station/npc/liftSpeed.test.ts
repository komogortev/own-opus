/**
 * The lift at crowd speed ×N (dev default ×4, `timeSettings.crowdSpeed()`): the player stands on the car while
 * the crowd runs N steps per fixed step. Playtest 2026-12-03 (`docs/research/playtest-2026-12-03.md`): at ×4 the
 * car left him on deck 0 going up and he hung 1.5 m above the car going down, because the extra steps handed the
 * lift no riders. Headless: Rapier in node, the scene's walker, lift and crowd. Known positive first.
 */
import { describe, expect, it } from 'vitest'
import { StationPhysics } from '../StationPhysics'
import { StationWalker } from '../StationWalker'
import { liftSlot } from '../Lift'
import { SECTOR_BOXES, deckFloorY } from '../sectorLayout'
import { StationCrowd } from './crowd'

const DT = 1 / 60

interface Ride {
  /** His feet when the doors opened at deck 1, then at deck 0. */
  atTop: number | null
  atBottom: number | null
  /** Worst |feet − car floor| while the car moved. */
  worstGap: number
  trips: number
}

/**
 * He stands still in the car on deck 0 for a round trip 0 → 1 → 0. `legacy` drives the crowd the way
 * `StationLayer.tick` did before the fix (him on the first step only); otherwise `StationCrowd.stepAt`.
 */
async function ride(speed: number, legacy: boolean): Promise<Ride> {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const crowd = new StationCrowd(physics, { seed: 3 })
  const w = new StationWalker(physics, SECTOR_BOXES)
  const slot = liftSlot(9)
  w.placeAt({ x: slot.x, y: deckFloorY(0), z: slot.z }, { x: 0, y: 0, z: -1 })
  const lift = crowd.lift
  const r: Ride = { atTop: null, atBottom: null, worstGap: 0, trips: 0 }
  let left = false
  for (let t = 0; t < 120 && r.atBottom === null; t += DT) {
    if (legacy) {
      crowd.step(DT, [w])
      for (let i = 1; i < speed; i++) crowd.step(DT, [], w)
    } else crowd.stepAt(DT, speed, w)
    w.step(DT, { forward: 0, right: 0, jump: false })
    if (lift.phase === 'moving') {
      left = true
      r.worstGap = Math.max(r.worstGap, Math.abs(w.feetY - lift.carY))
    }
    if (left && lift.phase === 'open' && lift.deck === 1 && r.atTop === null) r.atTop = w.feetY
    if (r.atTop !== null && lift.phase === 'open' && lift.deck === 0) r.atBottom = w.feetY
  }
  r.trips = lift.trips
  w.dispose()
  crowd.dispose()
  physics.dispose()
  return r
}

describe('lift ride at crowd speed', () => {
  it('KNOWN POSITIVE: the pre-fix ×4 stepping leaves him behind the car', async () => {
    const r = await ride(4, true)
    console.info('[lift ×4 legacy]', JSON.stringify(r))
    expect(r.atTop === null || Math.abs(r.atTop - deckFloorY(1)) > 0.5 || r.worstGap > 0.5).toBe(true)
  })

  for (const speed of [1, 4]) {
    it(`×${speed}: he rides 0 → 1 → 0 standing on the car`, async () => {
      const r = await ride(speed, false)
      console.info(`[lift ×${speed}]`, JSON.stringify(r))
      expect(r.trips).toBeGreaterThanOrEqual(2)
      expect(r.atTop).not.toBeNull()
      expect(Math.abs(r.atTop! - deckFloorY(1))).toBeLessThan(0.1)
      expect(r.atBottom).not.toBeNull()
      expect(Math.abs(r.atBottom! - deckFloorY(0))).toBeLessThan(0.1)
      expect(r.worstGap).toBeLessThan(0.2)
    })
  }
})
