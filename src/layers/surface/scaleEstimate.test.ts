/**
 * What a realistic planet radius would cost with the S3b tile parameters (16 segments per tile,
 * leaf grid spacing ≈ the test planet's 0.78 m, split K = 3, collider radius 24 m). Selection only:
 * counts tiles and colliders for a focus standing on the surface; nothing is built.
 *
 * Bounds use the whole [R, R + maxHeight] shell for every tile (what S3b does). At real scale that
 * inflates small tiles' bounds by the planet's full relief, so the estimate is run for both the
 * full relief and a 100 m local relief (what per-tile height ranges would give).
 */
import { describe, expect, it } from 'vitest'
import { TileQuadtree } from '@/prefabs/planet/tiles/quadtree'
import { tileGridTriangles } from '@/prefabs/planet/tiles/tileBuffers'
import { SURFACE_TREE, WALK_ROUND_TREE } from './testPlanet'

function estimate(radius: number, maxHeight: number, leafSpacing = 0.78, colliderRadius = 24) {
  const segments = SURFACE_TREE.segments
  const maxLevel = Math.max(0, Math.round(Math.log2(((radius + maxHeight) * Math.PI) / 2 / segments / leafSpacing)))
  const tree = new TileQuadtree({ radius, maxHeight, maxLevel, segments })
  const d = { x: 0.3, y: 0.9, z: 0.2 }
  const l = Math.hypot(d.x, d.y, d.z)
  const r = radius + 1.8
  const focus = { x: (d.x / l) * r, y: (d.y / l) * r, z: (d.z / l) * r }
  const t0 = performance.now()
  const sel = tree.select(focus, () => true)
  const selectMs = performance.now() - t0
  const colliders = sel.leaves.filter((t) => tree.boundsDistance(t, focus) < colliderRadius).length
  return {
    radius,
    maxHeight,
    maxLevel,
    leafSpacing: +tree.spacing(maxLevel).toFixed(2),
    leaves: sel.leaves.length,
    triangles: sel.leaves.length * tileGridTriangles(segments),
    colliders,
    visited: sel.visited,
    selectMs: +selectMs.toFixed(1),
  }
}

describe('realistic-scale cost estimate (report)', () => {
  it('counts tiles and colliders from the test planet up to Earth radius', () => {
    const rows = [
      estimate(250, 8),
      estimate(SURFACE_TREE.radius, SURFACE_TREE.maxHeight), // planet-a, the S3c scene
      estimate(6_371_000, 8_848),
      estimate(6_371_000, 100),
      estimate(1_737_000, 100), // Moon radius
    ]
    for (const row of rows) console.info('[scale]', JSON.stringify(row))
    // The test planet's own numbers must match what the scene shows (same parameters).
    expect(rows[0].maxLevel).toBe(WALK_ROUND_TREE.maxLevel)
    expect(rows[1].maxLevel).toBe(SURFACE_TREE.maxLevel)
    expect(rows[2].maxLevel).toBeGreaterThan(15)
  }, 120_000)
})
