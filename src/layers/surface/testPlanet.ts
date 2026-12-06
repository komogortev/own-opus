/**
 * Surface planets. The scene builds **planet-a** from the one scale source (`src/universe/scale.ts`,
 * S3c): the same metre spec the system layer converts, so both layers hold the same planet.
 *
 * `WALK_ROUND_*` is the S3b test planet (R 250 m), kept only as a FIXTURE for the mechanism tests
 * that walk all the way round (12.6 km round planet-a would cost ~8× the steps for the same check).
 */
import type { PlanetParams } from '@/prefabs/planet/types'
import type { QuadtreeParams } from '@/prefabs/planet/tiles/quadtree'
import { PLANET_A, planetParams, surfaceTree, type PlanetSpec } from '@/universe/scale'

/** The planet the surface scene walks by default. */
export const SURFACE_SPEC: PlanetSpec = PLANET_A
export const SURFACE_SEED = SURFACE_SPEC.seed
/** planet-a in metres (unitsPerMetre 1): R 2,000 m, g 9.81, relief 60 m. */
export const SURFACE_PLANET: PlanetParams = planetParams(SURFACE_SPEC, 1)
/** R 2 km: 8 levels, leaf tiles ≈ 12.6 m, grid spacing ≈ 0.79 m. */
export const SURFACE_TREE: QuadtreeParams = surfaceTree(SURFACE_SPEC)

/** S3b fixture: seed 4, temperate palette, 57 % land at this terrain setting. */
export const WALK_ROUND_SEED = 4

export const WALK_ROUND_PLANET: PlanetParams = {
  radius: 250,
  surfaceGravity: 9.81,
  terrain: { maxHeight: 8, frequency: 1.2, octaves: 5 },
}

/** Quadtree for the fixture: leaf tiles ≈ 12.5 m, grid spacing ≈ 0.78 m. */
export const WALK_ROUND_TREE: QuadtreeParams = {
  radius: WALK_ROUND_PLANET.radius,
  maxHeight: WALK_ROUND_PLANET.terrain!.maxHeight!,
  maxLevel: 5,
  segments: 16,
}

export { skirtDepthFor } from '@/prefabs/planet/tiles/tileBuffers'

/**
 * A spawn direction on land: of 4,000 evenly spread directions, the one nearest `near` whose
 * height is between 25 % and 50 % of maxHeight (a hillside with a view, not a peak or the sea).
 */
export function landSpawn(
  desc: { heightAt(d: { x: number; y: number; z: number }): number; maxHeight: number },
  near = { x: 0.3, y: 0.9, z: 0.2 },
): { x: number; y: number; z: number } {
  const n = 4000
  const nl = Math.hypot(near.x, near.y, near.z)
  let best = { x: near.x / nl, y: near.y / nl, z: near.z / nl }
  let bestDot = -2
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n
    const r = Math.sqrt(1 - y * y)
    const a = i * Math.PI * (3 - Math.sqrt(5))
    const d = { x: Math.cos(a) * r, y, z: Math.sin(a) * r }
    const h = desc.heightAt(d) / desc.maxHeight
    if (h < 0.25 || h > 0.5) continue
    const dot = (d.x * near.x + d.y * near.y + d.z * near.z) / nl
    if (dot > bestDot) {
      bestDot = dot
      best = d
    }
  }
  return best
}
