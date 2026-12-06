/**
 * S3b tile quadtree: cracks and pops, each with its known positive first (morph disabled must fail).
 * S3c: the all-foci crack scan runs on the S3b fixture (R 250 m; the scan is quadratic in leaves and
 * takes ~4 min per pass at R 2 km). Skirt depth and pop are scale-dependent and run on both the
 * fixture and planet-a (R 2 km, 60 m relief).
 */
import { describe, expect, it } from 'vitest'
import { generatePlanet } from '../generatePlanet'
import { SURFACE_PLANET, SURFACE_SEED, SURFACE_TREE as PLANET_A_TREE, WALK_ROUND_PLANET, WALK_ROUND_SEED, WALK_ROUND_TREE as SURFACE_TREE, landSpawn } from '@/layers/surface/testPlanet'
import type { PlanetDescriptor } from '../types'
import type { QuadtreeParams } from './quadtree'
import { TileQuadtree } from './quadtree'
import { crackReport, renderedRadius, SyncTiles, type V3 } from './testkit'
import { childrenOf, latticeDir, faceFrame, tileAt, tileKey, parentOf } from './tileGeometry'
import { buildTileBuffersFor } from './tileBuffers'

const desc = generatePlanet(WALK_ROUND_SEED, WALK_ROUND_PLANET)
const planetA = generatePlanet(SURFACE_SEED, SURFACE_PLANET)

function focusAt(dirIn: V3, above = 1.8, d0: PlanetDescriptor = desc): V3 {
  const l = Math.hypot(dirIn.x, dirIn.y, dirIn.z)
  const d = { x: dirIn.x / l, y: dirIn.y / l, z: dirIn.z / l }
  const r = d0.surfaceRadiusAt(d) + above
  return { x: d.x * r, y: d.y * r, z: d.z * r }
}

const FOCI: V3[] = [
  focusAt({ x: 0.3, y: 0.9, z: 0.2 }),
  focusAt({ x: 1, y: 1, z: 1 }), // a cube corner: three faces meet
  focusAt({ x: 1, y: 0.02, z: 0.5 }), // near a cube edge
  focusAt({ x: -0.2, y: -0.4, z: -1 }),
]

describe('tile addressing', () => {
  it('shared lattice points are bit-identical across levels and across a cube edge', () => {
    const f0 = faceFrame(0)
    const a = latticeDir(f0, 3, 5, 16, [0, 0, 0])
    const b = latticeDir(f0, 6, 10, 32, [0, 0, 0]) // the same point one level finer
    expect(b).toEqual(a)
    // Face 0 (+x) edge u = +1 is face 2 (+y)'s edge v = ... : compare via positions.
    const onEdge = latticeDir(f0, 16, 7, 16, [0, 0, 0])
    const t = tileAt({ x: onEdge[0], y: onEdge[1], z: onEdge[2] }, 0)
    expect([0, 2]).toContain(t.face)
  })

  it('tileAt inverts the lattice: a tile centre maps back to its own tile', () => {
    for (const t of [{ face: 3, level: 4, ix: 5, iy: 11 }, { face: 5, level: 2, ix: 0, iy: 3 }]) {
      const d = latticeDir(faceFrame(t.face), t.ix * 2 + 1, t.iy * 2 + 1, 2 * 2 ** t.level, [0, 0, 0])
      expect(tileAt({ x: d[0], y: d[1], z: d[2] }, t.level)).toEqual(t)
      expect(childrenOf(t).map((c) => parentOf(c))).toEqual([t, t, t, t])
    }
  })

  it('a fully morphed child equals its parent at the shared lattice points', () => {
    const parent = { face: 1, level: 3, ix: 2, iy: 5 }
    const N = SURFACE_TREE.segments
    const pb = buildTileBuffersFor(desc, parent, N, 0)
    const child = childrenOf(parent)[3] // ix+1, iy+1: covers parent cells i,j ∈ [N/2, N]
    const cb = buildTileBuffersFor(desc, child, N, 0)
    let maxErr = 0
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        if (i % 2 || j % 2) continue
        const pi = N / 2 + i / 2
        const pj = N / 2 + j / 2
        const pv = pj * (N + 1) + pi
        const cv = j * (N + 1) + i
        for (let a = 0; a < 3; a++) {
          maxErr = Math.max(maxErr, Math.abs(cb.centre[a] + cb.morphPositions[cv * 3 + a] - (pb.centre[a] + pb.positions[pv * 3 + a])))
          maxErr = Math.max(maxErr, Math.abs(cb.morphNormals[cv * 3 + a] - pb.normals[pv * 3 + a]))
        }
      }
    expect(maxErr).toBeLessThan(1e-4)
  })
})

describe('crack check (tile edges of different levels)', () => {
  const tree = new TileQuadtree(SURFACE_TREE)
  const sync = new SyncTiles(desc, tree)

  it('KNOWN POSITIVE: with geomorph disabled, T-junctions leave gaps', () => {
    let worst = 0
    let mixed = 0
    for (const f of FOCI) {
      const sel = sync.select(f)
      const r = crackReport(sel.leaves.map((t) => sync.get(t)), tree, f, false)
      worst = Math.max(worst, r.maxGap)
      mixed += r.mixedLevelEdges
    }
    console.info('[crack known positive] morph off: max gap', worst.toFixed(4), 'm; tiles on a level boundary', mixed)
    expect(mixed).toBeGreaterThan(0)
    expect(worst).toBeGreaterThan(0.01)
  })

  it('with geomorph, every edge vertex lies on a neighbour edge (gap < 1 mm) at 4 foci incl. a cube corner', () => {
    for (const f of FOCI) {
      const sel = sync.select(f)
      const levels = new Set(sel.leaves.map((t) => t.level))
      const r = crackReport(sel.leaves.map((t) => sync.get(t)), tree, f, true)
      console.info('[crack]', `leaves ${sel.leaves.length} levels ${[...levels].sort().join(',')}`, `vertices ${r.vertices}`, `max gap ${r.maxGap.toExponential(2)} m`)
      expect(levels.size).toBeGreaterThan(3)
      expect(r.maxGap).toBeLessThan(1e-3)
    }
  })
})

