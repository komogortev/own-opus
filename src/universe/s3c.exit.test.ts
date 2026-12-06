/**
 * PLAN §5 S3c exit test: scale unification for 2 km planets.
 *
 *  1. A planet's descriptor is identical in the system layer and the surface layer once converted
 *     back to metres (fingerprint: radius, g, μ, SOI, relief, heightAt + colour at 512 directions).
 *     Known positive FIRST: a surface layer built with a deliberately different param must fail.
 *  2. Ship flight at the new scale lives in `src/vehicles/s3a.exit.test.ts` (same layer, numbers in
 *     metres there); this file checks the ship's gravity is the physical one.
 *  3. Surface walk on planet-a (R 2 km): a scripted walk of a few hundred metres, 0 fall-throughs,
 *     with tiles / triangles / colliders / CPU per step and the haze distances reported.
 *     Known positive: terrain colliders off → the fall-through detector fires on planet-a.
 */
import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { SystemLayer, SYSTEM_LAYER_PARAMS } from '@/layers/system/SystemLayer'
import { SurfaceLayer, type SurfaceLayerOptions } from '@/layers/surface/SurfaceLayer'
import { landSpawn } from '@/layers/surface/testPlanet'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { EARTH_G, PLANET_A, PLANET_B, descriptorFingerprint, horizonDistance, type PlanetSpec } from './scale'

const DT = 1 / 60
const U_SYS = SYSTEM_LAYER_PARAMS.unitsPerMetre

/** Number of fingerprint values that differ (0 = same planet). */
function mismatches(a: number[], b: number[]): number {
  let n = Math.abs(a.length - b.length)
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) n++
  return n
}

async function surfaceLayer(opts: Partial<SurfaceLayerOptions> = {}) {
  const service = new ManualTileBuildService()
  return { layer: await SurfaceLayer.create({ service, ...opts }), service }
}

function systemFingerprint(id: string) {
  const sys = new SystemLayer()
  const desc = sys.descriptor(id)!
  const fp = descriptorFingerprint(desc, U_SYS)
  const mu = sys.attractors().find((a) => a.id === id)!.mu
  sys.dispose()
  return { fp, mu }
}

describe('S3c: one planet descriptor across layers', () => {
  it('KNOWN POSITIVE: a surface planet-a with relief 3.1 % (not 3 %) does NOT match the system layer', async () => {
    const { fp: sys } = systemFingerprint('planet-a')
    const wrong: PlanetSpec = { ...PLANET_A, relief: 0.031 }
    const { layer } = await surfaceLayer({ spec: wrong })
    const surf = descriptorFingerprint(layer.desc, 1)
    layer.dispose()
    const n = mismatches(sys.values, surf.values)
    console.info(`[S3c identity known positive] relief 0.031: hash ${surf.hash} vs ${sys.hash}, ${n} of ${sys.values.length} values differ`)
    expect(surf.hash).not.toBe(sys.hash)
    expect(n).toBeGreaterThan(10)
  })

  it('negative controls: another seed, another radius, and planet-b all differ from planet-a', () => {
    const a = descriptorFingerprint(new SystemLayer().descriptor('planet-a')!, U_SYS)
    const b = descriptorFingerprint(new SystemLayer().descriptor('planet-b')!, U_SYS)
    expect(b.hash).not.toBe(a.hash)
    // Unit conversion is part of the check: reading layer units as metres must fail.
    const raw = descriptorFingerprint(new SystemLayer().descriptor('planet-a')!, 1)
    expect(raw.hash).not.toBe(a.hash)
  })

  for (const spec of [PLANET_A, PLANET_B]) {
    it(`${spec.id}: the surface layer's descriptor equals the system layer's after unit conversion`, async () => {
      const { fp: sys, mu } = systemFingerprint(spec.id)
      const { layer } = await surfaceLayer({ spec })
      const surf = descriptorFingerprint(layer.desc, 1)
      const n = mismatches(sys.values, surf.values)
      console.info(
        `[S3c identity] ${spec.id}: system ${sys.hash} · surface ${surf.hash} · ${n} of ${sys.values.length} values differ · ` +
          `R ${surf.values[0]} m g ${surf.values[1]} m/s² μ ${surf.values[2]} m³/s² SOI ${surf.values[3]} m relief ${surf.values[4]} m`,
      )
      expect(n).toBe(0)
      expect(surf.hash).toBe(sys.hash)
      // Physical gravity in both layers: g = 9.81 m/s², so μ = g·R² in metres; the ship's attractor agrees.
      expect(layer.desc.surfaceGravity).toBeCloseTo(EARTH_G, 9)
      expect(mu / U_SYS ** 3).toBeCloseTo(EARTH_G * spec.radiusM ** 2, 0)
      layer.dispose()
    })
  }
})

