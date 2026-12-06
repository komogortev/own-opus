/**
 * S3b exit test (PLAN §5): walk all the way round the planet without falling through; a dropped
 * ball falls toward the centre from any point. Known positives run first:
 *  - gravity: the same angle check with world gravity left at −Y (no point force) must fail;
 *  - fall-through: the same detector with terrain colliders switched off must count fall-throughs.
 * Runs headless: Rapier (wasm) in node, tiles built synchronously through ManualTileBuildService.
 * S3c: these mechanism checks run on the S3b fixture planet (R 250 m), where a walk all the way round
 * is 1.6 km; the scene's planet-a (R 2 km) has its own exit test in `s3c.exit.test.ts`.
 */
import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { SurfaceLayer, type SurfaceLayerOptions } from './SurfaceLayer'
import { WALK_ROUND_PLANET, WALK_ROUND_SEED, WALK_ROUND_TREE, landSpawn } from './testPlanet'

const DT = 1 / 60
const FIXTURE: Partial<SurfaceLayerOptions> = { seed: WALK_ROUND_SEED, params: WALK_ROUND_PLANET, tree: WALK_ROUND_TREE, haze: false }

async function makeLayer(opts: Partial<SurfaceLayerOptions> = {}, at = { x: 0.3, y: 0.9, z: 0.2 }) {
  const service = new ManualTileBuildService()
  const layer = await SurfaceLayer.create({ service, ...FIXTURE, ...opts })
  layer.enter({ simTime: 0, camera: { position: [at.x, at.y, at.z], quaternion: [0, 0, 0, 1] } })
  const settle = async () => {
    for (let i = 0; i < 40 && service.pending > 0; i++) {
      await service.flush()
      layer.terrain.update(layer.walker.position)
    }
  }
  await settle()
  return { layer, service, settle }
}

const deg = (rad: number) => (rad * 180) / Math.PI

/** Angle between the measured acceleration of a free-falling ball and −radial, over its first steps. */
function accelAngles(layer: SurfaceLayer, id: number, steps = 12): { maxDeg: number; meanG: number; maxGErr: number } {
  let prev = layer.physics.ball(id)!
  let maxDeg = 0
  let sumG = 0
  let maxGErr = 0
  for (let s = 0; s < steps; s++) {
    layer.tick(DT)
    const cur = layer.physics.ball(id)!
    const a = new Vector3(...cur.velocity).sub(new Vector3(...prev.velocity)).divideScalar(DT)
    const down = new Vector3(...prev.position).normalize().negate()
    maxDeg = Math.max(maxDeg, deg(a.angleTo(down)))
    sumG += a.length()
    // Relative error of |a| against G·M/r² at the step's start radius.
    const expected = layer.desc.gravityAt(new Vector3(...prev.position).length())
    maxGErr = Math.max(maxGErr, Math.abs(a.length() - expected) / expected)
    prev = cur
  }
  return { maxDeg, meanG: sumG / steps, maxGErr }
}

// Six axis points plus two off-axis: the gravity check must hold everywhere, not only at +Y.
const DROP_POINTS = [
  { x: 1, y: 0, z: 0 },
  { x: -1, y: 0, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: -1, z: 0 },
  { x: 0, y: 0, z: 1 },
  { x: 0, y: 0, z: -1 },
  { x: 1, y: 1, z: 1 },
  { x: -0.4, y: -0.7, z: 0.6 },
]

