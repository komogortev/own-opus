/**
 * PLAN S4 slice H4.5 exit test, step out / back in (`docs/plans/s4-handover.md`; owner 2026-12-12 after flying
 * touchdown: "it seems i landed but cannot leave the ship"). The Tern lands as in `touchdown.exit.test.ts` (V held from
 * dock 3, her real hull, the world's surface with a fixture tile service), toy / pseudo-real / PS, at a land site (found by search;
 * the default site is the sea on pseudo-real and PS); then he steps out.
 *
 * Gates:
 * - Stepped out he stands within 0.5 m (along the ground) of her starboard board's foot, grounded, his body's up within
 *   1° of the local vertical.
 * - He walks 10 m out over the ground, grounded at the end, never more than 0.3 m into it.
 * - He walks back: up the board, in through the starboard iris, along her decks to the bed, within the helm's reach,
 *   his feet on her decks (≥ 1.8 m in her frame) at every waypoint from the iris in (KNOWN POSITIVE: with her decks
 *   left out of the surface physics he walks the same route on the ground under them: −1.1 … 1.1 m on toy).
 * - Landed on the sea he stays aboard: the helm refuses (owner 2026-12-13, "Yes, both": refuse leaving the helm over
 *   water). KNOWN POSITIVE: with the refusal off (the first build) he steps out and stands on the water.
 * - She holds her ground the whole time he is out (< 5 mm in the planet's body frame).
 * - The chase camera made on the surface and held in station metres comes back to the surface within 1 mm
 *   (KNOWN POSITIVE: taken into station metres on last step's clock it misses: 0.44 m on toy); his body goes into the
 *   station's close pass at its place there and back after.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three'
import { BenchPilot } from '@/forge/pilot'
import { SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import { HELM_REACH_M, HELM_STAND, STATION_PILOT } from '@/modules/ternHelm'
import { mountTernBerth, ternBerthPose } from '@/station/ternBerth'
import { stationInPlanet } from '@/vehicles/carrierFrame'
import { hullPoints } from '@/vehicles/vesselHull'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { createToonRamp } from '@/render/palette'
import { loadHeightmaps } from '@/universe/heightmaps'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { combination, comboProfile } from '@/universe/combinations'
import { UniverseFrames, planetSpinAngle } from '@/universe/station'
import { makePose } from '@/universe/frames'
import { makeMount, type RigInput } from '@/player/CameraRig'
import { YACHT_TERN_DRAFT, YACHT_TERN_DRAFT_DOORS } from '@/entities/defs/yachtTernDraft'
import { subjectFigure } from '@/characters/figure'
import { DescentView } from './descentView'
import { TERN_DECKS_KEY, TERN_SPARS_KEY, TernAshore, boardFoot } from './ternAshore'

const DT = 1 / 60
const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }
const DEF = YACHT_TERN_DRAFT[0]!

/** His way back in, def points: the board's foot, its top at the sill, through the iris, her decks to the bed (the station test's route). */
const ROUTE: [string, number[]][] = [
  ['board foot', boardFoot(DEF).foot.toArray()],
  ['board top', [2.6, 2, 5]],
  ['in iris', [1.2, 2, 5]],
  ['hall', [1.6, 2, 4]],
  ['engine door', [1.6, 2, 0]],
  ['radio door', [0, 2, -8]],
  ['radio room', [0, 2, -12]],
  ['pilot door', [0, 2.72, -19]],
  ['pilot room', [0, 2.85, -21.5]],
  ['bed', HELM_STAND],
]

type Variant = 'decks' | 'no-decks' | 'sea' | 'sea-allowed'

/** Her deck in her frame is at 2 m (the iris sill); aboard, his feet are on it or above (the pilot section ramps up). */
const ON_DECK_Y = 1.8
/** From the iris in, the route is aboard: his feet on her decks at each waypoint (not on the ground under her). */
const aboardFrom = ROUTE.findIndex(([l]) => l === 'in iris')
const aboard = (reachedY: number[]) => reachedY.length === ROUTE.length && reachedY.slice(aboardFrom).every((y) => y >= ON_DECK_Y)