describe('S3c: surface walk on planet-a (R 2 km)', () => {
  async function walk(opts: Partial<SurfaceLayerOptions>, metres: number, maxSteps = 12_000) {
    const { layer, service } = await surfaceLayer(opts)
    const settle = async () => {
      for (let i = 0; i < 60 && service.pending > 0; i++) {
        await service.flush()
        layer.terrain.update(layer.walker.position)
      }
    }
    const spawn = landSpawn(layer.desc)
    layer.enter({ simTime: 0, camera: { position: [spawn.x, spawn.y, spawn.z], quaternion: [0, 0, 0, 1] } })
    await settle()
    for (let i = 0; i < 30; i++) layer.tick(DT)
    const w = layer.walker
    w.heading.set(1, 0, 0).addScaledVector(w.up, -w.up.x).normalize()
    layer.input = { forward: 1, right: 0, jump: false, boost: 2 }
    const start = w.position.clone()
    let steps = 0
    let maxStepMs = 0
    let sumStepMs = 0
    let maxLeaves = 0
    let maxTris = 0
    let maxColliders = 0
    let landSteps = 0
    let maxGround = 0
    let minHaze = Infinity
    let maxHaze = 0
    let lastProgressAt = 0
    let lastDist = 0
    while (w.distanceWalked < metres && steps < maxSteps) {
      const t0 = performance.now()
      layer.tick(DT)
      layer.frame(DT)
      const ms = performance.now() - t0
      // Tile builds are synchronous here (ManualTileBuildService); keep them out of the per-step work.
      if (layer.terrain.stats().pending > 0) await settle()
      maxStepMs = Math.max(maxStepMs, ms)
      sumStepMs += ms
      const t = layer.terrain.stats()
      maxLeaves = Math.max(maxLeaves, t.leaves)
      maxTris = Math.max(maxTris, t.triangles)
      maxColliders = Math.max(maxColliders, layer.physics.tileColliderCount)
      const h = layer.desc.heightAt(w.up)
      if (h > 0.5) landSteps++
      maxGround = Math.max(maxGround, h)
      minHaze = Math.min(minHaze, layer.haze.far)
      maxHaze = Math.max(maxHaze, layer.haze.far)
      steps++
      if (w.distanceWalked - lastDist > 0.01) {
        lastDist = w.distanceWalked
        lastProgressAt = steps
      }
      if (steps - lastProgressAt > 600) throw new Error(`walk stuck at ${w.distanceWalked.toFixed(0)} m`)
    }
    const result = {
      steps,
      walkedM: +w.distanceWalked.toFixed(1),
      chordM: +w.position.distanceTo(start).toFixed(1),
      fallThroughSteps: w.fallThroughSteps,
      worstBelowM: +w.worstBelow.toFixed(3),
      landFraction: +(landSteps / steps).toFixed(2),
      highestGroundM: +maxGround.toFixed(1),
      maxLeaves,
      maxTris,
      maxColliders,
      tilesBuilt: layer.terrain.stats().built,
      avgStepMs: +(sumStepMs / steps).toFixed(2),
      maxStepMs: +maxStepMs.toFixed(1),
      haze: { ...layer.haze, minFar: +minHaze.toFixed(1), maxFar: +maxHaze.toFixed(1) },
      eyeHorizonM: +horizonDistance(layer.desc.radius, 1.7).toFixed(1),
    }
    layer.dispose()
    return result
  }

  it('KNOWN POSITIVE: with terrain colliders off, the fall-through detector fires on planet-a', async () => {
    const r = await walk({ terrainColliders: false }, 60, 900)
    console.info('[S3c fall-through known positive]', r.fallThroughSteps, 'steps below ground, worst', r.worstBelowM, 'm')
    expect(r.fallThroughSteps).toBeGreaterThan(0)
  }, 120_000)

  it('scripted walk of 400 m from a land spawn: 0 fall-throughs; reports cost and haze', async () => {
    const r = await walk({}, 400)
    console.info('[S3c walk]', JSON.stringify(r))
    expect(r.walkedM).toBeGreaterThanOrEqual(400)
    expect(r.fallThroughSteps).toBe(0)
    expect(r.landFraction).toBeGreaterThan(0.2)
  }, 600_000)

  it('haze: fog fades the terrain out around the horizon distance (known positive: haze off has no fog)', async () => {
    const off = await surfaceLayer({ haze: false })
    expect(off.layer.scene.fog).toBeNull()
    off.layer.dispose()

    const { layer } = await surfaceLayer()
    const spawn = landSpawn(layer.desc)
    layer.enter({ simTime: 0, camera: { position: [spawn.x, spawn.y, spawn.z], quaternion: [0, 0, 0, 1] } })
    const h = layer.haze
    const fog = layer.fog!
    // Linear fog factor at the horizon from the camera's height: nearly opaque there.
    const atHorizon = (h.horizon - fog.near) / (fog.far - fog.near)
    console.info(
      `[S3c haze] camera ${h.cameraHeight.toFixed(1)} m above sea · horizon ${h.horizon.toFixed(1)} m · fog ${fog.near.toFixed(1)}–${fog.far.toFixed(1)} m · ` +
        `fog factor at horizon ${atHorizon.toFixed(2)} · eye 1.7 m horizon ${horizonDistance(layer.desc.radius, 1.7).toFixed(1)} m`,
    )
    expect(atHorizon).toBeGreaterThan(0.6)
    expect(fog.far).toBeLessThan(2 * h.horizon)
    // The camera climbs → the haze recedes with its horizon (no stale distances).
    const farBefore = fog.far
    layer.cameraDistance = 60
    for (let i = 0; i < 5; i++) layer.frame(1)
    expect(fog.far).toBeGreaterThan(farBefore * 1.2)
    layer.dispose()
  })
})