interface ScaleCase {
  name: string
  desc: PlanetDescriptor
  tree: QuadtreeParams
  /** Pop walk start; on land, so level changes move real relief (over the sea the surface is flat). */
  start: V3
}

const CASES: ScaleCase[] = [
  { name: 'S3b fixture R 250 m', desc, tree: SURFACE_TREE, start: { x: 0.2, y: 0.95, z: 0.1 } },
  { name: 'planet-a R 2 km', desc: planetA, tree: PLANET_A_TREE, start: landSpawn(planetA) },
]

for (const c of CASES) {
  describe(`skirts (${c.name})`, () => {
    it('skirts (4 grid cells deep) hang deeper than the worst morph-off gap', () => {
      // A residual gap can only appear while a neighbour's build is pending; the skirt must cover it.
      const tree = new TileQuadtree(c.tree)
      const sync = new SyncTiles(c.desc, tree)
      const f = focusAt(c.start, 1.8, c.desc)
      const sel = sync.select(f)
      const r = crackReport(sel.leaves.map((t) => sync.get(t)), tree, f, false)
      const shallowest = Math.min(...sel.leaves.map((t) => sync.skirtDepth(t.level)))
      console.info(`[skirt ${c.name}] shallowest skirt`, shallowest.toFixed(3), 'm vs morph-off gap', r.maxGap.toFixed(3), 'm')
      expect(r.maxGap).toBeGreaterThan(0) // known positive: there is a gap to cover
      expect(shallowest).toBeGreaterThan(r.maxGap)
    }, 300_000)
  })

  describe(`pop check (${c.name}, rendered surface along a walk)`, () => {
    // Walk 120 m along a great circle in 0.25 m steps; probe the rendered radius at fixed directions
    // ahead of and beside the path (15 m either side). A level change without geomorph shows as a
    // jump in one step.
    function maxStepJump(morph: boolean): { jump: number; levelChanges: number } {
      const tree = new TileQuadtree(c.tree)
      const sync = new SyncTiles(c.desc, tree)
      const l = Math.hypot(c.start.x, c.start.y, c.start.z)
      const d0 = [c.start.x / l, c.start.y / l, c.start.z / l]
      const rot = (v: number[], a: number) => {
        const co = Math.cos(a)
        const si = Math.sin(a)
        return [v[0] * co - v[1] * si, v[0] * si + v[1] * co, v[2]]
      }
      const R = c.tree.radius
      const side = 15 / R
      const probes: V3[] = []
      for (let k = 0; k < 60; k++) {
        const along = (k / 60) * (140 / R)
        for (const off of [-side, 0, side]) {
          const p = rot(d0, along)
          probes.push({ x: p[0], y: p[1], z: p[2] + off })
        }
      }
      let prev: number[] | null = null
      let jump = 0
      let levelChanges = 0
      let prevKeys = ''
      for (let st = 0; st <= 480; st++) {
        const p = rot(d0, (st * 0.25) / R)
        const f = focusAt({ x: p[0], y: p[1], z: p[2] }, 1.8, c.desc)
        const sel = sync.select(f)
        const leaves = new Map(sel.leaves.map((t) => [tileKey(t), sync.get(t)]))
        const keys = [...leaves.keys()].sort().join('|')
        if (prevKeys && keys !== prevKeys) levelChanges++
        prevKeys = keys
        const radii = probes.map((q) => renderedRadius(q, leaves, tree, f, morph))
        if (prev) for (let i = 0; i < radii.length; i++) jump = Math.max(jump, Math.abs(radii[i] - prev[i]))
        prev = radii
      }
      return { jump, levelChanges }
    }

    // The off/on pair runs once; the known positive is asserted first.
    let off: { jump: number; levelChanges: number }
    it('KNOWN POSITIVE: without geomorph a level change pops the surface', () => {
      off = maxStepJump(false)
      console.info(`[pop known positive ${c.name}] morph off: worst one-step jump`, off.jump.toFixed(4), 'm over', off.levelChanges, 'selection changes')
      expect(off.levelChanges).toBeGreaterThan(5)
      // Measured 1.1 cm on the fixture and 1.4 mm on planet-a (its relief has km wavelengths, so it is
      // smoother at leaf scale); the check is that it is clearly non-zero (float noise is ~1e-5 m).
      expect(off.jump).toBeGreaterThan(0.001)
    }, 120_000)

    it('with geomorph the worst one-step change (0.25 m of walking) is < 1/20 of the morph-off pop', () => {
      const r = maxStepJump(true)
      console.info(`[pop ${c.name}] morph on: worst one-step jump`, r.jump.toFixed(4), 'm over', r.levelChanges, 'selection changes')
      expect(r.jump).toBeLessThan(off.jump / 20)
    }, 120_000)
  })
}
