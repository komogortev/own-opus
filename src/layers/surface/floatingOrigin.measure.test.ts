/**
 * PLAN S4 slice H4.1 exit test (`docs/plans/s4-handover.md` §2; owner 2026-12-12: "H4.1 first", mark "RMS ≤ 0.1 mm"):
 * jitter at the largest coordinate Rapier holds, with the floating origin on.
 *
 * Fixture: a flat trimesh patch (the tile collider path, `addTileCollider`) on the tangent plane at the north pole,
 * 0.5 m above the sea ball so only the patch carries him. The whole radius sits on one axis, so the float32 spacing is
 * the worst for that radius (7.8 mm at pseudo-real Earth, 63.78 km: the largest landable radius).
 *
 * Two figures, because measuring split them (2026-12-12):
 *  - **Ground jitter (the gate)**: what float32 does to the ground the walker and the hull touch. A ray is cast straight
 *    down from points on the ideal 5 m/s walk line (doubles) each step; jitter = RMS of the hit point's second
 *    difference. The ideal is ≈ 0, so what remains is precision. Pass ≤ 0.1 mm.
 *  - **Walker jitter (gated too, owner 2026-12-12: "Gate on walker too")**: the same second difference of his own path,
 *    ≤ 0.1 mm. Its floor was the character controller holding its 2 cm skin only to within a few mm on grounded steps
 *    (single-step radial pops, ≈ 1 mm RMS on toy planet-b, no origin involved); `KccWalker`'s skin settle removes it
 *    (`SKIN_SETTLE_M`). Known positive: the settle off, the pops are back and fail the gate.
 *
 * The rebase limit is cut to 20 m so every walk crosses several rebases.
 * Known positive, run first: with the origin pinned at the centre, pseudo-real Earth's ground jitter fails the mark
 * (measured 0.57 mm RMS, 3.9 mm max).
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Matrix4, Object3D, PerspectiveCamera, Vector3 } from 'three'
import type { PlanetDescriptor } from '@/prefabs/planet/types'
import type { TileBuffers } from '@/prefabs/planet/tiles/tileBuffers'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { PSEUDO_REAL, TOY } from '@/universe/profiles'
import { prepareProfile } from '@/universe/activeProfile'
import { RAPIER } from '@/vendor/physics'
import { SphereWalker } from './SphereWalker'
import { SurfacePhysics } from './SurfacePhysics'
import { SurfaceLayer } from './SurfaceLayer'
import { landSpawn } from './testPlanet'

const DT = 1 / 60
const G = 9.81
/** The pass mark (owner 2026-12-12). */
const PASS_MM = 0.1
/** A walker step whose second difference exceeds this is a pop (the controller's skin), mm. */
const POP_MM = 0.5
/** The walk: 7,200 steps at 5 m/s ≈ 600 m (a figure from a short walk, or a body held still, does not count). */
const WALK_STEPS = 7200
/** Rebase limit for the walk: several rebases inside 55 m. */
const TEST_REBASE_M = 20

/** A perfectly smooth planet of radius R with walk gravity 9.81; its ground is 0.5 m above the sea ball (the patch). */
function sphere(radius: number): PlanetDescriptor {
  const mass = G * radius * radius
  return {
    kind: 'planet', seed: 0, paletteName: 'custom', G: 1, mass, radius, surfaceGravity: G, soiRadius: radius * 8, maxHeight: 0,
    terrain: { maxHeight: 0, seaLevel: 0.5, frequency: 1, octaves: 1, lacunarity: 2, gain: 0.5, contrast: 1, exponent: 1 },
    palette: [],
    heightAt: () => 0,
    surfaceRadiusAt: () => radius + 0.5,
    elevationAt: () => 0.5,
    colorAtElevation: () => [1, 1, 1],
    colorAt: () => [1, 1, 1],
    gravityAt: (r: number) => mass / (r * r),
  }
}

/** A flat grid on the tangent plane at (0, top, 0): x ∈ [−20, 700] m, z ∈ [−10, 10] m, 5 m cells, centre at x 340. */
function flatPatch(top: number): TileBuffers {
  const xs: number[] = []
  for (let x = -20; x <= 700; x += 5) xs.push(x)
  const zs = [-10, -5, 0, 5, 10]
  const cx = 340
  const pos: number[] = []
  for (const z of zs) for (const x of xs) pos.push(x - cx, 0, z)
  const idx: number[] = []
  const w = xs.length
  for (let j = 0; j < zs.length - 1; j++)
    for (let i = 0; i < w - 1; i++) {
      const a = j * w + i
      idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1)
    }
  const positions = new Float32Array(pos)
  const indices = new Uint32Array(idx)
  const empty = new Float32Array(0)
  return {
    key: 'patch', tile: { face: 0, level: 0, x: 0, y: 0 } as unknown as TileBuffers['tile'], segments: 1, centre: [cx, top, 0],
    positions, normals: empty, colors: empty, morphPositions: empty, morphNormals: empty, morphColors: empty, indices,
    gridVertexCount: positions.length / 3, gridIndexCount: indices.length, minRadius: top, maxRadius: top,
  }
}