async function dropAtAll(opts: Partial<SurfaceLayerOptions>) {
  const rows: { point: string; maxDeg: number; meanG: number; maxGErr: number; restAboveGround: number; groundHeight: number; impactGap: number; terrainColliders: number }[] = []
  const probe = await makeLayer(opts)
  const desc = probe.layer.desc
  probe.layer.dispose()
  for (const axis of DROP_POINTS) {
    // The nearest hillside to each direction: the ball must land on terrain colliders, not the sea.
    const p = landSpawn(desc, axis)
    const offDeg = deg(new Vector3(p.x, p.y, p.z).angleTo(new Vector3(axis.x, axis.y, axis.z)))
    const { layer, settle } = await makeLayer(opts, p)
    // The body stands at p; drop a ball 2 m ahead, 4 m above its head.
    for (let i = 0; i < 30; i++) layer.tick(DT) // let the body settle onto its ground
    await settle()
    const id = layer.dropBall(2, 4)
    const r = accelAngles(layer, id)
    // First impact: the first step whose acceleration departs from G·M/r² by > 20 %.
    let impact: Vector3 | null = null
    let prevV = new Vector3(...layer.physics.ball(id)!.velocity)
    for (let i = 0; i < 240; i++) {
      const before = layer.physics.ball(id)!
      layer.tick(DT) // 4 s: lands and rests
      const after = layer.physics.ball(id)!
      const v = new Vector3(...after.velocity)
      const g = layer.desc.gravityAt(new Vector3(...before.position).length())
      if (!impact && Math.abs(v.clone().sub(prevV).length() / DT - g) > 0.2 * g) impact = new Vector3(...after.position)
      prevV = v
    }
    const impactGround = impact ? layer.desc.surfaceRadiusAt(impact.clone().normalize()) : NaN
    const b = layer.physics.ball(id)!
    const pos = new Vector3(...b.position)
    const ground = layer.desc.surfaceRadiusAt(pos.clone().normalize())
    rows.push({
      point: `(${axis.x},${axis.y},${axis.z})+${offDeg.toFixed(0)}°`,
      maxDeg: r.maxDeg,
      meanG: r.meanG,
      maxGErr: r.maxGErr,
      restAboveGround: pos.length() - 0.3 - ground,
      groundHeight: impactGround - desc.radius,
      impactGap: impact ? impact.length() - 0.3 - impactGround : NaN,
      terrainColliders: layer.physics.tileColliderCount,
    })
    layer.dispose()
  }
  return rows
}

describe('dropped ball under point gravity', () => {
  it('KNOWN POSITIVE: world gravity −Y and no point force fails the angle check away from +Y', async () => {
    const rows = await dropAtAll({ physics: { worldGravity: { x: 0, y: -9.81, z: 0 }, pointGravity: false } })
    console.info('[gravity known positive]', rows.map((r) => `${r.point} ${r.maxDeg.toFixed(1)}°`).join('  '))
    const worst = Math.max(...rows.map((r) => r.maxDeg))
    expect(worst).toBeGreaterThan(90) // the −Y pole: the ball "falls" up, away from the planet
    expect(rows.filter((r) => r.maxDeg > 1).length).toBeGreaterThanOrEqual(6)
  }, 120_000)

  it('world gravity 0 + G·M/r² toward the centre: acceleration within 0.01° of −radial at 8 points; balls rest on the terrain', async () => {
    const rows = await dropAtAll({})
    for (const r of rows) {
      console.info(
        '[gravity]',
        r.point.padEnd(18),
        `angle err ${r.maxDeg.toExponential(2)}°`,
        `|a| ${r.meanG.toFixed(3)} m/s² (max rel err vs GM/r² ${r.maxGErr.toExponential(1)})`,
        `rest ${r.restAboveGround.toFixed(3)} m above ground · impact ${r.impactGap.toFixed(3)} m above ground ${r.groundHeight.toFixed(2)} m above sea`,
        `tile colliders ${r.terrainColliders}`,
      )
      expect(r.maxDeg).toBeLessThan(0.01)
      expect(r.maxGErr).toBeLessThan(1e-3)
      // Rests on the trimesh (within its linear interpolation of the analytic surface), not inside it.
      expect(Math.abs(r.restAboveGround)).toBeLessThan(0.25)
      expect(r.groundHeight).toBeGreaterThan(1) // first impact on land (a tile collider, not the sea ball)
      expect(Math.abs(r.impactGap)).toBeLessThan(0.25)
    }
  }, 120_000)
})

