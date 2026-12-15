/**
 * Where he is, seen from outside (owner 2026-12-05: "Zooming all the way to the character, but should be stopped by the
 * windows"). One station (owner 2026-12-05: "build from top to down … one continuous space station"): the exterior is
 * built in the decks' own frame from the one shape spec (`universe/stationShape.ts`), so his interior metres ARE the
 * exterior's: deck 0's floor at the origin, the decks inside the wide and narrow drums. (Q103's earlier placement in
 * the main drum is superseded.)
 *
 * And the hull stop: the orbit camera may come no closer to its target than the hull's outside along the line of
 * sight, plus `HULL_GAP_M`, so it never passes through a wall (the windows are on the wall).
 */
import type { Quaternion, Vector3 } from 'three'
import { DECK_DRUMS } from '@/universe/stationShape'

export const HULL_GAP_M = 3

/** The deck section's middle height, m (the orbit view's default centre). */
export const DECK_SECTION_MID_M = (DECK_DRUMS[0].y0 + DECK_DRUMS[DECK_DRUMS.length - 1].y1) / 2

/** His feet in interior metres → a point in the exterior's metres: the same frame. */
export function interiorToExterior([x, y, z]: readonly [number, number, number]): [number, number, number] {
  return [x, y, z]
}

/**
 * The nearest the camera may be to its target. `hullHit` is how far out from the target the line of sight leaves the
 * hull for the last time (null: the line meets no hull). Distances in any one unit; `gap` in the same unit.
 */
export function minCameraDistance(hullHit: number | null, gap: number, floor: number): number {
  return hullHit === null ? floor : Math.max(floor, hullHit + gap)
}

/** Clamps a wanted camera distance to the hull stop. */
export function clampToHull(wanted: number, hullHit: number | null, gap: number, floor: number): number {
  return Math.max(wanted, minCameraDistance(hullHit, gap, floor))
}

/** What he drives now in interior metres (`StationLayer.focusPoint`) → the orbit view's target in the layer's units. */
export function focusTarget(focusM: readonly [number, number, number], u: number, hullPosition: Vector3, hullQuaternion: Quaternion, out: Vector3): Vector3 {
  const [x, y, z] = interiorToExterior(focusM)
  return out.set(x, y, z).multiplyScalar(u).applyQuaternion(hullQuaternion).add(hullPosition)
}

/**
 * The orbit view stays on what he drives (owner 2026-12-13: "lock tab/outside view to whatever is driven atm"): the
 * target moves to `next`, the camera by the same step, so the drag's angle and the zoom hold.
 */
export function refocus(target: Vector3, cameraPosition: Vector3, next: Vector3): void {
  cameraPosition.add(next).sub(target)
  target.copy(next)
}
