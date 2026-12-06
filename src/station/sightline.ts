/**
 * Sightline check (SCENARIO §4b layout constraint: "the gate must be seen from the common floor").
 * Samples standing eye points on a volume's floor and casts a ray from each to the target through the
 * station's Rapier interior world (walls, hull, railings, props, stairs). A point inside an obstacle
 * is skipped; a point "sees" the target when the ray reaches it unblocked.
 */
import { Vector3 } from 'three'
import { SECTOR, deckFloorY } from './sectorLayout'
import type { StationPhysics } from './StationPhysics'
import type { LogicalVolume } from './venues'

export interface SightlineResult {
  /** Eye points sampled (outside obstacles). */
  points: number
  /** Points that see the target. */
  seeing: number
  fraction: number
  /** Nearest point that sees it, m (null if none). */
  nearestM: number | null
  /** Eye points that do not see it, with where the ray stopped (the outliers to look at). */
  misses: { x: number; z: number; hit: [number, number, number] }[]
}

export const EYE_M = 1.7

export function sightline(physics: StationPhysics, from: LogicalVolume, target: [number, number, number], step = 4): SightlineResult {
  const t = new Vector3(...target)
  const p = new Vector3()
  const dir = new Vector3()
  const y = deckFloorY(from.deck) + EYE_M
  let points = 0
  let seeing = 0
  let nearest = Infinity
  const misses: SightlineResult['misses'] = []
  // One lattice over the zones' bounds (v3.2: a pavilion's zones are 1 m row strips, too thin to sample one by one).
  const bx0 = Math.min(...from.zones.map((r) => r.x0))
  const bx1 = Math.max(...from.zones.map((r) => r.x1))
  const bz0 = Math.min(...from.zones.map((r) => r.z0))
  const bz1 = Math.max(...from.zones.map((r) => r.z1))
  const inZones = (x: number, z: number) => from.zones.some((r) => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1)
  {
    for (let x = bx0 + step / 2; x < bx1; x += step) {
      for (let z = bz0 + step / 2; z < bz1; z += step) {
        if (!inZones(x, z)) continue
        p.set(x, y, z)
        // Inside an obstacle: a tiny cast reports a hit at 0.
        if (physics.castDistance(p, { x: 0, y: -1, z: 0 }, 0.01) < 0.01 && physics.castDistance(p, { x: 0, y: 1, z: 0 }, 0.01) < 0.01) continue
        points++
        dir.subVectors(t, p)
        const d = dir.length()
        if (d < 1e-6) continue
        dir.divideScalar(d)
        const hit = physics.castDistance(p, dir, d, undefined, true)
        if (hit >= d - 0.05) {
          seeing++
          nearest = Math.min(nearest, d)
        } else misses.push({ x, z, hit: [p.x + dir.x * hit, p.y + dir.y * hit, p.z + dir.z * hit] })
      }
    }
  }
  return { points, seeing, fraction: points ? seeing / points : 0, nearestM: Number.isFinite(nearest) ? nearest : null, misses }
}

// ─── The zoo view (owner 2026-12-01: the public watches him DOWN from the deck 3 gallery) ────────

export interface ViewResult {
  eyes: number
  targets: number
  /** Mean over eye points of the fraction of targets each one sees. */
  meanFraction: number
  /** The worst eye point's fraction (the outlier a visitor might stand at). */
  minFraction: number
  /** Targets seen from at least one eye point. */
  union: number
}

/**
 * Standing eye points along the deck 3 atrium screen, `back` m behind its outer face, every `step` m
 * along each of the four sides (corners left out: the screen corner is 0.05 m of glass).
 */
export function galleryEyes(back = 0.4, step = 2): Vector3[] {
  const a = SECTOR.atriumHalf
  const r = a + 0.05 + back
  const y = deckFloorY(3) + EYE_M
  const out: Vector3[] = []
  for (let s = -a + step / 2; s < a; s += step) out.push(new Vector3(s, y, -r), new Vector3(s, y, r), new Vector3(-r, y, s), new Vector3(r, y, s))
  return out
}

/** Sample points on the deck 1 floor under the atrium (10 cm up: his feet; if they show, he does). */
export function hallFloorTargets(step = 1, lift = 0.1): Vector3[] {
  const a = SECTOR.atriumHalf
  const out: Vector3[] = []
  for (let x = -a + step / 2; x < a; x += step) for (let z = -a + step / 2; z < a; z += step) out.push(new Vector3(x, deckFloorY(1) + lift, z))
  return out
}

/** Which targets each eye point sees through the interior world (glass is see-through). */
export function viewFrom(physics: StationPhysics, eyes: readonly Vector3[], targets: readonly Vector3[]): ViewResult {
  const dir = new Vector3()
  const seenBy = new Uint16Array(targets.length)
  const fr: number[] = []
  for (const e of eyes) {
    let n = 0
    for (let i = 0; i < targets.length; i++) {
      dir.subVectors(targets[i], e)
      const d = dir.length()
      dir.divideScalar(d)
      if (physics.castDistance(e, dir, d, undefined, true) >= d - 0.05) {
        n++
        seenBy[i]++
      }
    }
    fr.push(n / targets.length)
  }
  return {
    eyes: eyes.length,
    targets: targets.length,
    meanFraction: fr.reduce((s, f) => s + f, 0) / Math.max(1, fr.length),
    minFraction: fr.length ? Math.min(...fr) : 0,
    union: seenBy.reduce((s, c) => s + (c > 0 ? 1 : 0), 0) / Math.max(1, targets.length),
  }
}