async function stepOut(profile: ScaleProfile, variant: Variant = 'decks') {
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
  const surface = await SurfaceLayer.create({ service, spec: planet, haze: false, body: subjectFigure }) // his body, as the game's surface part
  const desc = surface.desc
  // the site: the station's path over 12–18 s after the start (the descent takes ~15.5 s: 928 steps), all of it land (≥ 5 m above sea level) for
  // the walk, all of it sea for the refusal (the default site is the sea on pseudo-real and PS)
  const sea = variant === 'sea' || variant === 'sea-allowed'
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
      let hi = -Infinity
      for (let k = 12; k <= 18; k += 1) {
        const h = desc.surfaceRadiusAt(under(t + k)) - desc.radius
        ;(lo = Math.min(lo, h)), (hi = Math.max(hi, h))
      }
      if (sea ? hi <= 0.01 : lo >= 5) (clock.t = t), (found = true)
    }
    if (!found) throw new Error(`no ${sea ? 'sea' : 'land'} site in 6 h`)
  }
  const pilot = new BenchPilot(craft, hull.box.max.z - hull.box.min.z, () => 'full', { ...STATION_PILOT, frame: stationInPlanet(frames, sid, planet, () => clock.t) })
  pilot.ship.vel.set(0, 0, 0) // as the helm's take()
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
  // down with V, as the touchdown test
  pilot.descend = true
  let i = 0
  for (; i < 60 * 120 && !pilot.ship.landed; i++) {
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
  if (!pilot.ship.landed) throw new Error(`she did not land in ${i} steps`)

  const ashore = new TernAshore(view, pilot, DEF, YACHT_TERN_DRAFT_DOORS)
  if (variant === 'sea-allowed') ashore.refuseWater = false // the known positive: the first build stood him on the sea
  const water = ashore.overWater()
  const out = ashore.out()
  if (sea) {
    let grounded = false
    if (out) for (let k = 0; k < 120 && !grounded; k++) {
      clock.t += DT
      ashore.applyInput(IDLE, DT)
      ashore.cameraMount(cm, DT)
      place()
      view.update(cam)
      if (service.pending > 0) await service.flush()
      grounded = surface.walker.grounded
    }
    const r = { water, out, grounded, on: ashore.on, decks: surface.physics.hasBoxes(TERN_DECKS_KEY), t: clock.t }
    ashore.back()
    view.dispose()
    surface.dispose()
    mount.dispose()
    return r
  }
  const sparsOut = surface.physics.hasBoxes(TERN_SPARS_KEY) // her spars solid while he is out (owner 2026-12-14)
  if (variant === 'no-decks') surface.physics.removeBoxes(TERN_DECKS_KEY) // the known positive: nothing to climb
  const w = surface.walker
  const her0 = ashore.herPosition.clone()
  const herNow = new Vector3()
  const herQ = ashore.herQuaternion.clone()
  let herDrift = 0
  let camErr = 0
  let camErrNoSpin = 0
  let deepest = 0
  const feet = new Vector3()
  const surfaceMount = makeMount()
  const staleCam = new PerspectiveCamera()
  const staleBack = new PerspectiveCamera()
  const step = async (input: RigInput) => {
    clock.t += DT
    ashore.applyInput(input, DT)
    node.local.position.copy(craft.position)
    ashore.cameraMount(cm, DT)
    place()
    view.update(cam) // the near pass's eye: the station camera taken back to the surface
    if (service.pending > 0) await service.flush()
    view.herPose(herNow, herQ)
    herDrift = Math.max(herDrift, herNow.distanceTo(her0))
    // the round trip: the surface chase (its last mount, re-made at 0 dt: no easing) against the eye placed from station metres
    surface.pawn.cameraMount(surfaceMount, 0)
    camErr = Math.max(camErr, surface.camera.position.distanceTo(surfaceMount.position))
    // KP: the same mount taken into station metres on last step's clock (`bodyToStation` itself), back on this one's
    clock.t -= DT
    staleCam.position.copy(surfaceMount.position)
    view.bodyToStation(staleCam.position)
    clock.t += DT
    view.placeEye(staleCam, staleBack)
    camErrNoSpin = Math.max(camErrNoSpin, staleBack.position.distanceTo(surfaceMount.position))
    ashore.feet(feet)
    deepest = Math.max(deepest, desc.surfaceRadiusAt(feet.clone().normalize()) - feet.length())
  }
  // settle: held until full-detail ground is under him, then standing
  let settle = 0
  for (; settle < 600 && !(w.grounded && settle > 30); settle++) await step(IDLE)
  const footAt = ashore.fromDef(boardFoot(DEF).foot.toArray())
  const aboveSea = (v: Vector3) => desc.surfaceRadiusAt(v.clone().normalize()) - desc.radius
  // the ground in her frame under a def point (planet-body ground point taken into her frame), m
  const groundInDef = (p: readonly number[]) => {
    const b = ashore.fromDef(p)
    const n = b.clone().normalize()
    return ashore.toDef(n.multiplyScalar(Math.max(desc.radius, desc.surfaceRadiusAt(n)))).y
  }
  const site = { herGround: aboveSea(ashore.herPosition), footGround: aboveSea(footAt), groundAt: ROUTE.map(([l, p]) => `${l} ${groundInDef(p).toFixed(2)}`).join(', ') }
  const along = (a: Vector3, b: Vector3) => {
    const n = b.clone().normalize()
    const d = a.clone().sub(b)
    return d.sub(n.multiplyScalar(d.dot(n))).length() // along the ground (the tangent plane at b)
  }
  ashore.feet(feet)
  const fromFoot = along(feet, footAt)
  const footGap = feet.length() - footAt.length() // his feet against the board's foot, along the vertical
  const bodyUp = new Vector3(0, 1, 0).applyQuaternion(w.orientation)
  const upDeg = (bodyUp.angleTo(w.position.clone().normalize()) * 180) / Math.PI
  const groundedOut = w.grounded

  // 10 m out over the ground, away from her
  const start = feet.clone()
  let walked = 0
  let k = 0
  for (; k < 60 * 15 && walked < 10; k++) {
    await step({ forward: 1, right: 0, jump: false, run: false })
    walked = along(ashore.feet(feet), start)
  }
  for (let s = 0; s < 30; s++) await step(IDLE)
  const groundedAfterWalk = w.grounded

  // back: the route in her def frame, steered by heading
  const reached: string[] = []
  const reachedY: number[] = []
  let maxDefY = -Infinity
  let r = 0
  let stuck = 0
  let best = Infinity
  const def = new Vector3()
  for (let s = 0; s < 60 * 120 && r < ROUTE.length && stuck < 60 * 6; s++) {
    const [label, p] = ROUTE[r]!
    const target = ashore.fromDef(p)
    ashore.toDef(ashore.feet(feet), def)
    maxDefY = Math.max(maxDefY, def.y)
    const flat = Math.hypot(def.x - p[0]!, def.z - p[2]!)
    const last = r === ROUTE.length - 1
    if (flat < (last ? HELM_REACH_M * 0.8 : 0.6)) {
      reached.push(label)
      reachedY.push(def.y)
      r++
      best = Infinity
      stuck = 0
      continue
    }
    if (flat < best - 0.05) (best = flat), (stuck = 0)
    else stuck++
    const up = w.up
    const to = target.sub(w.position)
    to.addScaledVector(up, -to.dot(up))
    if (to.lengthSq() > 1e-8) w.heading.copy(to.normalize())
    await step({ forward: last && flat < 1.5 ? 0.4 : 1, right: 0, jump: false, run: false })
  }
  // the close pass: his body moved into the pass's scene at its place in station metres, and back after
  const fig = surface.figure!.group
  const figBody = fig.position.clone()
  const scene = new Scene()
  const undo = ashore.closePass.extras!(scene)
  const inPass = fig.parent === scene
  const figStation = fig.position.clone()
  const expected = view.bodyToStation(figBody.clone())
  const closeErr = figStation.distanceTo(expected)
  undo()
  const closeBack = fig.parent === surface.scene && fig.position.equals(figBody)
  ashore.toDef(ashore.feet(feet), def)
  const atBed = { flat: Math.hypot(def.x - HELM_STAND[0], def.z - HELM_STAND[2]), dy: def.y - HELM_STAND[1] }
  ashore.back()
  const decksAfter = surface.physics.hasBoxes(TERN_DECKS_KEY)
  const sparsAfter = surface.physics.hasBoxes(TERN_SPARS_KEY)
  view.dispose()
  surface.dispose()
  mount.dispose()
  return { site, water, inPass, closeErr, closeBack, reachedY, out, settle, fromFoot, footGap, upDeg, groundedOut, walked, walkSteps: k, groundedAfterWalk, reached, maxDefY, atBed, herDrift, camErr, camErrNoSpin, deepest, decksAfter, sparsOut, sparsAfter, heldSteps: surface.pawn.heldSteps }
}

