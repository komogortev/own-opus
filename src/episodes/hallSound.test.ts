/** Concert scene pass (T-A): when the claps of an applause fall. */
import { describe, expect, it } from 'vitest'
import { APPLAUSE, clapTimes } from './hallSound'

function seeded(seed = 7) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}

describe('episodes/hallSound', () => {
  it('an ovation is long and dense; a scattered applause a few hands', () => {
    const o = clapTimes('ovation', seeded())
    const s = clapTimes('scattered', seeded())
    const total = (k: keyof typeof APPLAUSE) => APPLAUSE[k].rise + APPLAUSE[k].hold + APPLAUSE[k].fall
    expect(o.length).toBeGreaterThan(150)
    expect(s.length).toBeGreaterThan(3)
    expect(s.length).toBeLessThan(25)
    expect(Math.max(...o)).toBeLessThan(total('ovation'))
    expect([...o].sort((a, b) => a - b)).toEqual(o)
  })

  it('it swells: fewer claps in the first half-second of the rise than in the hold', () => {
    const o = clapTimes('ovation', seeded(3))
    const a = APPLAUSE.ovation
    const early = o.filter((t) => t < 0.5).length
    const held = o.filter((t) => t >= a.rise && t < a.rise + 0.5).length
    expect(early).toBeLessThan(held)
  })
})
