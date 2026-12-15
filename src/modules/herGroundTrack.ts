/**
 * Her ground track (owner 2026-12-14, with readouts R5: the Tern's own sinusoid on the planet, as the station's in the
 * orbit view, `layers/system/groundTrack.ts`): the point under her over her predicted lap (R5's `herPath`, the same
 * prediction and refresh), painted on the ground. Each point is turned back by the planet's spin at the moment she will
 * be there, so the line rides the turning ground: hung on the planet's group, it turns with it. Behind Z with R5.
 *
 * On the ground: at the surface radius under each point (the descent view's terrain where her body has one, else the
 * highest ground's sphere), lifted a hair that grows with the point's distance from her, the eye, so a far point stays
 * over the ground and a near one does not float. The helm's depth buffer is plain (near 20 m): its step grows as z²,
 * ~1.6 m at the pseudo-real horizon (22.9 km) against a 22.9 m lift; a linear lift loses past ~335 km (a bigger
 * profile would want z²). The system scene's mesh sits up to 10.5 m over the true ground on pseudo-real: a narrow
 * valley near her can break the line for a step [known limit]. Drawn with the system pass: below `ENTER_AT_M` the near ground's tiles draw over
 * it [known limit].
 */
import { Vector3 } from 'three'
import type { Path } from '@/vehicles/orbitPredict'
import { PATH_SAMPLES } from '@/vehicles/orbitPredict'
import { planetSpinAngle } from '@/universe/station'

/** The lift over the ground: at least `minM`, else `perM` × the point's distance from her (≈ 0.9 px at 60° FOV) [proposal]. */
export const LIFT = { minM: 1, perM: 1e-3 }

const _Y = new Vector3(0, 1, 0)
const _d = new Vector3()
const _her = new Vector3()

/**
 * The track's points into `out` (planet body frame, m: the planet's group's local axes), one per path point; returns how
 * many. `path` from time `t0` (point k at t0 + k · lapS / PATH_SAMPLES, as `predictPath` and `carriedPath` sample it);
 * `ground(dir)` the surface radius along a body-frame unit direction.
 */
export function groundTrackPoints(path: Path, t0: number, planet: Parameters<typeof planetSpinAngle>[0], ground: (dir: Vector3) => number, out: Float32Array): number {
  const pts = path.points
  const n = Math.min(pts.length, out.length / 3)
  if (n === 0) return 0
  _her.copy(pts[0]!).applyAxisAngle(_Y, -planetSpinAngle(planet, t0)) // her place now, in the body frame
  for (let k = 0; k < n; k++) {
    const t = t0 + (k * path.lapS) / PATH_SAMPLES
    _d.copy(pts[k]!).normalize().applyAxisAngle(_Y, -planetSpinAngle(planet, t))
    const r = ground(_d)
    _d.multiplyScalar(r)
    const lift = Math.max(LIFT.minM, LIFT.perM * _d.distanceTo(_her))
    _d.normalize().multiplyScalar(r + lift)
    out[k * 3] = _d.x
    out[k * 3 + 1] = _d.y
    out[k * 3 + 2] = _d.z
  }
  return n
}

/** The ground under a body's point: the descent view's terrain for her body, else the sphere over its highest ground. */
export function trackGround(planet: { id: string; radiusM: number; relief: number }, view: { planetId: string; surface: { desc: { surfaceRadiusAt(d: Vector3): number } } } | undefined): (dir: Vector3) => number {
  if (view && view.planetId === planet.id) return (d) => view.surface.desc.surfaceRadiusAt(d)
  const top = planet.radiusM * (1 + planet.relief * 1.1) // as the orbit view's station track (`groundTrack.ts`)
  return () => top
}
