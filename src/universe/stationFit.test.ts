/** The fit checks' own maths (Q116, Q117), with the cases that must fail. */
import { describe, expect, it } from 'vitest'
import { abreastInTube, abreastInWidth, insideCone, tubeRadiusFor, type ApproachCone } from './stationFit'

describe('stationFit', () => {
  it('passage: tubeRadiusFor is the smallest tube for n abreast (n fits at it, not a centimetre under)', () => {
    for (const n of [1, 2, 3, 4, 6]) {
      expect(abreastInTube(tubeRadiusFor(n) + 1e-9)).toBe(n)
      expect(abreastInTube(tubeRadiusFor(n) - 0.01)).toBe(n - 1)
    }
    expect(tubeRadiusFor(4)).toBeCloseTo(2.1, 2)
  })

  it('passage: real hatches (0.8 m IDSS, 1.27 m CBM) fit no walker with handrails; the interior main door (4 m) fits 4', () => {
    expect(abreastInTube(0.4)).toBe(0)
    expect(abreastInWidth(1.27)).toBe(0)
    expect(abreastInWidth(4)).toBe(4)
    expect(abreastInWidth(2.5)).toBe(2)
  })

  it('cone: on the axis inside, behind the apex outside, past the edge outside, past its length outside', () => {
    const c: ApproachCone = { apex: [0, 0, 0], axis: [0, 0, -1], halfAngle: Math.PI / 6, r0: 20, length: 3000 }
    expect(insideCone(c, [0, 0, -500])).toBe(true)
    expect(insideCone(c, [19, 0, 0])).toBe(true)
    expect(insideCone(c, [0, 0, 10])).toBe(false)
    expect(insideCone(c, [20 + 100 * Math.tan(Math.PI / 6) + 0.1, 0, -100])).toBe(false)
    expect(insideCone(c, [0, 0, -3001])).toBe(false)
  })
})
