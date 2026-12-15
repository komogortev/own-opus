/**
 * The render reaches of the system layer, in system units (1 u = 250 m). One source for the layers that draw with them
 * and for the `reach` guard (`calibration/comboGuards.ts`).
 *
 * Until 2026-12-08 these were fixed numbers sized for toy (a 5e5 u starfield shell round the star, a 6e5 u window far
 * plane, a 1e7 u system far plane); at pseudo-real's real × 1/100 distances the home planet orbits at 6.1e6 u, outside
 * the shell, and the window pass clipped the Sun (UNIVERSE-TIMINGS §12). Now the starfield rides the camera and the far
 * planes come from the profile (`systemReach`); the old numbers stay as floors, so toy draws exactly as before.
 */
import { apoapsis, farthestGapM } from './distance'
import type { PlanetSpec } from './scale'

/** Radius of the background starfield shell, centred on the camera every draw (`SystemLayer.makeStarfield`). */
export const STARFIELD_SHELL_U = 5e5
/** Floor of the station window pass's far plane (`StationLayer`): the toy value, past the starfield's shell. */
export const WINDOW_FAR_U = 6e5
/** Floor of the system camera's far plane (orbit view, Playbox): the toy value. */
export const SYSTEM_FAR_U = 1e7
/** Headroom past the farthest thing a far plane must hold. */
const REACH_MARGIN = 1.1

/** The reaches a system layer draws with, system units. */
export interface SystemReach {
  /** Starfield shell radius round the camera. */
  shellU: number
  /** Window pass far plane (no log depth there: its near plane is 20 m; the far plane barely moves its depth precision). */
  windowFarU: number
  /** System camera far plane (log depth). */
  systemFarU: number
}

/** What a profile needs reached from its home planet, system units: the star's far limb, and the farthest other planet. */
export function reachNeeds(star: { radiusM: number }, planets: readonly PlanetSpec[], home: PlanetSpec, u: number): { starU: number; planetU: number } {
  const starU = (apoapsis(home) + star.radiusM) * u
  const planetU = Math.max(0, ...planets.filter((p) => p.id !== home.id).map((p) => farthestGapM(home, p) * u))
  return { starU, planetU }
}

/**
 * The layer's reaches for a system: the window pass reaches the star (the Sun in the windows), the system camera the
 * star and the farthest planet (orbit view), the toy numbers as floors. The starfield shell rides the camera, so it
 * needs no profile: only to sit inside both far planes.
 */
export function systemReach(star: { radiusM: number }, planets: readonly PlanetSpec[], home: PlanetSpec | undefined, u: number): SystemReach {
  if (!home) return { shellU: STARFIELD_SHELL_U, windowFarU: WINDOW_FAR_U, systemFarU: SYSTEM_FAR_U }
  const { starU, planetU } = reachNeeds(star, planets, home, u)
  return {
    shellU: STARFIELD_SHELL_U,
    windowFarU: Math.max(WINDOW_FAR_U, REACH_MARGIN * starU),
    systemFarU: Math.max(SYSTEM_FAR_U, REACH_MARGIN * Math.max(starU, planetU)),
  }
}

/**
 * Float32 spacing allowed in what the GPU gets, m `[proposal]`. Re-aimed 2026-12-08 (owner "ok, all approved", answering
 * the guard question "Re-aim + reach guard (Recommended)"): three.js builds each model-view matrix in doubles, so the GPU
 * sees camera-relative offsets; the largest one that matters is a body's centre seen from one radius up (2 R). Measured in
 * `layers/system/precision.measure.test.ts`; the guard: `calibration/comboGuards.ts`: 1 mm at P1's planet-b, where absolute coordinates would give 40 m.
 */
export const MAX_SYSTEM_ULP_M = 0.5
