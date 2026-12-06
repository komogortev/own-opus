/** Episode colour grade (polish pass 2026-12-04, G1): a LUT built from parameters, one per mood, eased with it. */
import { describe, expect, it } from 'vitest'
import type { MoodId } from './episodeMood'
import { GRADE_BLEND_S, GradePass, IDENTITY_GRADE, LUT_SIZE, fillLut, gradeColor, gradeForMood, lerpGrade } from './grade'

const ALL: MoodId[] = ['street', 'opening.wake', 'opening.lab', 'zoo.exhibit', 'reception.evening', 'concert.house', 'concert.confirm', 'concert.defy']
const luma = ([r, g, b]: readonly number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const sat = ([r, g, b]: readonly number[]) => Math.max(r, g, b) - Math.min(r, g, b)
const MID = [0.5, 0.42, 0.35] as const // a muted warm mid-tone (a wall, a face)

describe('render/grade', () => {
  it('the identity grade leaves every LUT texel where it was (the roam is neutral)', () => {
    const lut = fillLut(IDENTITY_GRADE, new Uint8Array(LUT_SIZE ** 3 * 4))
    const k = 255 / (LUT_SIZE - 1)
    let worst = 0
    for (let i = 0, z = 0; z < LUT_SIZE; z++)
      for (let y = 0; y < LUT_SIZE; y++)
        for (let x = 0; x < LUT_SIZE; x++, i += 4) worst = Math.max(worst, Math.abs(lut[i] - x * k), Math.abs(lut[i + 1] - y * k), Math.abs(lut[i + 2] - z * k))
    expect(worst).toBeLessThanOrEqual(0.5)
    expect(gradeForMood('street')).toBe(IDENTITY_GRADE)
  })

  it('every episode mood but the roam has a grade of its own', () => {
    const graded = ALL.filter((id) => gradeForMood(id) !== IDENTITY_GRADE)
    expect(graded).toEqual(ALL.slice(1))
  })

  it('the picks read as picked: Opening cold and drained, Reception warm with lifted blacks, defy colder than confirm', () => {
    const open = gradeColor(gradeForMood('opening.wake'), ...MID)
    expect(open[2] - open[0]).toBeGreaterThan(MID[2] - MID[0]) // cooler
    expect(sat(open)).toBeLessThan(sat(MID))
    const rec = gradeForMood('reception.evening')
    expect(gradeColor(rec, 0, 0, 0)[0]).toBeGreaterThan(0.03) // lifted black
    const warm = gradeColor(rec, ...MID)
    expect(warm[0] - warm[2]).toBeGreaterThan(MID[0] - MID[2])
    const c = gradeColor(gradeForMood('concert.confirm'), ...MID)
    const d = gradeColor(gradeForMood('concert.defy'), ...MID)
    expect(c[0] - c[2]).toBeGreaterThan(d[0] - d[2])
    expect(sat(d)).toBeLessThan(sat(c))
  })

  it('a grade shifts hue, it does not relight: mid-tone luma stays within 15 %', () => {
    for (const id of ALL) expect(Math.abs(luma(gradeColor(gradeForMood(id), ...MID)) / luma(MID) - 1)).toBeLessThan(0.15)
  })

  it('easing from the neutral roam passes through, ends exactly on the target', () => {
    const to = gradeForMood('zoo.exhibit')
    expect(lerpGrade(IDENTITY_GRADE, to, 1)).toEqual({ ...to, lift: [...to.lift], gain: [...to.gain] })
    const half = lerpGrade(IDENTITY_GRADE, to, 0.5)
    expect(half.saturation).toBeCloseTo((1 + to.saturation) / 2)
    expect(half.shadow).toBe(to.shadow) // no colour to ease from a split of 0
  })

  it('each mood yields a distinct LUT (track P spec, P2)', () => {
    const luts = ALL.map((id) => Array.from(fillLut(gradeForMood(id), new Uint8Array(LUT_SIZE ** 3 * 4))).join(','))
    expect(new Set(luts).size).toBe(ALL.length)
    expect(LUT_SIZE).toBe(17) // odd: mid-grey falls on a texel
  })

  it('a mood change blends the LUT over 1.5 s, whatever the light ramp', () => {
    const pass = new GradePass()
    pass.set('reception.evening')
    expect(pass.current).toBe(IDENTITY_GRADE) // nothing jumps
    pass.update(GRADE_BLEND_S / 2)
    expect(pass.current.saturation).toBeCloseTo((1 + gradeForMood('reception.evening').saturation) / 2)
    pass.update(GRADE_BLEND_S / 2)
    expect(pass.current.saturation).toBe(gradeForMood('reception.evening').saturation)
    pass.dispose()
  })
})
