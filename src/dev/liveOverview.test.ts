import { describe, expect, it } from 'vitest'
import { FAR_M, STATION_CENTRE, overviewFocus } from './overviewFocus'

describe('live overview: what the orbit centres on (owner 2026-12-05: the largest object attached to him in view)', () => {
  it('near: his body, with every deck above his own cut away', () => {
    const f = overviewFocus(20, [10, 6.02, -4])
    expect(f.target).toEqual([10, 7.02, -4])
    expect(f.cutY).toBeGreaterThan(6 + 4) // his deck's pavilions (4 m) stay whole
    expect(f.cutY).toBeLessThan(12) // the next deck's floor is cut
  })

  it('on deck 0 and deck 3 the cut follows his deck', () => {
    expect(overviewFocus(20, [0, 0, -54]).cutY).toBeLessThan(6)
    expect(overviewFocus(20, [0, 18, 0]).cutY).toBeGreaterThan(18)
  })

  it('far: the station, whole', () => {
    const f = overviewFocus(FAR_M + 1, [10, 6, -4])
    expect(f.target).toEqual(STATION_CENTRE)
    expect(f.cutY).toBeNull()
  })
})