/** Scripted walk along a great circle until the body has turned 2π about the planet centre. */
async function walkRound(opts: Partial<SurfaceLayerOptions>, maxSteps = 40_000) {
  const start = { x: 0.3, y: 0.9, z: 0.2 }
  const { layer, settle } = await makeLayer(opts, start)
  const w = layer.walker
  for (let i = 0; i < 30; i++) layer.tick(DT)
  const startUp = w.up.clone()
  // Heading fixed in the start frame; parallel transport keeps it on the great circle.
  w.heading.set(1, 0, 0).addScaledVector(w.up, -w.up.x).normalize()
  const prevUp = w.up.clone()
  let turned = 0
  let steps = 0
  let stuckSteps = 0
  let maxStepWork = 0
  let lastProgress = 0
  let maxColliders = 0
  let landSteps = 0
  let maxHeight = 0
  layer.input = { forward: 1, right: 0, jump: false, boost: 2 }
  while (turned < 2 * Math.PI && steps < maxSteps) {
    const t0 = performance.now()
    layer.tick(DT)
    layer.frame(DT)
    if (layer.terrain.stats().pending > 0) await settle()
    maxStepWork = Math.max(maxStepWork, performance.now() - t0)
    maxColliders = Math.max(maxColliders, layer.physics.tileColliderCount)
    const h = layer.desc.heightAt(w.up)
    if (h > 0.5) landSteps++
    maxHeight = Math.max(maxHeight, h)
    const step = prevUp.angleTo(w.up)
    turned += step
    prevUp.copy(w.up)
    steps++
    if (step < 1e-5) stuckSteps++
    if (steps - lastProgress > 600) throw new Error(`walk stuck at step ${steps}, turned ${deg(turned).toFixed(1)}°`)
    if (step > 1e-5) lastProgress = steps
    if (steps % 2000 === 0) console.info(`[walk progress] step ${steps} turned ${deg(turned).toFixed(1)}° walked ${w.distanceWalked.toFixed(0)} m`)
  }
  const result = {
    steps,
    simSeconds: steps * DT,
    turnedDeg: deg(turned),
    distance: w.distanceWalked,
    fallThroughSteps: w.fallThroughSteps,
    worstBelow: w.worstBelow,
    closureDeg: deg(startUp.angleTo(w.up)),
    stuckSteps,
    tilesBuilt: layer.terrain.stats().built,
    maxColliders,
    landFraction: +(landSteps / steps).toFixed(2),
    highestGroundM: +maxHeight.toFixed(2),
    maxStepWorkMs: +maxStepWork.toFixed(1),
  }
  layer.dispose()
  return result
}

describe('walk all the way round', () => {
  it('KNOWN POSITIVE: with terrain colliders off, the fall-through detector fires', async () => {
    // Start on land: over the sea the sea-level ball IS the ground and nothing can fall through.
    const probe = await makeLayer({ terrainColliders: false })
    const land = landSpawn(probe.layer.desc)
    probe.layer.dispose()
    const { layer } = await makeLayer({ terrainColliders: false }, land)
    layer.input = { forward: 1, right: 0, jump: false, boost: 2 }
    for (let i = 0; i < 600; i++) layer.tick(DT)
    console.info('[fall-through known positive] steps below ground', layer.walker.fallThroughSteps, 'worst', layer.walker.worstBelow.toFixed(2), 'm')
    expect(layer.walker.fallThroughSteps).toBeGreaterThan(0)
    layer.dispose()
  }, 60_000)

  it('walks 360° round the planet on a great circle; the body never falls through', async () => {
    const r = await walkRound({})
    console.info('[walk]', JSON.stringify(r))
    expect(r.turnedDeg).toBeGreaterThanOrEqual(360)
    expect(r.fallThroughSteps).toBe(0)
    expect(r.closureDeg).toBeLessThan(5)
    expect(r.landFraction).toBeGreaterThan(0.2) // the walk crossed real terrain, not only sea
  }, 600_000)
})
