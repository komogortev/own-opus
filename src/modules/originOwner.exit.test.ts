/**
 * PLAN shared-frame A1 (`docs/plans/shared-frame.md`; owner 2026-12-14: "Go"): one origin owner per surface world.
 * Every caller in the game moves the surface physics' origin through `SurfacePhysics.settleOrigin`, on the ruling claim
 * (him ashore, else her hull sweep, else the surface scene's walker).
 *
 * Gates:
 * - Stepped out, he walks 400 m from the landed Tern (toy and pseudo-real, a land site found by search): at most 1
 *   rebase in any step. KNOWN POSITIVE: the pattern before A1 (her sweep rebasing on her and his step on him, the H4.5
 *   review's case) rebases twice a step once he is 256 m from her.
 * - The walker's jitter through the owner at pseudo-real Earth's radius (63.78 km, the H4.1 fixture: a flat patch, so
 *   only precision shows), 7,200 steps at 5 m/s across rebases: RMS ≤ 0.1 mm, max ≤ 0.5 mm, a rebase adds ≤ 0.1 mm.
 *   KNOWN POSITIVE: with no claim the origin stays pinned at the centre and the walk fails the mark.
 * - No game code rebases except through the owner (a source guard). KNOWN POSITIVE: the guard finds a direct call.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import type { PlanetDescriptor } from '@/prefabs/planet/types'
import type { TileBuffers } from '@/prefabs/planet/tiles/tileBuffers'
import { BenchPilot } from '@/forge/pilot'
import { SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import { SurfacePhysics } from '@/layers/surface/SurfacePhysics'
import { SphereWalker } from '@/layers/surface/SphereWalker'
import { STATION_PILOT } from '@/modules/ternHelm'
import { mountTernBerth, ternBerthPose } from '@/station/ternBerth'
import { stationInPlanet } from '@/vehicles/carrierFrame'
import { hullPoints } from '@/vehicles/vesselHull'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { createToonRamp } from '@/render/palette'
import { loadHeightmaps } from '@/universe/heightmaps'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { UniverseFrames, planetSpinAngle } from '@/universe/station'
import { makePose } from '@/universe/frames'
import { makeMount, type RigInput } from '@/player/CameraRig'
import { YACHT_TERN_DRAFT, YACHT_TERN_DRAFT_DOORS } from '@/entities/defs/yachtTernDraft'
import { subjectFigure } from '@/characters/figure'
import { DescentView } from './descentView'
import { TernAshore } from './ternAshore'

const DT = 1 / 60
const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }
const AHEAD: RigInput = { forward: 1, right: 0, jump: false, run: true }
const PASS_MM = 0.1
const POP_MM = 0.5
const WALK_FROM_HER_M = 400

// ---- the 400 m walk from her, in the station scene's step order (as `stepOut.exit.test.ts`) ----

async function walkAway(profile: ScaleProfile, beforeA1: boolean) {
  const clock = { t: 5_000.25 }
  const planet = profile.station.parent
  const frames = new UniverseFrames(profile.planets, profile.station)
  const sid = profile.station.id
  const node = frames.carry('tern', sid)
  const mount = mountTernBerth(new Group(), createToonRamp())
  await mount.ready
  const craft = mount.loaded!.group
  const berth = ternBerthPose()
  craft.position.set(...berth.position)
  craft.quaternion.set(...berth.quaternion)
  node.local.position.copy(craft.position)
  node.local.quaternion.copy(craft.quaternion)
  const hull = hullPoints(craft)
  const service = new ManualTileBuildService()
  const surface = await SurfaceLayer.create({ service, spec: planet, haze: false, body: subjectFigure })
  const desc = surface.desc
  // a land site under the station's path 12–18 s on (the descent's span), as the step-out test finds one
  {
    const sp0 = makePose()
    const pp0 = makePose()
    const Y0 = new Vector3(0, 1, 0)
    const under = (t: number) => {
      frames.pose(sid, t, sp0)
      frames.pose(planet.id, t, pp0)
      return sp0.position.sub(pp0.position).normalize().applyAxisAngle(Y0, -planetSpinAngle(planet, t))
    }
    let found = false
    for (let t = clock.t; t < clock.t + 6 * 3600 && !found; t += 30) {
      let lo = Infinity
      for (let k = 12; k <= 18; k += 1) lo = Math.min(lo, desc.surfaceRadiusAt(under(t + k)) - desc.radius)
      if (lo >= 5) (clock.t = t), (found = true)
    }
    if (!found) throw new Error('no land site in 6 h')
  }
  const pilot = new BenchPilot(craft, hull.box.max.z - hull.box.min.z, () => 'full', { ...STATION_PILOT, frame: stationInPlanet(frames, sid, planet, () => clock.t) })
  pilot.ship.vel.set(0, 0, 0)
  pilot.engage()
  const view = new DescentView(surface, pilot, frames, sid, planet, () => clock.t, hull)
  const cam = new PerspectiveCamera(65, 16 / 9, 0.05, 400)
  const cm = makeMount()
  const place = () => {
    cam.position.copy(cm.position)
    cam.up.copy(cm.up)
    cam.lookAt(cm.target)
    cam.updateMatrixWorld()
  }
  pilot.descend = true
  for (let i = 0; i < 60 * 120 && !pilot.ship.landed; i++) {
    clock.t += DT
    pilot.applyInput(IDLE, DT)
    node.local.position.copy(craft.position)
    mount.setGrounded(pilot.ship.landed)
    pilot.cameraMount(cm, DT)
    place()
    view.update(cam)
    if (service.pending > 0) await service.flush()
  }
  pilot.descend = false
  if (!pilot.ship.landed) throw new Error('she did not land')

  const ashore = new TernAshore(view, pilot, YACHT_TERN_DRAFT[0]!, YACHT_TERN_DRAFT_DOORS)
  const physics = surface.physics
  const r0 = physics.rebases
  if (!ashore.out()) throw new Error('he did not step out')
  const atStepOut = physics.rebases - r0
  const w = surface.walker
  const her = ashore.herPosition.clone()
  const feet = new Vector3()
  let worst = 0
  let steps = 0
  let doubles = 0
  let fromHer = 0
  const ps: Vector3[] = []
  for (; steps < 60 * 300 && fromHer < WALK_FROM_HER_M; steps++) {
    clock.t += DT
    const before = physics.rebases
    if (beforeA1) physics.followOrigin(her) // the KP: her sweep's own rebase on her, as before A1 without the H4.5 gate
    ashore.applyInput(w.grounded ? AHEAD : IDLE, DT)
    node.local.position.copy(craft.position)
    ashore.cameraMount(cm, DT)
    place()
    view.update(cam)
    if (service.pending > 0) await service.flush()
    const n = physics.rebases - before
    worst = Math.max(worst, n)
    if (n > 1) doubles++
    fromHer = ashore.feet(feet).distanceTo(her)
    ps.push(w.position.clone())
  }
  // his path's second difference on the real ground (terrain shapes it: reported, not gated; the gate is the patch below)
  let sum = 0
  let n2 = 0
  for (let i = 1; i < ps.length - 1; i++) {
    const d = ps[i + 1].clone().sub(ps[i].clone().multiplyScalar(2)).add(ps[i - 1]).length()
    sum += d * d
    n2++
  }
  const r = { steps, fromHer, worst, doubles, atStepOut, rebases: physics.rebases - r0, owner: physics.originOwner()?.role, groundRmsMm: Math.sqrt(sum / Math.max(1, n2)) * 1000 }
  ashore.back()
  const after = physics.originOwner()?.role
  view.dispose()
  const released = physics.originOwner()?.role ?? null
  surface.dispose()
  mount.dispose()
  return { ...r, afterBack: after, afterDispose: released }
}

// ---- the walker's jitter through the owner, on the H4.1 fixture (a flat patch at the radius) ----

const G = 9.81
const TEST_REBASE_M = 20
const WALK_STEPS = 7200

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

async function patchWalk(radius: number, claimed: boolean) {
  const desc = sphere(radius)
  const physics = await SurfacePhysics.create(desc)
  physics.addTileCollider(flatPatch(radius + 0.5))
  physics.refreshQueries()
  const walker = new SphereWalker(physics, desc)
  walker.stopOnRelease = true
  walker.placeAt({ x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, 0.05)
  if (claimed) physics.claimOrigin('walker', () => walker.position)
  let worstPerStep = 0
  const step = (forward: number): boolean => {
    const before = physics.rebases
    physics.settleOrigin(TEST_REBASE_M)
    worstPerStep = Math.max(worstPerStep, physics.rebases - before)
    walker.step(DT, { forward, right: 0, jump: false })
    physics.step(DT)
    return physics.rebases > before
  }
  for (let i = 0; i < 60; i++) step(0)
  const ps: Vector3[] = []
  const rebased = new Set<number>()
  for (let i = 0; i < WALK_STEPS; i++) {
    if (step(1)) rebased.add(i)
    ps.push(walker.position.clone())
  }
  let sum = 0
  let max = 0
  let atRebase = 0
  let n = 0
  // from walk step 61, as the H4.1 measure: the first second lifts him from standing to 5 m/s (its acceleration is not jitter)
  for (let i = 61; i < ps.length - 1; i++) {
    const d = ps[i + 1].clone().sub(ps[i].clone().multiplyScalar(2)).add(ps[i - 1]).length()
    sum += d * d
    max = Math.max(max, d)
    if (rebased.has(i) || rebased.has(i + 1)) atRebase = Math.max(atRebase, d)
    n++
  }
  const out = { rmsMm: Math.sqrt(sum / n) * 1000, maxMm: max * 1000, atRebaseMm: atRebase * 1000, rebases: physics.rebases, worstPerStep, walkedM: walker.distanceWalked, fallThrough: walker.fallThroughSteps }
  walker.dispose()
  physics.dispose()
  return out
}

// ---- the source guard ----

/**
 * Non-test sources under `src` that reach the origin outside `SurfacePhysics.ts`: `followOrigin` or `rebase` named at all
 * (a call, bracket access, a bind or a destructure), or the physics' `origin` written in place (review of A1).
 */
