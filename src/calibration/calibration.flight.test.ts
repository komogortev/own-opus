// @vitest-environment happy-dom
/**
 * Calibration harness, ship + spectator + transition rows (S3c system layer, reported in metres).
 * Known positive: a ship whose thrust is mis-set to a tenth fails ship.cruiseT (thrust, not rampS,
 * limits the ramp in open space).
 */
import { describe, expect, it } from 'vitest'
import { formatReport, judge, judgeAll } from './harness'
import { TARGETS, targetById } from './targets'
import { measureFly, measureShip, measureTransitions } from './measureFlight'
import { DEFAULT_SHIP } from '@/vehicles/Ship'

const ROWS = TARGETS.filter((r) => r.group === 'ship' || r.group === 'fly' || r.group === 'transition')

describe('calibration: flight', () => {
  it('measures every ship, spectator and transition row and reports vs target', () => {
    const ms = [...measureShip(), ...measureFly(), ...measureTransitions()]
    const res = judgeAll(ms, ROWS)
    console.log('[calibration] flight (pre-S3c)\n' + formatReport(res))
    expect(res.filter((r) => r.verdict === 'unmeasured').map((r) => r.row.id)).toEqual([])
  }, 120_000)

  it('known positive: thrust mis-set to a tenth fails ship.cruiseT; the code default passes it', () => {
    const at = (thrust?: number) =>
      judge(targetById('ship.cruiseT'), measureShip({ ship: thrust === undefined ? {} : { thrust } }).find((m) => m.id === 'ship.cruiseT'))
    const bad = at(DEFAULT_SHIP.thrust / 10)
    const good = at()
    console.log(`[calibration] known positive ship.cruiseT: thrust /10 -> ${bad.value?.toFixed(2)} ${bad.verdict}; control default -> ${good.value?.toFixed(2)} ${good.verdict}`)
    expect(bad.verdict).toBe('fail')
    expect(good.verdict).toBe('pass')
  }, 120_000)

})
