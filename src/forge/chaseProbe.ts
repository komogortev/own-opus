/**
 * Owner L51 (2026-12-06): the walk's chase camera must never show the outside of a wall it backs against. The game's
 * pawn (`CharacterPawn`, shared, unchanged) pulls the camera in along one ray and stops at a 0.4 m floor; a single
 * ray slips past a corner and the floor puts the camera behind a wall closer than 0.4 m. The bench passes the pawn a
 * fat probe (the centre ray and four rays offset by the radius across it, nearest hit wins: a sphere cast in outline)
 * and, when the probe holds the camera at the floor, moves the camera to his eye instead (first person, body hidden).
 * Three-free so it can move with the walk stack.
 */
export type V3 = { x: number; y: number; z: number }
export type Cast = (from: V3, dir: V3, max: number) => number

/** Radius (m) of the camera's swept outline [proposal]. */
export const PROBE_RADIUS = 0.25
/** The pawn's floor (CharacterPawn `Math.max(0.4, …)`): a camera held there may be behind the wall. */
export const CHASE_FLOOR = 0.4
/** Leave the eye view once the chase would sit this far out again (m): no flicker at the floor [proposal]. */
export const CHASE_BACK = 0.8
/** His eye above the pawn's look-at point (which is 0.8 m above the capsule centre), m [proposal]. */
export const EYE_ABOVE_TARGET = 0.05

/** Nearest hit of the centre ray and four rays offset by `radius` across `dir`. */
export function fatProbe(cast: Cast, radius = PROBE_RADIUS): Cast {
  return (from, dir, max) => {
    // a basis across dir: u from the axis dir is least aligned with, v = dir × u
    const ax = Math.abs(dir.x), ay = Math.abs(dir.y), az = Math.abs(dir.z)
    const a = ax <= ay && ax <= az ? { x: 1, y: 0, z: 0 } : ay <= az ? { x: 0, y: 1, z: 0 } : { x: 0, y: 0, z: 1 }
    let ux = dir.y * a.z - dir.z * a.y, uy = dir.z * a.x - dir.x * a.z, uz = dir.x * a.y - dir.y * a.x
    const ul = Math.hypot(ux, uy, uz) || 1
    ux /= ul; uy /= ul; uz /= ul
    const vx = dir.y * uz - dir.z * uy, vy = dir.z * ux - dir.x * uz, vz = dir.x * uy - dir.y * ux
    let best = cast(from, dir, max)
    for (const [s, t] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const o = { x: from.x + radius * (s * ux + t * vx), y: from.y + radius * (s * uy + t * vy), z: from.z + radius * (s * uz + t * vz) }
      best = Math.min(best, cast(o, dir, best))
    }
    return best
  }
}

/** Eye view or chase, with hysteresis: in at the floor, out once the probe allows CHASE_BACK again. */
export function eyeView(wasEye: boolean, clear: number): boolean {
  return wasEye ? clear < CHASE_BACK : clear <= CHASE_FLOOR + 1e-3
}