const DIRECT = [/\bfollowOrigin\b/, /['"]followOrigin['"]/, /\.\s*rebase\s*\(/, /['"]rebase['"]/, /\bphysics\??\.origin\.(set|copy|add|sub|addScaledVector|applyQuaternion)\s*\(/]
function directRebases(files: { path: string; text: string }[]): string[] {
  return files.filter((f) => !f.path.endsWith('SurfacePhysics.ts') && DIRECT.some((r) => r.test(f.text))).map((f) => f.path)
}

function sources(dir: string, out: { path: string; text: string }[] = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) sources(p, out)
    else if (/\.(ts|vue)$/.test(name) && !/\.test\.ts$/.test(name)) out.push({ path: relative(process.cwd(), p), text: readFileSync(p, 'utf8') })
  }
  return out
}

describe('shared-frame A1: one origin owner per surface world', () => {
  beforeAll(loadHeightmaps)

  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL]] as const) {
    it(`${name}: KNOWN POSITIVE: before A1 (her rebase on her, his on him) a step rebases twice once he is 256 m from her`, async () => {
      const r = await walkAway(profile, true)
      console.info(`[A1 KP] ${name}: ${r.steps} steps, ${r.fromHer.toFixed(0)} m from her; worst ${r.worst} rebases in a step, ${r.doubles} steps with 2+`)
      expect(r.fromHer).toBeGreaterThanOrEqual(WALK_FROM_HER_M)
      expect(r.worst).toBeGreaterThanOrEqual(2)
    }, 600_000)

    it(`${name}: stepped out, he walks ${WALK_FROM_HER_M} m from her with at most 1 rebase in any step; his claim, then hers, then none`, async () => {
      const r = await walkAway(profile, false)
      console.info(`[A1] ${name}: ${r.steps} steps, ${r.fromHer.toFixed(0)} m from her; worst ${r.worst} rebase(s) in a step; ${r.rebases} rebases; ${r.atStepOut} at step-out; owner out ${r.owner}, after back ${r.afterBack}, after dispose ${r.afterDispose}; ground-shaped path RMS ${r.groundRmsMm.toFixed(3)} mm (info)`)
      expect(r.fromHer).toBeGreaterThanOrEqual(WALK_FROM_HER_M)
      expect(r.worst).toBeLessThanOrEqual(1)
      expect(r.rebases - r.atStepOut).toBeGreaterThanOrEqual(1) // the walk itself crossed the limit (review: step-out's own rebase does not count)
      expect(r.atStepOut).toBe(1) // on him, once, as he steps out
      expect(r.owner).toBe('ashore')
      expect(r.afterBack).toBe('vessel')
      expect(r.afterDispose).toBeNull()
    }, 600_000)
  }

  it(`KNOWN POSITIVE: no claim, the origin stays at the centre and pseudo-real Earth's walk fails the ${PASS_MM} mm mark`, async () => {
    const j = await patchWalk(PSEUDO_REAL.planets[0]!.radiusM, false)
    console.info(`[A1 jitter KP] pinned: RMS ${j.rmsMm.toFixed(5)} mm, max ${j.maxMm.toFixed(4)} mm, rebases ${j.rebases}`)
    expect(PSEUDO_REAL.planets[0]!.radiusM).toBeCloseTo(63_780, -2)
    expect(j.rebases).toBe(0)
    expect(j.rmsMm).toBeGreaterThan(PASS_MM)
  }, 300_000)

  it(`the walker through the owner at pseudo-real Earth: RMS ≤ ${PASS_MM} mm, max ≤ ${POP_MM} mm, a rebase adds ≤ ${PASS_MM} mm, ≤ 1 rebase a step`, async () => {
    const j = await patchWalk(PSEUDO_REAL.planets[0]!.radiusM, true)
    console.info(`[A1 jitter] owner: RMS ${j.rmsMm.toFixed(5)} mm, max ${j.maxMm.toFixed(4)} mm, at a rebase ${j.atRebaseMm.toFixed(5)} mm, rebases ${j.rebases}, worst ${j.worstPerStep} a step, walked ${j.walkedM.toFixed(0)} m, fall-through ${j.fallThrough}`)
    expect(j.rebases).toBeGreaterThanOrEqual(2)
    expect(j.worstPerStep).toBeLessThanOrEqual(1)
    expect(j.rmsMm).toBeLessThanOrEqual(PASS_MM)
    expect(j.maxMm).toBeLessThanOrEqual(POP_MM)
    expect(j.atRebaseMm).toBeLessThanOrEqual(PASS_MM)
    expect(j.fallThrough).toBe(0)
  }, 300_000)

  it('claims rank him ashore, then her, then the walker; a subject with no place yet passes; a release drops only its own claim', async () => {
    const physics = await SurfacePhysics.create(sphere(1000))
    const a = { x: 1, y: 0, z: 0 }
    const v = { x: 2, y: 0, z: 0 }
    let vesselAt: typeof v | null = null
    const relWalker = physics.claimOrigin('walker', () => ({ x: 3, y: 0, z: 0 }))
    const relVessel = physics.claimOrigin('vessel', () => vesselAt)
    expect(physics.originOwner()?.role).toBe('walker') // her claim has no place yet
    vesselAt = v
    expect(physics.originOwner()?.role).toBe('vessel')
    const relAshore = physics.claimOrigin('ashore', () => a)
    expect(physics.originOwner()?.at).toBe(a)
    const relVessel2 = physics.claimOrigin('vessel', () => v) // a new claim of the role replaces the old
    relVessel() // the old release leaves the new claim alone
    relAshore()
    expect(physics.originOwner()?.role).toBe('vessel')
    relVessel2()
    relWalker()
    expect(physics.originOwner()).toBeNull()
    expect(physics.settleOrigin(0)).toBe(false) // no owner: the origin stays
    physics.dispose()
  })

  it('no game code rebases except through the owner; KNOWN POSITIVE: the guard finds a direct call', () => {
    for (const text of ['p.followOrigin(at)', "p['followOrigin'](at)", 'const { followOrigin } = p', 'p.rebase\n  (at)', 'layer.physics.origin.copy(at)'])
      expect(directRebases([{ path: 'src/x.ts', text }]), text).toEqual(['src/x.ts'])
    const all = sources(join(process.cwd(), 'src'))
    expect(all.length).toBeGreaterThan(100) // the walk found the sources
    expect(directRebases(all)).toEqual([])
  })

  it('the surface layer claims for its walker while the floating origin is on, and lets go when it is turned off', async () => {
    const layer = await SurfaceLayer.create({ service: new ManualTileBuildService(), spec: TOY.planets[0]!, haze: false })
    const at = layer.desc.radius * 1.01
    layer.enter({ simTime: 0, camera: { position: [0, at, 0], quaternion: [0, 0, 0, 1] } })
    layer.tick(DT)
    expect(layer.physics.originOwner()?.role).toBe('walker')
    layer.floatingOrigin = false
    layer.tick(DT)
    expect(layer.physics.originOwner()).toBeNull() // off: no claim, the origin stays where it last moved
    layer.floatingOrigin = true
    layer.tick(DT)
    expect(layer.physics.originOwner()?.role).toBe('walker')
    layer.dispose()
  })
})
