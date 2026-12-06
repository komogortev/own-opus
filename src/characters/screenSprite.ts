/**
 * World markers drawn at a fixed size on screen (dialogue pass 2026-12-05; INBOX `c7e2a913` item 1: the name tag and
 * the talk bubble of a person at or behind the camera filled the screen). A sprite sized in metres grows without bound
 * as the camera nears it; with `sizeAttenuation: false` three draws it at `scale` × depth instead, a constant share of
 * the view (`scale.y / (2·tan(fov/2))` of its height), and one closer than `NEAR_HIDE_M` to the camera is hidden.
 */
import type { Sprite, Vector3 } from 'three'

/** A marker closer than this to the camera is hidden (inside or just behind his head in the dialog shot), m. */
export const NEAR_HIDE_M = 0.9

/** Sprite height for a share `frac` of the view's height at vertical field of view `fovDeg` (attenuation off). */
export const screenScale = (frac: number, fovDeg = 65): number => frac * 2 * Math.tan(((fovDeg / 2) * Math.PI) / 180)

/** The sprite's share of the view's height as three draws it from `cam` (0 when hidden or behind the camera). */
export function screenShare(s: Sprite, cam: { position: Vector3; fov: number; getWorldDirection(v: Vector3): Vector3 }): number {
  if (!s.visible) return 0
  const fwd = cam.getWorldDirection(s.position.clone())
  const depth = s.position.clone().sub(cam.position).dot(fwd)
  if (depth <= 0) return 0
  const h = 2 * Math.tan(((cam.fov / 2) * Math.PI) / 180)
  return (s.material.sizeAttenuation ? s.scale.y / depth : s.scale.y) / h
}

/** Hides `s` when it is within `NEAR_HIDE_M` of the camera at `cam`; no camera: leaves it. */
export function hideNear(s: Sprite, cam?: Vector3): void {
  if (cam && s.position.distanceTo(cam) < NEAR_HIDE_M) s.visible = false
}
