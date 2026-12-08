/**
 * Field of view by aspect (mobile M0, `docs/plans/mobile-gap-2026-12-07.md`). three's `fov` is vertical, so a portrait
 * phone (375×812, aspect 0.46) at the station's 65° sees only ~33° across: a slit. Here the design fov is kept as the
 * fov of the SHORTER side: landscape (aspect ≥ 1) is unchanged, portrait derives the vertical fov that gives the design
 * fov across, capped at `PORTRAIT_MAX_VFOV` (past it the edges smear; a taller screen then narrows across a little).
 *
 * The design value lives on the camera as `userData.baseFov`: `fitCamera` sets aspect and fov from it on every
 * resize, and code that means to change the lens (calibration, a scene's own lens) calls `setBaseFov`, not `fov =`.
 * A camera never fitted keeps its own `fov` as the base on first fit.
 */

export const PORTRAIT_MAX_VFOV = 110

const RAD = Math.PI / 180

/** Vertical fov (deg) for a design fov and an aspect (width / height). */
export function verticalFovForAspect(baseDeg: number, aspect: number, maxDeg = PORTRAIT_MAX_VFOV): number {
  if (!(aspect > 0) || aspect >= 1) return baseDeg
  const v = (2 * Math.atan(Math.tan((baseDeg * RAD) / 2) / aspect)) / RAD
  return Math.min(v, Math.max(maxDeg, baseDeg))
}

/** Horizontal fov (deg) of a vertical fov at an aspect. */
export function horizontalFov(verticalDeg: number, aspect: number): number {
  return (2 * Math.atan(Math.tan((verticalDeg * RAD) / 2) * aspect)) / RAD
}

export interface FovCamera {
  fov: number
  aspect: number
  userData: Record<string, unknown>
  updateProjectionMatrix(): void
}

/** The camera's design fov (its `fov` until a base is set). */
export function baseFov(camera: FovCamera): number {
  const b = camera.userData.baseFov
  return typeof b === 'number' ? b : camera.fov
}

/** Sets aspect from a size and fov from the design fov, then the projection. */
export function fitCamera(camera: FovCamera, width: number, height: number): void {
  const base = baseFov(camera)
  camera.userData.baseFov = base
  camera.aspect = Math.max(1, width) / Math.max(1, height)
  camera.fov = verticalFovForAspect(base, camera.aspect)
  camera.updateProjectionMatrix()
}

/** Changes the design fov and refits at the camera's current aspect. */
export function setBaseFov(camera: FovCamera, deg: number): void {
  camera.userData.baseFov = deg
  camera.fov = verticalFovForAspect(deg, camera.aspect)
  camera.updateProjectionMatrix()
}
