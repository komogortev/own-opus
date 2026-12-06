/**
 * R3 fix 6: the Concert's 'confirm' mood was tuned before the T2 key light, which follows the sun's intensity
 * (`station/stationShadow.ts`, tie), so it came out brighter than tuned. Measured in the browser pane on 2026-12-04
 * (branch slice/r3-play-fixes, Concert started from the debug handle, player at the stage start (2, 6.82, 16.5),
 * default chase camera looking over the seated house; mean Rec. 709 luma of the WebGL frame, 0–255, every 4th pixel,
 * 3 frames averaged). The confirm mood's fill values are absolute, so "before the key light" = the key held at 0.
 */
import { describe, expect, it } from 'vitest'
import { CONFIRM_SUN, moodValues, type MoodValues } from './episodeMood'

/** Pre-key-light target: confirm with the key held at 0. */
const PRE_KEY_LUMA = 61.31
/** Confirm with the key on, by the confirm sun (the key = 1.3 × sun / 1.4). */
const MEASURED: readonly [sun: number, luma: number][] = [
  [0.3, 57.44],
  [0.4, 59.5],
  [0.45, 60.5],
  [0.5, 61.49],
  [0.6, 63.37],
  [0.9, 68.6],
]

/** Luma at a confirm sun, linear between the measured points. */
function lumaAt(sun: number): number {
  for (let i = 1; i < MEASURED.length; i++) {
    const [s0, l0] = MEASURED[i - 1]!
    const [s1, l1] = MEASURED[i]!
    if (sun <= s1) return l0 + ((l1 - l0) * (sun - s0)) / (s1 - s0)
  }
  return MEASURED[MEASURED.length - 1]![1]
}

const street: MoodValues = { sky: 0, ground: 0, hemi: 0.65, ambient: 0.16, sun: 1.4, sunColor: 0xfff1d0, spot: 0, spotColor: 0xffffff, fogNear: 1e6, fogFar: 2e6, haze: 0 }

describe("the Concert's confirm mood after the key light (R3 fix 6)", () => {
  it('reads within 1 % of its pre-key-light luminance (the old sun 0.9 read 68.6, +12 %)', () => {
    const sun = moodValues('concert.confirm', street).sun
    expect(sun).toBe(CONFIRM_SUN)
    expect(Math.abs(lumaAt(sun) - PRE_KEY_LUMA) / PRE_KEY_LUMA).toBeLessThan(0.01)
  })

  it('stays the brightest Concert mood (the house warms back up)', () => {
    const v = (id: 'concert.house' | 'concert.defy' | 'concert.confirm') => moodValues(id, street)
    expect(v('concert.confirm').sun).toBeGreaterThan(v('concert.house').sun)
    expect(v('concert.confirm').hemi).toBeGreaterThan(v('concert.defy').hemi)
  })
})

describe('the confirm ending and the Zoo read as different evenings (polish pass P4)', () => {
  const warmth = (hex: number) => ((hex >> 16) & 255) - (hex & 255) // red minus blue
  const zoo = moodValues('zoo.exhibit', street)
  const confirm = moodValues('concert.confirm', street)

  it('the light on him: amber at the confirm, cool white at the Zoo', () => {
    expect(warmth(confirm.spotColor)).toBeGreaterThan(60)
    expect(warmth(zoo.spotColor)).toBeLessThan(0)
  })

  it('the haze: warm and closer at the confirm, grey and farther at the Zoo', () => {
    expect(warmth(confirm.haze)).toBeGreaterThan(20)
    expect(warmth(zoo.haze)).toBeLessThanOrEqual(0)
    expect(confirm.fogFar).toBeLessThan(zoo.fogFar * 0.8)
  })

  it('the sun is warm too (it was the street white)', () => {
    expect(warmth(confirm.sunColor)).toBeGreaterThan(60)
  })
})

