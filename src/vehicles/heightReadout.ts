/**
 * PLAN S4 H4.4 height cues (owner, after flying the descent: "nto sure of descend results, pocking the earth, whats
 * expected result? a shadow cast would help gauge the height. perhaps same orbit ui as station?"): her height over the
 * ground as the helm and the orbit view show it. The figure is `Ship.altitude`, her keel's height over the ground under
 * her (the one the cap and the approach limit read).
 */

/** Metres as the cues show them: whole metres below 1 km, tenths of a km below 100 km, whole km above. */
export function formatHeight(m: number): string {
  const h = Math.max(0, m)
  if (h < 1_000) return `${Math.round(h)} m`
  if (h < 100_000) return `${(h / 1_000).toFixed(1)} km`
  return `${Math.round(h / 1_000)} km`
}

/** The cue line: "Landed", or her height over the ground. */
export function heightLine(m: number, landed: boolean): string {
  return landed ? 'Landed' : `Height ${formatHeight(m)} over the ground`
}