/** Ground jitter along the ideal walk line (5 m/s from the pole toward +x, 660 steps), mm. */
async function groundJitter(radius: number, floating: boolean) {
  const physics = await SurfacePhysics.create(sphere(radius))
  physics.addTileCollider(flatPatch(radius + 0.5))
  physics.refreshQueries()
  const hits: Vector3[] = []
  const up = new Vector3()
  for (let i = 0; i < 660; i++) {
    const ang = (i * 5 * DT) / radius
    up.set(Math.sin(ang), Math.cos(ang), 0.123 / radius).normalize() // a little off the patch's grid line
    const at = up.clone().multiplyScalar(radius + 0.5 + 0.92) // his capsule centre's height
    if (floating) physics.followOrigin(at, TEST_REBASE_M)
    const o = physics.origin
    const hit = physics.world.castRay(new RAPIER.Ray({ x: at.x - o.x, y: at.y - o.y, z: at.z - o.z }, { x: -up.x, y: -up.y, z: -up.z }), 5, true)
    if (!hit) throw new Error(`no ground under step ${i}`)
    hits.push(at.addScaledVector(up, -hit.timeOfImpact))
  }
  let sum = 0
  let max = 0
  for (let i = 1; i < hits.length - 1; i++) {
    const d = hits[i + 1].clone().sub(hits[i].clone().multiplyScalar(2)).add(hits[i - 1]).length() * 1000
    sum += d * d
    max = Math.max(max, d)
  }
  const out = { rmsMm: Math.sqrt(sum / (hits.length - 2)), maxMm: max, rebases: physics.rebases }
  physics.dispose()
  return out
}

interface Jitter {
  radiusKm: number
  walkRmsMm: number
  walkMaxMm: number
  /** The across-ground part of the walk RMS, mm (the controller's pops are radial). */
  walkTangentialRmsMm: number
  /** Steps whose |second difference| > 0.5 mm. */
  pops: number
  /** Worst second difference at a step that rebased, mm. */
  atRebaseMm: number
  standMaxMm: number
  walkedM: number
  /** Steps whose second difference was measured. */
  counted: number
  rebases: number
  fallThrough: number
  groundedShare: number
}

