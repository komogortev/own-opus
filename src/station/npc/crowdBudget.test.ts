/**
 * R3 fix 4: crowd ×4 at the Concert's peak (67 NPCs) cost 8.8 ms per fixed step (playtest 2026-12-03). The extra
 * sub-steps are capped by a wall-time budget per rendered frame; the first sub-step (real time) always runs.
 * Headless: the real crowd and lift, each step made to cost a fixed time on an injected clock.
 */
import { describe, expect, it, vi } from 'vitest'
import { StationPhysics } from '../StationPhysics'
import { StationWalker } from '../StationWalker'
import { SECTOR_BOXES } from '../sectorLayout'
import { EXTRA_STEP_BUDGET_MS, StationCrowd } from './crowd'

const DT = 1 / 60
/** One crowd step's cost at the Concert peak at ×1, ms (playtest: 2.2 ms of the 8.8 ms ×4 step). */
const PEAK_STEP_MS = 2.2

async function frame(stepsPerFrame: number, speed: number) {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const crowd = new StationCrowd(physics, { seed: 3 })
  const w = new StationWalker(physics, SECTOR_BOXES)
  let t = 0
  crowd.clock = () => t
  const step = vi.spyOn(crowd, 'step').mockImplementation(() => void (t += PEAK_STEP_MS))
  const frames: number[] = []
  for (let f = 0; f < 3; f++) {
    const t0 = t
    for (let s = 0; s < stepsPerFrame; s++) crowd.stepAt(DT, speed, w)
    frames.push(t - t0)
    crowd.newFrame()
  }
  const calls = step.mock.calls.length
  w.dispose()
  crowd.dispose()
  physics.dispose()
  return { frames, calls }
}

describe('crowd ×N sub-steps under a frame budget (R3 fix 4)', () => {
  it('×4 at the peak: crowd time per frame stays within the real step plus the budget (was 4 × 2.2 = 8.8 ms)', async () => {
    const r = await frame(1, 4)
    for (const ms of r.frames) expect(ms).toBeLessThanOrEqual(PEAK_STEP_MS + EXTRA_STEP_BUDGET_MS + PEAK_STEP_MS)
    for (const ms of r.frames) expect(ms).toBeLessThan(4 * PEAK_STEP_MS)
  })

  it('a late frame of 5 fixed steps: every real step runs, extras stop at the budget', async () => {
    const r = await frame(5, 4)
    expect(r.calls).toBeGreaterThanOrEqual(3 * 5) // real time is never dropped
    for (const ms of r.frames) expect(ms).toBeLessThanOrEqual(5 * PEAK_STEP_MS + EXTRA_STEP_BUDGET_MS + PEAK_STEP_MS)
  })

  it('×1 is untouched: one step per fixed step', async () => {
    const r = await frame(2, 1)
    expect(r.calls).toBe(6)
  })
})