describe('H4.5 step out / back in: landed, he leaves the Tern and walks back to the helm', () => {
  beforeAll(loadHeightmaps)

  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL], ['PS', comboProfile(combination('PS'))]] as const) {
    it(`${name}: steps out at the board's foot, walks 10 m, walks back up the board to the bed`, async () => {
      const r = (await stepOut(profile)) as Exclude<Awaited<ReturnType<typeof stepOut>>, { grounded: boolean }>
      console.info(
        `[step out] ${name}: out ${r.out}, settled in ${r.settle} steps (held ${r.heldSteps}); ${r.fromFoot.toFixed(2)} m from the board's foot along the ground ` +
          `(his feet ${r.footGap.toFixed(2)} m above it: its end in the ground), grounded ${r.groundedOut}, up ${r.upDeg.toFixed(3)}° off the vertical; walked ${r.walked.toFixed(1)} m in ${r.walkSteps} steps, ` +
          `grounded ${r.groundedAfterWalk}; back: ${r.reached.join(' → ')}; at the bed ${r.atBed.flat.toFixed(2)} m (dy ${r.atBed.dy.toFixed(2)}); ` +
          `her drift ${(r.herDrift * 1000).toFixed(2)} mm; camera round trip ${(r.camErr * 1000).toFixed(3)} mm (KP stale clock ${r.camErrNoSpin.toFixed(2)} m); close pass ${(r.closeErr * 1000).toFixed(4)} mm; deepest ${r.deepest.toFixed(2)} m into the ground`,
      )
      console.info(`[step out site] ${name}: ground under her ${r.site.herGround.toFixed(2)} m above sea, under the board's foot ${r.site.footGround.toFixed(2)} m; the ground in her frame: ${r.site.groundAt}; his height in her frame at each: ${r.reachedY.map((y) => y.toFixed(2)).join(', ')}`)
      expect(r.water).toBe(false)
      expect(r.out).toBe(true)
      expect(r.fromFoot).toBeLessThan(0.5)
      expect(r.groundedOut).toBe(true)
      expect(r.upDeg).toBeLessThan(1)
      expect(r.walked).toBeGreaterThanOrEqual(10)
      expect(r.groundedAfterWalk).toBe(true)
      expect(r.deepest).toBeLessThan(0.3)
      expect(r.reached).toEqual(ROUTE.map(([l]) => l))
      expect(aboard(r.reachedY)).toBe(true) // on her decks from the iris to the bed
      expect(r.atBed.flat).toBeLessThanOrEqual(HELM_REACH_M)
      expect(Math.abs(r.atBed.dy)).toBeLessThanOrEqual(1.5)
      expect(r.herDrift).toBeLessThan(0.005)
      expect(r.camErr).toBeLessThan(0.001)
      expect(r.camErrNoSpin).toBeGreaterThan(0.1) // KNOWN POSITIVE: taken over on last step's clock the eye misses (toy 0.44 m), 100× the gate
      expect(r.decksAfter).toBe(false)
      expect(r.sparsOut).toBe(true)
      expect(r.sparsAfter).toBe(false)
      expect([r.inPass, r.closeBack]).toEqual([true, true]) // his body drawn with her, then back in the surface scene
      expect(r.closeErr).toBeLessThan(1e-6)
    }, 600_000)

    it(`${name}: KNOWN POSITIVE: with her decks left out he walks the route on the ground, not on her decks`, async () => {
      const r = (await stepOut(profile, 'no-decks')) as Exclude<Awaited<ReturnType<typeof stepOut>>, { grounded: boolean }>
      console.info(`[step out KP decks] ${name}: reached ${r.reached.join(' → ') || 'nothing'}; highest ${r.maxDefY.toFixed(2)} m in her frame (her deck at 2 m); at each: ${r.reachedY.map((y) => y.toFixed(2)).join(', ')}`)
      expect(r.reached).toEqual(ROUTE.map(([l]) => l)) // the whole route walked (not stuck at the board)
      expect(aboard(r.reachedY)).toBe(false) // under her decks' place, on the ground
    }, 600_000)

    it(`${name}: landed on the sea he stays aboard (owner: "Yes, both"); KNOWN POSITIVE: the first build stood him on the water`, async () => {
      type Sea = { water: boolean; out: boolean; grounded: boolean; on: boolean; decks: boolean; t: number }
      const r = (await stepOut(profile, 'sea')) as unknown as Sea
      const kp = (await stepOut(profile, 'sea-allowed')) as unknown as Sea
      console.info(`[step out sea] ${name}: site t ${r.t.toFixed(0)} s; over water ${r.water}, stepped out ${r.out} (decks ${r.decks}); KP water allowed: out ${kp.out}, standing ${kp.grounded}`)
      expect([r.water, r.out, r.on, r.decks]).toEqual([true, false, false, false])
      expect([kp.out, kp.grounded]).toEqual([true, true])
    }, 600_000)
  }
})
