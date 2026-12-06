/**
 * Movement feel shared by every level (owner, 2026-11-30: the player has the same base mechanics
 * everywhere). Defaults from the calibration targets (`docs/CALIBRATION.md`); the live tuning panel
 * writes the per-instance fields initialised from these.
 */
export const FEEL = {
  /** Mouse drag → view turn, rad per pixel, on foot and in flight. */
  lookRadPerPx: 0.003,
  /**
   * Shift on foot: jog × this = sprint. OWNER QUESTION (calibration char.sprint): real ≈ 7.5 m/s
   * (×1.5, recommended) or today's 12.5 m/s (×2.5). Left at the pre-calibration value.
   */
  runBoost: 2.5,
  /** Shift in flight (spectator). */
  flyBoost: 10,
  /** Mouse wheel: speed ratio per notch. */
  wheelStep: 1.25,
  /** Chase camera on foot: distance behind the body, m (≈ 4 m to the look-at point). */
  footCameraDistance: 3.8,
  /** Boarding: seconds to ease the camera from where it is to the chase seat. */
  boardEaseS: 0.5,
  /** Leaving the ship: the spectator keeps the ship's velocity, decaying with this time constant, s. */
  leaveCoastS: 3,
} as const

/**
 * Spectator speed in METRES per second, scaled by altitude above the nearest body like the ship
 * cap: 10 m/s at 100 m up, floor 1 m/s, ceiling 50 km/s. The mouse wheel multiplies it within
 * [wheelMin, wheelMax].
 */
export const SPECTATOR_M = { perSecond: 0.1, min: 1, max: 50_000, wheelMin: 0.05, wheelMax: 3 } as const

export function spectatorSpeedM(altitudeM: number): number {
  const v = SPECTATOR_M.perSecond * Math.max(0, altitudeM)
  return Math.min(SPECTATOR_M.max, Math.max(SPECTATOR_M.min, v))
}
