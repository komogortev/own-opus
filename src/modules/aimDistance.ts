/**
 * The distance under the aim point (readouts R3, `docs/research/flight-readouts.md` §3 item 5, A3 after No Man's Sky's
 * visor; owner 2026-12-14: "start R3"). The aim is the screen centre of the helm's chase camera; the figure is how far
 * along that ray the first surface lies: the station's meshes, or her planet's ground (the descriptor's surface, the
 * one her landing obeys), whichever is nearer; ∞ for sky. Her own hull is left out: the chase camera looks over her.
 */
import { Raycaster, Vector3, type Object3D } from 'three'

export interface GroundShape {
  /** Surface radius along a direction (any length), m: `PlanetDescriptor.surfaceRadiusAt`. */
  surfaceRadiusAt(direction: Vector3): number
  /** No point of the surface lies beyond this radius, m (radius + maxHeight). */
  maxRadius: number
}

/** Marching: a step is this share of the height over the ground (safe for slopes under ~65°), at least `MIN_STEP`. */
const STEP_SHARE = 0.4
const MIN_STEP = 0.25
const MAX_STEPS = 20_000

const _p = new Vector3()

/**
 * The first point of the ground along `origin + s·dir` (planet-body metres, `dir` unit), s in m; Infinity if the ray
 * misses. Marches inside the sphere of `maxRadius`, then bisects to 1 mm.
 */
export function groundHit(origin: Vector3, dir: Vector3, g: GroundShape): number {
  const b = origin.dot(dir)
  const c = origin.lengthSq() - g.maxRadius * g.maxRadius
  const disc = b * b - c
  if (disc < 0) return Infinity
  const root = Math.sqrt(disc)
  const s1 = -b + root
  if (s1 < 0) return Infinity
  let s = Math.max(0, -b - root)
  const h = (t: number) => {
    _p.copy(origin).addScaledVector(dir, t)
    return _p.length() - g.surfaceRadiusAt(_p)
  }
  let prev = s
  let f = h(s)
  if (f <= 0) return s // the eye under the ground
  for (let i = 0; i < MAX_STEPS && s <= s1; i++) {
    prev = s
    s += Math.max(MIN_STEP, STEP_SHARE * f)
    f = h(s)
    if (f <= 0) {
      let lo = prev
      let hi = s
      while (hi - lo > 1e-3) {
        const mid = (lo + hi) / 2
        if (h(mid) > 0) lo = mid
        else hi = mid
      }
      return hi
    }
  }
  return Infinity
}

const ray = new Raycaster()

/**
 * The nearest visible mesh along the ray in `roots` (the scene's metres), skipping `skip` and everything under it; m,
 * or Infinity.
 */
export function meshHit(origin: Vector3, dir: Vector3, roots: readonly Object3D[], skip: readonly (Object3D | undefined)[], far = Infinity): number {
  ray.set(origin, dir)
  ray.far = far
  for (const h of ray.intersectObjects(roots as Object3D[], true)) {
    const o = h.object as Object3D & { isMesh?: boolean }
    if (!o.isMesh) continue
    let seen = true
    for (let a: Object3D | null = o; a; a = a.parent) {
      if (!a.visible || skip.includes(a)) {
        seen = false
        break
      }
    }
    if (seen) return h.distance
  }
  return Infinity
}

/** The astronomical unit, m (IAU 2012). */
export const AU_M = 149_597_870_700

/** "340 m", "1.2 km", "64 km", "1.50 million km", "1.00 AU", "∞". */
export function formatDistance(m: number): string {
  if (!Number.isFinite(m)) return '∞'
  if (m < 1000) return `${Math.round(m)} m`
  if (m < 100_000) return `${(m / 1000).toFixed(1)} km`
  if (m < 1e9) return `${Math.round(m / 1000)} km`
  if (m < 0.1 * AU_M) return `${(m / 1e9).toFixed(2)} million km` // the Sun on pseudo-real (0.01 AU)
  return `${(m / AU_M).toFixed(2)} AU` // the Sun on a real-distance grade (owner: "Why is Sun not targetable?")
}
