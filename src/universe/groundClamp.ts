/**
 * Chase cameras over the ground (owner 2026-12-14: "I should not be seeing through the plenitude. Also, don't allow
 * camera to hop inside the sphere"): the boom from the camera's anchor (the walker's head, the Tern's centre) is
 * pulled in until the camera stands `CAMERA_GROUND_M` over the ground under it.
 */
import { Vector3 } from 'three'

/** The least height a chase camera keeps over the ground under it, m [proposal]: the walker's own (`SurfacePawn`). */
export const CAMERA_GROUND_M = 0.6

const _d = new Vector3()
const _p = new Vector3()

/**
 * `cam` pulled in along the boom from `anchor` to the first point where the ground comes within `margin` of it (into
 * `out`, default `cam`): the boom walked out from the anchor in `SCAN` steps to the first point under `margin`, then
 * bisected back to that crossing (20 halvings), so the camera never stands beyond a rise with ground between it and
 * the anchor. `height`: a point's clearance over the ground, m. Returns the share of the boom kept (1: untouched). An
 * anchor itself under `margin` keeps no boom (the camera at the anchor).
 */
export function boomOverGround(anchor: Vector3, cam: Vector3, height: (p: Vector3) => number, margin = CAMERA_GROUND_M, out = cam): number {
  const d = _d.subVectors(cam, anchor)
  if (height(anchor) < margin) {
    out.copy(anchor)
    return 0
  }
  let lo = 0
  let hi = 1
  let blocked = false
  for (let k = 1; k <= SCAN; k++) {
    const u = k / SCAN
    if (height(_p.copy(anchor).addScaledVector(d, u)) < margin) {
      hi = u
      blocked = true
      break
    }
    lo = u
  }
  if (!blocked) {
    if (out !== cam) out.copy(cam)
    return 1
  }
  for (let k = 0; k < 20; k++) {
    const m = (lo + hi) / 2
    if (height(_p.copy(anchor).addScaledVector(d, m)) >= margin) lo = m
    else hi = m
  }
  out.copy(anchor).addScaledVector(d, lo)
  return lo
}

/** Steps the boom is walked out in (`boomOverGround`): a rise narrower than a step can still be missed. */
const SCAN = 32
