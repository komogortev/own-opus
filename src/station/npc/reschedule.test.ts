/**
 * NpcPawn.reschedule (owner 2026-12-02: guests asked to leave the reception; the concert's public rushes the stage).
 * Known negative first: a milling guest without a new plan never leaves.
 */
import { describe, expect, it } from 'vitest'
import { StationPhysics } from '../StationPhysics'
import { SECTOR_BOXES } from '../sectorLayout'
import { StationCrowd } from './crowd'

async function rig() {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const crowd = new StationCrowd(physics, { seed: 5 })
  const guests = crowd.spawnCrowd('atrium-hall', [3, 3], { mix: { visitor: 1 }, zones: ['floor'] }) // loop: mill about
  return { crowd, guests }
}
const run = (crowd: StationCrowd, s: number) => {
  for (let i = 0; i < s * 60; i++) crowd.step(1 / 60)
}

describe('NpcPawn.reschedule', () => {
  it('KNOWN NEGATIVE: milling guests are still there after 120 s', async () => {
    const { crowd } = await rig()
    run(crowd, 120)
    expect(crowd.pawns.length).toBe(3)
  })

  it('asked to leave, the guests walk to the lift and are gone', async () => {
    const { crowd, guests } = await rig()
    run(crowd, 5)
    for (const g of guests) g.reschedule([{ leave: true }])
    run(crowd, 240)
    expect(crowd.pawns.length).toBe(0)
  }, 60_000)

  it('a new place to go replaces the round (the rush to the stage)', async () => {
    const { crowd, guests } = await rig()
    run(crowd, 2)
    for (const g of guests) g.reschedule([{ volume: 'atrium-hall', at: [2, 6, 10], dwell: [1e6, 1e6] }])
    run(crowd, 40)
    for (const g of guests) expect(Math.hypot(g.walker.position.x - 2, g.walker.position.z - 10)).toBeLessThan(2)
  }, 60_000)
})

describe('reschedule leaves a shared plan alone (the shift change, 2026-12-02)', () => {
  it('two bodies spawned with the same patrol list: rescheduling one does not change the other or the list', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const crowd = new StationCrowd(physics, { seed: 3 })
    const patrol = [{ volume: 'atrium-hall', at: [-14, 6, -16] as [number, number, number], dwell: [5, 5] as [number, number] }]
    const a = crowd.spawn('guard', [0, 6, -46], patrol, true)
    const b = crowd.spawn('guard', [2, 6, -46], patrol, true)
    a.reschedule([{ leave: true }])
    crowd.step(1 / 60)
    expect(patrol).toHaveLength(1)
    expect('leave' in patrol[0]).toBe(false)
    expect(b.schedule.some((s) => 'leave' in s)).toBe(false)
    expect(a.schedule.some((s) => 'leave' in s)).toBe(true)
  })

})

describe('NpcPawn.hold (Q90: the pilot stays at the glass while he is beside him)', () => {
  // Known negative first: without a hold the stop ends on its own dwell.
  const twoStops = (crowd: StationCrowd) =>
    crowd.spawn('visitor', [2, 6, 10], [{ volume: 'atrium-hall', at: [2, 6, 10], dwell: [1, 1] }, { volume: 'atrium-hall', at: [-8, 6, 10], dwell: [1e6, 1e6] }], false)
  it('KNOWN NEGATIVE: a 1 s stop with no hold is left for the next one', async () => {
    const { crowd } = await rig()
    const p = twoStops(crowd)
    run(crowd, 15)
    expect(Math.hypot(p.walker.position.x - 2, p.walker.position.z - 10)).toBeGreaterThan(4)
  }, 60_000)

  it('hold keeps a dwell going while it is renewed, and the body moves on once it stops', async () => {
    const { crowd } = await rig()
    const p = twoStops(crowd)
    for (let i = 0; i < 15 * 60; i++) {
      p.holdDwell(0.5)
      crowd.step(1 / 60)
    }
    expect(Math.hypot(p.walker.position.x - 2, p.walker.position.z - 10)).toBeLessThan(1.5)
    run(crowd, 15)
    expect(Math.hypot(p.walker.position.x - 2, p.walker.position.z - 10)).toBeGreaterThan(4)
  }, 60_000)
})
