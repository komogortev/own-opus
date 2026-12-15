/**
 * The scale profile the game runs (owner 2026-12-03, "Wire it"): the grade picked in Settings → Time & scale. The
 * Playbox (system), Surface and Station modules build their layers from it when they mount, so a change applies the
 * next time a scene starts (leaving the game for Settings unmounts it). Calibration and tests keep `TOY` (the grade's own
 * distances and calendar, combination T1).
 */
import { TOY, profileFor, type ScaleProfile } from './profiles'
import { comboSelectable, combination, defaultComboFor, playedProfile } from './combinations'
import { timeSettings, type TimeSettings } from './timeSettings'

/**
 * The grade picked, played as its combination (`combinations.ts`, owner 2026-12-07): the one picked in Settings if the
 * grade offers it, else the grade's default (Toy: T2, D 5 with a 365-day year), with the Moon at the picked travel tier
 * (toy only). A grade without a profile plays Toy.
 */
export function activeProfileFor(s: TimeSettings): ScaleProfile {
  const v = s.get()
  const grade = profileFor(v.grade)?.available ? v.grade : TOY.grade
  const c = comboSelectable(grade, v.combo) ? combination(v.combo!) : defaultComboFor(grade)
  return c ? playedProfile(c, v.tier) : (profileFor(grade) ?? TOY)
}

export const activeProfile = (): ScaleProfile => activeProfileFor(timeSettings)

/** Loads what a profile's planets need before layers are built (the height maps of pseudo-real). */
export async function prepareProfile(p: ScaleProfile): Promise<ScaleProfile> {
  if (p.planets.some((x) => x.heightmap)) await (await import('./heightmaps')).loadHeightmaps()
  return p
}
