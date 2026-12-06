/**
 * The scale profile the game runs (owner 2026-12-03, "Wire it"): the grade picked in Settings → Time & scale. The
 * Playbox (system), Surface and Station modules build their layers from it when they mount, so a change applies the
 * next time a scene starts (leaving the game for Settings unmounts it). Calibration and tests keep the toy defaults.
 */
import { TOY, profileFor, type ScaleProfile } from './profiles'
import { timeSettings, type TimeSettings } from './timeSettings'

export function activeProfileFor(s: TimeSettings): ScaleProfile {
  const p = profileFor(s.get().grade)
  return p?.available ? p : TOY
}

export const activeProfile = (): ScaleProfile => activeProfileFor(timeSettings)

/** Loads what a profile's planets need before layers are built (the height maps of pseudo-real). */
export async function prepareProfile(p: ScaleProfile): Promise<ScaleProfile> {
  if (p.planets.some((x) => x.heightmap)) await (await import('./heightmaps')).loadHeightmaps()
  return p
}