async function measure(radius: number, floating: boolean, settleSkin = true): Promise<Jitter> {
  const desc = sphere(radius)
  const physics = await SurfacePhysics.create(desc)
  physics.addTileCollider(flatPatch(radius + 0.5))
  physics.refreshQueries()
  const walker = new SphereWalker(physics, desc)
  walker.stopOnRelease = true
  walker.settleSkin = settleSkin
  walker.placeAt({ x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, 0.05)
  let grounded = 0
  const step = (forward: number): boolean => {
    const moved = floating && physics.followOrigin(walker.position, TEST_REBASE_M)
    walker.step(DT, { forward, right: 0, jump: false })
    physics.step(DT)
    return moved
  }
  for (let i = 0; i < 60; i++) step(0)
  const s0 = walker.position.clone()
  let standMax = 0
  for (let i = 0; i < 300; i++) {
    step(0)
    standMax = Math.max(standMax, walker.position.distanceTo(s0))
  }
  const ps: Vector3[] = []
  const rebased = new Set<number>()
  for (let i = 0; i < WALK_STEPS; i++) {
    if (step(1)) rebased.add(i)
    if (walker.grounded) grounded++
    ps.push(walker.position.clone())
  }
  let sum = 0
  let tSum = 0
  let max = 0
  let n = 0
  let pops = 0
  let atRebase = 0
  for (let i = 61; i < ps.length - 1; i++) {
    const v = ps[i + 1].clone().sub(ps[i].clone().multiplyScalar(2)).add(ps[i - 1])
    const d = v.length()
    const radial = v.dot(ps[i].clone().normalize())
    sum += d * d
    tSum += d * d - radial * radial
    max = Math.max(max, d)
    if (d * 1000 > POP_MM) pops++
    if (rebased.has(i) || rebased.has(i + 1)) atRebase = Math.max(atRebase, d)
    n++
  }
  const out: Jitter = {
    radiusKm: walker.position.length() / 1000,
    walkRmsMm: Math.sqrt(sum / n) * 1000,
    walkMaxMm: max * 1000,
    walkTangentialRmsMm: Math.sqrt(Math.max(0, tSum) / n) * 1000,
    pops,
    atRebaseMm: atRebase * 1000,
    standMaxMm: standMax * 1000,
    walkedM: walker.distanceWalked,
    counted: n,
    rebases: physics.rebases,
    fallThrough: walker.fallThroughSteps,
    groundedShare: grounded / ps.length,
  }
  walker.dispose()
  physics.dispose()
  return out
}

const fmt = (j: Jitter) =>
  `R ${j.radiusKm.toFixed(2)} km: walk RMS ${j.walkRmsMm.toFixed(6)} mm (across ${j.walkTangentialRmsMm.toFixed(6)}), max ${j.walkMaxMm.toFixed(5)} mm, pops ${j.pops}, at rebase ${j.atRebaseMm.toFixed(4)} mm, stand ${j.standMaxMm.toFixed(4)} mm, walked ${j.walkedM.toFixed(1)} m over ${j.counted} measured steps, rebases ${j.rebases}, grounded ${(100 * j.groundedShare).toFixed(0)} %`

const EARTH_R = () => PSEUDO_REAL.planets[0].radiusM
const PLANETS = () => [
  { name: 'toy planet-a', r: TOY.planets[0].radiusM },
  { name: 'toy planet-b', r: TOY.planets[1].radiusM },
  { name: 'pseudo-real Mars', r: PSEUDO_REAL.planets[1].radiusM },
  { name: 'pseudo-real Earth (largest)', r: EARTH_R() },
]

describe('H4.1 floating origin: ground jitter at the largest coordinate (the gate)', () => {
  it(`known positive: origin pinned at the centre, pseudo-real Earth's ground fails the ${PASS_MM} mm mark`, async () => {
    expect(EARTH_R()).toBeCloseTo(63_780, -2)
    const g = await groundJitter(EARTH_R(), false)
    console.log(`ground  pinned    pseudo-real Earth           RMS ${g.rmsMm.toFixed(5)} mm, max ${g.maxMm.toFixed(4)} mm`)
    expect(g.rebases).toBe(0)
    expect(g.rmsMm).toBeGreaterThan(PASS_MM * 3)
  })

  it(`origin on: ground RMS ≤ ${PASS_MM} mm on every planet, across rebases`, async () => {
    for (const p of PLANETS()) {
      const pinned = await groundJitter(p.r, false)
      const g = await groundJitter(p.r, true)
      console.log(`ground  ${p.name.padEnd(27)} pinned RMS ${pinned.rmsMm.toFixed(5)} mm, max ${pinned.maxMm.toFixed(4)} mm | floating RMS ${g.rmsMm.toFixed(5)} mm, max ${g.maxMm.toFixed(4)} mm, rebases ${g.rebases}`)
      expect(g.rebases).toBeGreaterThanOrEqual(2)
      expect(g.rmsMm).toBeLessThanOrEqual(PASS_MM)
    }
  })
})

describe('H4.1 floating origin: the walker (gated, owner "Gate on walker too")', () => {
  it(`known positive: the skin settle off, pseudo-real Earth's walk fails the ${PASS_MM} mm mark (the controller's pops)`, async () => {
    const j = await measure(EARTH_R(), true, false)
    console.log(`walker  no settle pseudo-real Earth           ${fmt(j)}`)
    expect(j.walkRmsMm).toBeGreaterThan(PASS_MM * 3)
    expect(j.pops).toBeGreaterThan(10)
  })

  it(`walk RMS ≤ ${PASS_MM} mm on every planet with the origin and the settle on; a rebase adds no jump; no fall-through`, async () => {
    for (const p of PLANETS()) {
      const pinned = await measure(p.r, false, false)
      const j = await measure(p.r, true)
      console.log(`walker  before    ${p.name.padEnd(27)} ${fmt(pinned)}`)
      console.log(`walker  after     ${p.name.padEnd(27)} ${fmt(j)}`)
      expect(j.rebases).toBeGreaterThanOrEqual(2)
      expect(j.walkRmsMm).toBeLessThanOrEqual(PASS_MM)
      expect(j.walkMaxMm).toBeLessThanOrEqual(POP_MM)
      expect(j.atRebaseMm).toBeLessThanOrEqual(PASS_MM)
      expect(j.standMaxMm).toBeLessThanOrEqual(PASS_MM)
      expect(j.fallThrough).toBe(0)
      expect(j.groundedShare).toBeGreaterThan(0.99)
      expect(j.walkedM).toBeGreaterThan(500)
    }
  })
})

describe('H4.1 floating origin: what Rapier holds stays planet-centred outside', () => {
  it('a ball dropped after rebases reads back where it was dropped and falls toward the centre', async () => {
    const R = 63_780
    const physics = await SurfacePhysics.create(sphere(R))
    physics.rebase({ x: 10, y: R, z: -3 })
    physics.rebase({ x: 40, y: R + 1, z: 5 })
    const at = { x: 41.25, y: R + 30, z: 4.5 }
    const id = physics.dropBall(at)
    const p0 = new Vector3(...physics.ball(id)!.position)
    expect(p0.distanceTo(new Vector3(at.x, at.y, at.z))).toBeLessThan(1e-4)
    for (let i = 0; i < 30; i++) physics.step(DT)
    const b = physics.ball(id)!
    const v = new Vector3(...b.velocity)
    const down = new Vector3(...b.position).normalize().negate()
    expect((v.angleTo(down) * 180) / Math.PI).toBeLessThan(0.1)
    expect(v.length()).toBeCloseTo(G * 0.5, 1) // 30 steps of ≈ 9.81 m/s²
    physics.dispose()
  })

  it('a rebase moves no tile and no ball in planet-centred metres', async () => {
    const R = 63_780
    const physics = await SurfacePhysics.create(sphere(R))
    physics.addTileCollider(flatPatch(R + 0.5))
    const id = physics.dropBall({ x: 3, y: R + 5, z: 1 })
    const before = new Vector3(...physics.ball(id)!.position)
    physics.rebase({ x: 0, y: R, z: 0 })
    expect(new Vector3(...physics.ball(id)!.position).distanceTo(before)).toBeLessThan(5e-3) // its old float32 place at R
    // the patch is where it was: a ray straight down from 2 m above its top (Rapier frame: 2.5 m over the origin) hits 2 m down
    const hit = physics.world.castRay(new RAPIER.Ray({ x: 50, y: 2.5, z: 0 }, { x: 0, y: -1, z: 0 }), 10, true)
    expect(hit?.timeOfImpact).toBeCloseTo(2, 4)
    physics.dispose()
  })
})

describe('H4.1 the surface layer runs the origin', () => {
  beforeAll(async () => void (await prepareProfile(PSEUDO_REAL)))

  it('on pseudo-real Earth the layer rebases on him and he stays on the ground', async () => {
    const service = new ManualTileBuildService()
    const layer = await SurfaceLayer.create({ service, spec: PSEUDO_REAL.planets[0], haze: false })
    const at = landSpawn(layer.desc, { x: 0.3, y: 0.9, z: 0.2 })
    layer.enter({ simTime: 0, camera: { position: [at.x, at.y, at.z], quaternion: [0, 0, 0, 1] } })
    // pseudo-real Earth's tree is 13 levels deep; 8 builds per pass settle it in ≈ 400 passes
    for (let i = 0; i < 1000 && !layer.groundReady; i++) {
      await service.flush()
      layer.frame(DT)
    }
    expect(layer.groundReady).toBe(true)
    for (let i = 0; i < 60; i++) layer.tick(DT)
    expect(layer.physics.rebases).toBeGreaterThanOrEqual(1) // off the planet's centre onto him
    // he must actually walk (a held body would pass the rest vacuously): 600 steps at 5 m/s, ground streamed as he goes
    layer.input.forward = 1
    const held0 = layer.heldSteps
    for (let i = 0; i < 600; i++) {
      layer.tick(DT)
      layer.frame(DT)
      if (service.pending > 0) await service.flush()
      expect(layer.physics.origin.distanceTo(layer.walker.position)).toBeLessThanOrEqual(256 + 0.2)
    }
    expect(layer.heldSteps - held0).toBeLessThan(60)
    expect(layer.walker.distanceWalked).toBeGreaterThan(30)
    expect(layer.walker.fallThroughSteps).toBe(0)
    layer.dispose()
  })
})

describe('H4.1 toy planet-a, real terrain: the walk figure (reported)', () => {
  /** His straight walk on the scene's planet-a (R 2 km, relief 60 m): RMS / max of the second difference, pops. */
  async function terrainWalk(settleSkin: boolean) {
    const service = new ManualTileBuildService()
    const layer = await SurfaceLayer.create({ service, spec: TOY.planets[0], haze: false })
    layer.walker.settleSkin = settleSkin
    const at = landSpawn(layer.desc)
    layer.enter({ simTime: 0, camera: { position: [at.x, at.y, at.z], quaternion: [0, 0, 0, 1] } })
    for (let i = 0; i < 400 && !layer.groundReady; i++) {
      await service.flush()
      layer.frame(DT)
    }
    for (let i = 0; i < 60; i++) layer.tick(DT)
    layer.input.forward = 1
    const ps: Vector3[] = []
    const held: boolean[] = []
    for (let i = 0; i < 720; i++) {
      const h0 = layer.heldSteps
      layer.tick(DT)
      layer.frame(DT)
      if (service.pending > 0) await service.flush()
      held.push(layer.heldSteps !== h0)
      ps.push(layer.walker.position.clone())
    }
    let sum = 0
    let max = 0
    let n = 0
    let pops = 0
    for (let i = 61; i < ps.length - 1; i++) {
      if (held[i - 1] || held[i] || held[i + 1]) continue
      const d = ps[i + 1].clone().sub(ps[i].clone().multiplyScalar(2)).add(ps[i - 1]).length() * 1000
      sum += d * d
      max = Math.max(max, d)
      if (d > POP_MM) pops++
      n++
    }
    const out = { rmsMm: Math.sqrt(sum / n), maxMm: max, pops, steps: n, walkedM: layer.walker.distanceWalked, fallThrough: layer.walker.fallThroughSteps, settles: layer.walker.skinSettles }
    layer.dispose()
    return out
  }

  it('the settle makes his walk on toy terrain no rougher, and he never falls through', async () => {
    const before = await terrainWalk(false)
    const after = await terrainWalk(true)
    const f = (w: typeof before) => `RMS ${w.rmsMm.toFixed(3)} mm, max ${w.maxMm.toFixed(2)} mm, pops ${w.pops}/${w.steps}, walked ${w.walkedM.toFixed(1)} m, settles ${w.settles}`
    console.log(`terrain toy planet-a  before (no settle) ${f(before)}`)
    console.log(`terrain toy planet-a  after  (settle)    ${f(after)}`)
    expect(before.steps).toBeGreaterThan(500)
    expect(after.steps).toBeGreaterThan(500)
    expect(after.rmsMm).toBeLessThanOrEqual(before.rmsMm)
    expect(after.fallThrough).toBe(0)
    expect(after.walkedM).toBeGreaterThan(40)
  })
})

describe('H4.1 render path at the touchdown point', () => {
  /** Column-major mat4 × point with float32 rounding after each multiply and add (a vertex shader). */
  const f = Math.fround
  const gpuMul = (m: readonly number[], x: number, y: number, z: number) =>
    [0, 1, 2].map((r) => f(f(f(f(m[r] * x) + f(m[4 + r] * y)) + f(m[8 + r] * z)) + m[12 + r])) as [number, number, number]

  it('three’s camera-relative path keeps a tile vertex to ≤ 0.01 mm at pseudo-real Earth; the absolute path does not', () => {
    const R = 63_780
    const tile = new Object3D()
    tile.position.set(12.5, R, -7.25) // a tile centre near the pole (doubles)
    tile.updateMatrixWorld(true)
    const camera = new PerspectiveCamera(65, 1, 0.1, 5000)
    camera.position.set(0.37, R + 1.8, 0.11) // his eye
    camera.lookAt(tile.position)
    camera.updateMatrixWorld(true)
    const v = [f(1.5), f(0.25), f(-2.75)] as const // a vertex in the tile's local metres (float32, as stored)
    const truth = new Vector3(...v).applyMatrix4(tile.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
    const mv = new Matrix4().multiplyMatrices(camera.matrixWorldInverse, tile.matrixWorld).elements.map(f)
    const three = new Vector3(...gpuMul(mv, ...v))
    // the absolute path: a world-space vertex and the camera position, each in float32, subtracted on the GPU
    const w = new Vector3(...v).applyMatrix4(tile.matrixWorld)
    const rel = new Vector3(f(w.x) - f(camera.position.x), f(w.y) - f(camera.position.y), f(w.z) - f(camera.position.z))
    const absolute = rel.applyMatrix4(new Matrix4().extractRotation(camera.matrixWorldInverse))
    const threeMm = three.distanceTo(truth) * 1000
    const absMm = absolute.distanceTo(truth) * 1000
    console.log(`render at R 63.78 km: three's path ${threeMm.toFixed(5)} mm, absolute path ${absMm.toFixed(3)} mm`)
    expect(absMm).toBeGreaterThan(0.5) // known positive: half the 1.56 mm float32 spacing at 63.78 km on this axis
    expect(threeMm).toBeLessThan(0.01)
  })
})
