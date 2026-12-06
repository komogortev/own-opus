/**
 * Calibration harness, character + on-foot camera rows (owner scale: 2 km sphere, g 9.81).
 * Phase 1 REPORTS measured vs target; it asserts the harness, not the tuning:
 *  - every row in these groups is measured (no silent gaps);
 *  - known positive: a deliberately mis-set jog speed (50 m/s) fails its row;
 *  - negative control: the same row passes at a value inside its band;
 *  - the ramp and step detectors can say no (a wall, a 0.8 m block) and yes (20°, 10 cm).
 */
import { describe, expect, it } from 'vitest'
import { formatReport, judgeAll } from './harness'
import { TARGETS } from './targets'
import { climbsRamp, climbsStep, measureLocomotion, measureSurfaceCamera } from './measureCharacter'

const ROWS = TARGETS.filter((r) => r.group === 'character' || r.group === 'camera')

describe('calibration: character', () => {
  it('measures every character and camera row and reports vs target', async () => {
    const ms = [...(await measureLocomotion()), ...(await measureSurfaceCamera())]
    const res = judgeAll(ms, ROWS)
    console.log('[calibration] character + camera\n' + formatReport(res))
    expect(res.filter((r) => r.verdict === 'unmeasured').map((r) => r.row.id)).toEqual([])
  }, 120_000)

  it('known positive: jog speed mis-set to 50 m/s fails char.run; 5 m/s passes it', async () => {
    const pick = async (walkSpeed: number) =>
      judgeAll(await measureLocomotion({ walker: { walkSpeed } }), ROWS).find((r) => r.row.id === 'char.run')!
    const bad = await pick(50)
    const good = await pick(5)
    console.log(`[calibration] known positive char.run: 50 -> ${bad.value?.toFixed(2)} ${bad.verdict}; control 5 -> ${good.value?.toFixed(2)} ${good.verdict}`)
    expect(bad.verdict).toBe('fail')
    expect(good.verdict).toBe('pass')
  }, 120_000)

  it('detectors: a wall and a 0.8 m block stop the body; 20° and 10 cm do not', async () => {
    expect(await climbsRamp(85)).toBe(false)
    expect(await climbsRamp(20)).toBe(true)
    expect(await climbsStep(0.8)).toBe(false)
    expect(await climbsStep(0.1)).toBe(true)
  }, 60_000)
})
