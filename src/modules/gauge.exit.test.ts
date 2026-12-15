/**
 * Readouts R1 exit (`docs/research/flight-readouts.md` §6; owner 2026-12-14: "Accept all eight", "start R1"): the
 * speed gauge reads her speed as a share of the top speed allowed where she is, measured against what she steers by.
 * Toy and pseudo-real, from dock 3's helm as the game flies her (the `releaseNearGround` harness):
 *
 *  1. near the station, sails folded, W held 6 s: the fill equals her speed relative to the station (`relSpeed`, the
 *     helm's own figure) ÷ 10 m/s within 1 %, and she reads full (≥ 0.95);
 *  2. sails raised, down on V to three heights (1,500 / 600 / 150 m), V let go, W held 1.5 s: the fill equals her
 *     speed over the ground under her (inertial minus the planet's ω × r, computed here) ÷ the altitude cap at her
 *     height (closing on the ground, at least her speed toward it ÷ its own limit, as in 4) within 1 %, and it says
 *     "over ground";
 *  3. at rest over the ground at 150 m (keys let go 3 s): the fill is under 1 %.
 *
 * 4. on V, at about 1,800 m: the fill is the larger of her speed over the ground ÷ the cap and her speed toward it ÷
 *    its own limit (the approach limit, the slide limit within 2 km; review of R1), and it reads full.
 *
 * KNOWN POSITIVES: (c) on V the cap alone reads her part-full; (a) a gauge against the raised rated top (24,000 m/s) reads under 1 % at 150 m while ours reads
 * over half; (b) at rest over the ground, a gauge measured against the planet's centre (the spin left in) reads over
 * 1 %, where ours reads under it.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { BenchPilot } from '@/forge/pilot'
import { SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import { STATION_PILOT } from '@/modules/ternHelm'
import { ternBerthPose } from '@/station/ternBerth'
import { stationInPlanet } from '@/vehicles/carrierFrame'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { loadHeightmaps } from '@/universe/heightmaps'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { UniverseFrames, planetSpinAngle } from '@/universe/station'
import { speedCap, SPEED_CAP_M } from '@/vehicles/shipPhysics'
import { GROUND_REACH_M, approachLimit, slideLimit } from '@/vehicles/Ship'
import { shipFill } from '@/vehicles/speedShare'
import { TERN_SLOW_MS, ternCap, type SpeedClass } from '@/vehicles/tern'
import type { RigInput } from '@/player/CameraRig'
import { DescentView } from './descentView'
import { gaugeReading, ternAgainst } from './gaugeReading'
import { MotionCue } from './motionCue'
import { cueInput } from './motionCueMount'
import { aimDistance, aimRay, markerPoints } from './flightMarkersMount'
import { BRACKETS, bracketTargets, lockReadout, sceneToWorld, selectBrackets, stationPointVelocity } from './bracketTargets'
import { herWorld, projectPoint } from './bracketsMount'
import { makeMount } from '@/player/CameraRig'

const DT = 1 / 60
const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }
const W: RigInput = { forward: 1, right: 0, jump: false, run: false }
const Y = new Vector3(0, 1, 0)
const HEIGHTS = [1_500, 600, 150]

async function foldedOnV(profile: ScaleProfile) {
  const clock = { t: 5_000.25 }
  const planet = profile.station.parent
  const frames = new UniverseFrames(profile.planets, profile.station)
  const sid = profile.station.id
  const node = frames.carry('tern', sid)
  const craft = new Object3D()
  const berth = ternBerthPose()
  craft.position.set(...berth.position)
  craft.quaternion.set(...berth.quaternion)
  node.local.position.copy(craft.position)
  node.local.quaternion.copy(craft.quaternion)
  let cls: SpeedClass = 'slow'
  const pilot = new BenchPilot(craft, 40, () => cls, { ...STATION_PILOT, frame: stationInPlanet(frames, sid, planet, () => clock.t) })
  pilot.ship.vel.set(0, 0, 0) // as `TernHelm.take`
  pilot.engage()
  const surface = await SurfaceLayer.create({ service: new ManualTileBuildService(), spec: planet, haze: false })
  const desc = surface.desc
  const view = new DescentView(surface, pilot, frames, sid, planet, () => clock.t)
  const toBody = (v: Vector3) => v.clone().applyAxisAngle(Y, -planetSpinAngle(planet, clock.t))
  const omega = planetSpinAngle(planet, clock.t + 1) - planetSpinAngle(planet, clock.t)
  const altitude = () => pilot.ship.rel.length() - desc.surfaceRadiusAt(toBody(pilot.ship.rel).normalize())
  const vGround = () => pilot.ship.vel.clone().sub(Y.clone().multiplyScalar(omega).cross(pilot.ship.rel))
  const step = (input: RigInput = IDLE) => {
    clock.t += DT
    pilot.applyInput(input, DT)
    node.local.position.copy(craft.position)
  }
  const reading = () => gaugeReading({ pilot: () => pilot, walker: () => { throw new Error('at the helm') }, runBoost: () => 1, cars: () => [] })

  // V with her sails folded (main 8f86d64, owner: "like falcon", "Downward only"): her way down obeys the full altitude
  // cap, the rest her folded cap. The share computed here from those caps; closing on the ground, at least its own limit.
  pilot.descend = true
  for (let i = 0; i < 60 * 60 * 3 && pilot.ship.altitude > 1_800; i++) step()
  const sh = pilot.ship
  const up = sh.rel.clone().normalize()
  const vg = vGround()
  const vr = vg.dot(up)
  const vt = vg.clone().addScaledVector(up, -vr).length()
  const fast = speedCap(sh.altitude, ternCap('full'))
  const slow = speedCap(sh.altitude, ternCap('slow'))
  let vMax = approachLimit(sh.altitude, sh.spec.minAccel)
  if (sh.altitude <= GROUND_REACH_M) vMax = Math.min(vMax, slideLimit(sh.altitude, vt, sh.spec.minAccel))
  const expect = Math.max(Math.hypot(vr / (vr < 0 ? fast : slow), vt / slow), -vr > 0 ? -vr / vMax : 0)
  // R2: the motion cue there, against her velocity over the ground computed here (the spin taken out), in the scene's axes
  const toScene = pilot.where.frame!.craftToFlightRotation(new Quaternion()).invert()
  const cue = new MotionCue()
  cue.update(1 / 60, cueInput(pilot, craft.position))
  const cueR = { kind: cue.kind, shown: cue.shown, along: cue.direction.dot(vg.clone().applyQuaternion(toScene).normalize()), withUp: cue.direction.dot(up.clone().applyQuaternion(toScene)) }
  cue.dispose()
  // R3: the helm's chase camera; the prograde marker back off the screen against her motion over the ground computed
  // here; the aim distance against a 1 m brute-force march along the same ray in the planet's frame
  const W = 1600, Hh = 900
  const cam = new PerspectiveCamera(60, W / Hh, 0.5, 1e7)
  const mount = pilot.cameraMount(makeMount(), 1)
  cam.position.copy(mount.position)
  cam.up.copy(mount.up)
  cam.lookAt(mount.target)
  cam.updateMatrixWorld()
  const travel = vg.clone().applyQuaternion(toScene).normalize()
  const m = markerPoints(pilot, cam, W, Hh)
  const back = (q: { x: number; y: number }, c: PerspectiveCamera = cam) => new Vector3((q.x / W) * 2 - 1, 1 - (q.y / Hh) * 2, 0.5).unproject(c).sub(c.position).normalize()
  const deg = (a: Vector3, b: Vector3) => (Math.acos(Math.min(1, a.dot(b))) * 180) / Math.PI
  const o = new Vector3(), d = new Vector3()
  aimRay(cam, o, d)
  const bruteAim = (c: PerspectiveCamera) => {
    const e = view.placeEye(c, new PerspectiveCamera())
    const ao = new Vector3(), ad = new Vector3()
    aimRay(c, ao, ad)
    ad.applyQuaternion(c.quaternion.clone().invert()).applyQuaternion(e.quaternion)
    const to = e.position.length() + desc.radius + desc.maxHeight
    const p = new Vector3()
    for (let s = 0; s <= to; s += 1) if (p.copy(e.position).addScaledVector(ad, s).length() <= desc.surfaceRadiusAt(p.clone().normalize())) return s
    return Infinity
  }
  // the same, by a route of its own (review of R3: `bruteAim` shares `placeEye`): her flight-frame place (`ship.rel`)
  // plus the camera's offset from her turned into the flight frame, then the planet's spin taken out (this test's toBody)
  const toFlight = toScene.clone().invert()
  const bruteOwn = (c: PerspectiveCamera) => {
    const ao = new Vector3(), ad = new Vector3()
    aimRay(c, ao, ad)
    const e = toBody(sh.rel.clone().add(c.position.clone().sub(craft.position).applyQuaternion(toFlight)))
    const dir = toBody(ad.clone().applyQuaternion(toFlight)).normalize()
    const p = new Vector3()
    const to = e.length() + desc.radius + desc.maxHeight
    for (let s = 0; s <= to; s += 1) if (p.copy(e).addScaledVector(dir, s).length() <= desc.surfaceRadiusAt(p.clone().normalize())) return s
    return Infinity
  }
  const down = cam.clone()
  down.up.copy(cam.up)
  down.lookAt(cam.position.clone().addScaledVector(up.clone().applyQuaternion(toScene), -1))
  down.updateMatrixWorld()
  // oblique: looking 14° off her way down, so the marker is on screen and the aim meets the ground at a slant
  const ob = cam.clone()
  ob.up.copy(cam.up)
  ob.lookAt(cam.position.clone().add(travel.clone().add(d.clone().multiplyScalar(0.25))))
  ob.updateMatrixWorld()
  const mo = markerPoints(pilot, ob, W, Hh)
  const aim = { chase: aimDistance(cam, [], [], view), chaseBrute: bruteAim(cam), down: aimDistance(down, [], [], view), downBrute: bruteAim(down), oblique: aimDistance(ob, [], [], view), obliqueBrute: bruteAim(ob), downOwn: bruteOwn(down), obliqueOwn: bruteOwn(ob) }
  const onScreen = !!mo.pro && mo.pro.x >= 0 && mo.pro.x <= W && mo.pro.y >= 0 && mo.pro.y <= Hh
  const markers = { proDeg: m.pro ? deg(back(m.pro), travel) : NaN, obliqueProDeg: mo.pro ? deg(back(mo.pro, ob), travel) : NaN, onScreen, retroShown: m.retro !== null, aimVsTravelDeg: deg(d, travel), aim }
  const base = { alt: sh.altitude, fill: pilot.gaugeFill(), expect, gear: reading().gear, down: -vr, across: vt, foldedOnly: vg.length() / slow, cue: cueR, markers }
  // R4: the tree's targets from the helm (the station's sphere a stand-in: the real one is the outside scene's), the
  // brackets from the chase camera, and the lock's figures against her and the Moon's own places a step apart
  const sphere = { center: new Vector3(), radius: 800 }
  const tgs = bracketTargets(frames, sid, sphere, clock.t)
  const helmCam = cam.clone() // the game's helm camera reaches 400 m (review of R4: the depth test lost every target)
  helmCam.far = 400
  helmCam.updateProjectionMatrix()
  const project = (q: Vector3) => projectPoint(helmCam, q, W, Hh)
  const pxPerRad = (cam.projectionMatrix.elements[5]! * Hh) / 2
  // boxes only: a body too large for one keeps a dot (owner, after the Moon lost its label), counted apart
  const tagged = selectBrackets(tgs, cam.position, project, pxPerRad).filter((g) => !g.dot)
  const moonCam = helmCam.clone()
  moonCam.lookAt(tgs.find((g) => g.cls === 'Moon')!.scene)
  moonCam.updateMatrixWorld()
  const projectMoon = (q: Vector3) => projectPoint(moonCam, q, W, Hh)
  const towardMoon = selectBrackets(tgs, moonCam.position, projectMoon, pxPerRad).filter((g) => !g.dot)
  const moonLocked = selectBrackets(tgs, moonCam.position, projectMoon, pxPerRad, tgs.find((g) => g.cls === 'Moon')!.id).find((g) => g.t.cls === 'Moon')
  const underHer = selectBrackets(tgs, cam.position, () => ({ x: 1, y: 1 }), pxPerRad, planet.id)[0]
  const moon = tgs.find((g) => g.cls === 'Moon')!
  const herP0 = new Vector3(), herV0 = new Vector3()
  herWorld(pilot, frames, sid, clock.t, herP0, herV0)
  const w0 = sceneToWorld(craft.position, frames.pose(sid, clock.t), new Vector3())
  const lock0 = lockReadout(moon.world.clone().sub(herP0), moon.velocity.clone().sub(herV0), moon.radius)
  const t0 = clock.t
  step()
  const w1 = sceneToWorld(craft.position, frames.pose(sid, clock.t), new Vector3())
  const herP1 = new Vector3(), herV1 = new Vector3()
  herWorld(pilot, frames, sid, clock.t, herP1, herV1)
  const moon1 = bracketTargets(frames, sid, sphere, clock.t).find((g) => g.id === moon.id)!
  const dt = clock.t - t0
  const fdV = w1.clone().sub(w0).divideScalar(dt)
  const lock1 = lockReadout(moon1.world.clone().sub(herP1), moon1.velocity.clone().sub(herV1), moon.radius)
  const brackets = {
    classes: [...new Set(tgs.map((g) => g.cls))].sort(),
    tagged: tagged.map((g) => `${g.t.name} ${(g.distance / 1000).toFixed(1)} km ${g.px.toFixed(1)} px`),
    count: tagged.length,
    towardMoon: towardMoon.map((g) => `${g.t.name} ${(g.distance / 1000).toFixed(1)} km ${g.px.toFixed(1)} px at ${g.x.toFixed(0)},${g.y.toFixed(0)}`),
    // every tag toward the Moon: its surface distance and its size under the cap; the Moon's own fate, and an
    // independent line-of-sight test (the planet's sphere across the eye→Moon segment)
    tagErr: Math.max(0, ...towardMoon.map((g) => Math.abs(g.distance - (g.t.scene.distanceTo(moonCam.position) - g.t.radius)))),
    tagPxMax: Math.max(0, ...towardMoon.map((g) => g.px)),
    tagCount: towardMoon.length,
    moonPx: moonLocked?.px ?? NaN,
    moonSeen: (() => {
      const m = tgs.find((g) => g.cls === 'Moon')!, pl = tgs.find((g) => g.id === planet.id)!
      const e = moonCam.position, d = m.scene.clone().sub(e).normalize(), s = pl.scene.clone().sub(e).dot(d)
      return !(s > 0 && e.clone().addScaledVector(d, s).distanceTo(pl.scene) < pl.radius)
    })(),
    moonTagged: towardMoon.some((g) => g.t.cls === 'Moon'),
    planetTagged: tagged.some((g) => g.t.id === planet.id),
    planetPx: underHer?.px ?? NaN,
    // the step's chord: the station's point at mid-step (it accelerates round the star: toy ~800 m/s²) plus her own
    // motion relative to it at the step's end (the integrator moves her at her end velocity)
    herVErr: fdV.distanceTo(stationPointVelocity(frames, sid, craft.position, (t0 + clock.t) / 2, new Vector3()).add(herV1).sub(stationPointVelocity(frames, sid, craft.position, clock.t, new Vector3()))),
    closingKp: lockReadout(moon.world.clone().sub(herP0), moon.velocity.clone().sub(stationPointVelocity(frames, sid, craft.position, t0, new Vector3())), moon.radius).closing,
    herVKp: fdV.distanceTo(stationPointVelocity(frames, sid, craft.position, clock.t, new Vector3())), // KP: the station's point alone
    closing: (lock0.closing + lock1.closing) / 2,
    closingFd: (lock0.distance - lock1.distance) / dt,
    lockTime: lock0.time,
  }
  const r = { ...base, brackets }
  view.dispose()
  surface.dispose()
  return r
}

async function fly(profile: ScaleProfile) {
  const clock = { t: 5_000.25 }
  const planet = profile.station.parent
  const frames = new UniverseFrames(profile.planets, profile.station)
  const sid = profile.station.id
  const node = frames.carry('tern', sid)
  const craft = new Object3D()
  const berth = ternBerthPose()
  craft.position.set(...berth.position)
  craft.quaternion.set(...berth.quaternion)
  node.local.position.copy(craft.position)
  node.local.quaternion.copy(craft.quaternion)
  let cls: SpeedClass = 'slow'
  const pilot = new BenchPilot(craft, 40, () => cls, { ...STATION_PILOT, frame: stationInPlanet(frames, sid, planet, () => clock.t) })
  pilot.ship.vel.set(0, 0, 0) // as `TernHelm.take`
  pilot.engage()
  const surface = await SurfaceLayer.create({ service: new ManualTileBuildService(), spec: planet, haze: false })
  const desc = surface.desc
  const view = new DescentView(surface, pilot, frames, sid, planet, () => clock.t)
  const toBody = (v: Vector3) => v.clone().applyAxisAngle(Y, -planetSpinAngle(planet, clock.t))
  const omega = planetSpinAngle(planet, clock.t + 1) - planetSpinAngle(planet, clock.t)
  const altitude = () => pilot.ship.rel.length() - desc.surfaceRadiusAt(toBody(pilot.ship.rel).normalize())
  const vGround = () => pilot.ship.vel.clone().sub(Y.clone().multiplyScalar(omega).cross(pilot.ship.rel))
  const step = (input: RigInput = IDLE) => {
    clock.t += DT
    pilot.applyInput(input, DT)
    node.local.position.copy(craft.position)
  }
  const reading = () => gaugeReading({ pilot: () => pilot, walker: () => { throw new Error('at the helm') }, runBoost: () => 1, cars: () => [] })

  // 1. near the station, folded, W held
  for (let i = 0; i < 6 * 60; i++) step(W)
  const station = { fill: pilot.gaugeFill(), expect: pilot.relSpeed / TERN_SLOW_MS, against: ternAgainst(pilot), gear: reading().gear }

  // 2. raised, down on V to each height, W held 1.5 s
  cls = 'full'
  const heights: { h: number; alt: number; fill: number; expect: number; against?: string; rated: number }[] = []
  // on V, closing on the ground: her speed toward it against its own limit (approach, and slide within the reach),
  // computed here from Ship's limits and the planet's ω × r; KP: the cap alone
  const descent: { alt: number; fill: number; expect: number; capOnly: number }[] = []
  /** The share expected over the ground, computed here: her speed over it ÷ the cap; closing on it, at least her speed toward it ÷ its own limit. */
  const expected = () => {
    const sh = pilot.ship
    const up = sh.rel.clone().normalize()
    const vg = vGround()
    const inward = -vg.dot(up)
    const cap = speedCap(sh.altitude, ternCap('full'))
    let vMax = approachLimit(sh.altitude, sh.spec.minAccel)
    if (sh.altitude <= GROUND_REACH_M) vMax = Math.min(vMax, slideLimit(sh.altitude, vg.clone().addScaledVector(up, -vg.dot(up)).length(), sh.spec.minAccel))
    return { share: Math.max(vg.length() / cap, inward > 0 ? inward / vMax : 0), capOnly: shipFill(vg, cap, cap, null) }
  }
  const sampleDescent = () => {
    const e = expected()
    descent.push({ alt: pilot.ship.altitude, fill: pilot.gaugeFill(), expect: e.share, capOnly: e.capOnly })
  }
  for (const h of HEIGHTS) {
    pilot.descend = true
    for (let i = 0; i < 60 * 60 * 3 && altitude() > h; i++) {
      step()
      if (h === HEIGHTS[0] && pilot.ship.altitude <= 1_800 && descent.length === 0) sampleDescent()
    }
    pilot.descend = false
    for (let i = 0; i < 90; i++) step(W)
    heights.push({ h, alt: altitude(), fill: pilot.gaugeFill(), expect: expected().share, against: ternAgainst(pilot), rated: vGround().length() / SPEED_CAP_M.max })
  }
  const gear = reading().gear

  // 3. at rest over the ground
  for (let i = 0; i < 3 * 60; i++) step()
  const cap = speedCap(pilot.ship.altitude, ternCap('full'))
  // R2 (review): the cue's own velocity at rest, not only its stop share; KNOWN POSITIVE (b) her velocity against the
  // planet's centre (the spin left in)
  const restV = pilot.motionInCraft(new Vector3())!.length()
  const rest = { fill: pilot.gaugeFill(), vsPlanet: pilot.ship.vel.length() / cap, against: ternAgainst(pilot), cueV: restV, spinV: pilot.ship.vel.length() }

  view.dispose()
  surface.dispose()
  return { station, heights, gear, rest, descent }
}

describe('readouts R1: the speed gauge at the helm', () => {
  beforeAll(loadHeightmaps)
  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL]] as const) {
    it(`${name}: the fill is her speed ÷ the cap where she is, against what she steers by; KPs fail it`, async () => {
      const r = await fly(profile)
      console.info(`[gauge] ${name} station: fill ${r.station.fill.toFixed(4)} vs ${r.station.expect.toFixed(4)} (${r.station.gear} · ${r.station.against})`)
      for (const x of r.heights)
        console.info(`[gauge] ${name} ${x.h} m (at ${x.alt.toFixed(0)} m): fill ${x.fill.toFixed(4)} vs ${x.expect.toFixed(4)} (${x.against}); KP rated top ${(x.rated * 100).toFixed(3)} %`)
      for (const d of r.descent) console.info(`[gauge] ${name} on V at ${d.alt.toFixed(0)} m: fill ${d.fill.toFixed(4)} vs ${d.expect.toFixed(4)}; KP the cap alone ${d.capOnly.toFixed(4)}`)
      console.info(`[gauge] ${name} at rest: fill ${(r.rest.fill * 100).toFixed(3)} %; KP against the planet ${(r.rest.vsPlanet * 100).toFixed(2)} %; cue's velocity ${r.rest.cueV.toFixed(4)} m/s, KP against the planet ${r.rest.spinV.toFixed(1)} m/s`)

      expect(r.station.against).toBe('to station')
      expect(r.station.gear).toBe('folded')
      expect(Math.abs(r.station.fill - r.station.expect)).toBeLessThan(0.01)
      expect(r.station.fill).toBeGreaterThan(0.95)
      expect(r.gear).toBe('sails')
      for (const x of r.heights) {
        expect(x.against).toBe('over ground')
        expect(Math.abs(x.fill - x.expect)).toBeLessThan(0.01)
      }
      const low = r.heights[r.heights.length - 1]!
      expect(low.fill).toBeGreaterThan(0.5)
      expect(low.rated).toBeLessThan(0.01) // KNOWN POSITIVE (a)
      expect(r.descent.length).toBe(1)
      const d = r.descent[0]!
      expect(Math.abs(d.fill - d.expect)).toBeLessThan(0.01)
      expect(d.fill).toBeGreaterThan(0.9) // on V she closes at her limit: the gauge reads full
      expect(d.capOnly).toBeLessThan(0.9) // KNOWN POSITIVE (c): the cap alone reads her limit as part-full
      expect(r.rest.fill).toBeLessThan(0.01)
      expect(r.rest.vsPlanet).toBeGreaterThan(0.01) // KNOWN POSITIVE (b)
      expect(r.rest.cueV).toBeLessThan(0.05) // R2: at rest over the ground the field stands still (and the share stops it)
      expect(r.rest.spinV).toBeGreaterThan(1)
    }, 240_000)

    it(`${name}: folded on V the gear word names the fast way down and the fill reads against it (merge of 8f86d64)`, async () => {
      const r = await foldedOnV(profile)
      console.info(`[gauge V folded] ${name} at ${r.alt.toFixed(0)} m: down ${r.down.toFixed(1)} m/s, across ${r.across.toFixed(1)} m/s; fill ${r.fill.toFixed(4)} vs ${r.expect.toFixed(4)}, gear ${r.gear}; KP against the folded cap alone ${r.foldedOnly.toFixed(2)}`)
      expect(r.gear).toBe('vdown')
      expect(Math.abs(r.fill - r.expect)).toBeLessThan(0.01)
      expect(r.fill).toBeGreaterThan(0.9)
      expect(r.foldedOnly).toBeGreaterThan(2) // KNOWN POSITIVE (d): the folded cap alone reads her many times over full
      // R2: wind, along her motion over the ground, nearly straight down (V); the strokes stream up past her
      console.info(`[cue V folded] ${name}: ${r.cue.kind}, ${r.cue.shown} strokes, along her motion ${r.cue.along.toFixed(5)}, with the vertical ${r.cue.withUp.toFixed(3)}`)
      expect(r.cue.kind).toBe('wind')
      expect(r.cue.shown).toBeGreaterThan(100)
      expect(r.cue.along).toBeGreaterThan(0.9999)
      expect(r.cue.withUp).toBeLessThan(-0.95)
      // R3: prograde within 0.5° of her motion; the figure equal to the ray hit within 1 m (chase aim and straight down)
      const k = r.markers
      console.info(`[markers V folded] ${name}: prograde ${k.proDeg.toFixed(4)}° off her motion (KP the aim ${k.aimVsTravelDeg.toFixed(1)}° off); aim chase ${k.aim.chase.toFixed(2)} m vs ${k.aim.chaseBrute} m, straight down ${k.aim.down.toFixed(2)} vs ${k.aim.downBrute} m (her height ${r.alt.toFixed(1)} m)`)
      console.info(`[markers V folded] ${name} oblique: prograde ${k.obliqueProDeg.toFixed(4)}° off, on screen ${k.onScreen}; aim ${k.aim.oblique.toFixed(2)} m vs ${k.aim.obliqueBrute} m`)
      expect(k.proDeg).toBeLessThan(0.5)
      expect(k.onScreen).toBe(true)
      expect(k.obliqueProDeg).toBeLessThan(0.5)
      expect(Number.isFinite(k.aim.oblique)).toBe(true)
      expect(Math.abs(k.aim.oblique - k.aim.obliqueBrute)).toBeLessThanOrEqual(1)
      expect(k.aimVsTravelDeg).toBeGreaterThan(0.5) // KNOWN POSITIVE: a marker at the crosshair would fail
      for (const [got, want] of [[k.aim.chase, k.aim.chaseBrute], [k.aim.down, k.aim.downBrute]] as const) {
        expect(Number.isFinite(got)).toBe(Number.isFinite(want))
        if (Number.isFinite(want)) expect(Math.abs(got - want)).toBeLessThanOrEqual(1)
      }
      expect(Number.isFinite(k.aim.down)).toBe(true) // KNOWN POSITIVE: straight down there is ground
      // R4: the world's kinds, at most six, none on the planet under her (large on screen), her world velocity and the
      // Moon's closing speed against their own places a step apart
      const b = r.brackets
      console.info(`[brackets V folded] ${name}: kinds ${b.classes.join(', ')}; ${b.count} tagged: ${b.tagged.join('; ')}; the planet under her ${b.planetPx.toFixed(0)} px, tagged ${b.planetTagged}; her world velocity off the step's own by ${b.herVErr.toFixed(4)} m/s (KP without her motion ${b.herVKp.toFixed(1)}); Moon closing ${b.closing.toFixed(3)} vs ${b.closingFd.toFixed(3)} m/s (KP from the station's point ${b.closingKp.toFixed(1)}), time ${b.lockTime === null ? 'opening' : (b.lockTime / 60).toFixed(1) + ' min'}`)
      expect(b.classes).toEqual(['Dock', 'Moon', 'Planet', 'Station'])
      expect(b.count).toBeLessThanOrEqual(BRACKETS.max)
      expect(b.planetTagged).toBe(false)
      console.info(`[brackets V folded] ${name} toward the Moon: ${b.towardMoon.join('; ')}`)
      console.info(`[brackets V folded] ${name} the Moon: ${b.moonSeen ? `in sight, ${b.moonPx.toFixed(1)} px` : 'behind the planet (own line-of-sight test)'}, tagged ${b.moonTagged}`)
      expect(b.tagErr).toBeLessThan(1e-6)
      expect(b.tagPxMax).toBeLessThanOrEqual(BRACKETS.maxPx)
      expect(b.moonTagged).toBe(b.moonSeen && b.moonPx <= BRACKETS.maxPx) // in sight and small, or not tagged
      expect(Number.isNaN(b.moonPx)).toBe(!b.moonSeen) // locked it stays only while in sight
      if (name === 'toy') expect(b.tagCount).toBeGreaterThan(0) // KNOWN POSITIVE: the real tree gives a bracket (Planet b)
      expect(b.planetPx).toBeGreaterThan(BRACKETS.maxPx) // KNOWN POSITIVE: it is large on screen
      expect(b.herVErr).toBeLessThan(0.2)
      expect(b.herVKp).toBeGreaterThan(100)
      expect(Math.abs(b.closing - b.closingFd)).toBeLessThan(0.5)
      expect(Math.abs(b.closingKp - b.closingFd)).toBeGreaterThan(5) // KNOWN POSITIVE: closing on the station's point, not her
      console.info(`[markers V folded] ${name} own route: down ${k.aim.down.toFixed(2)} vs ${k.aim.downOwn} m, oblique ${k.aim.oblique.toFixed(2)} vs ${k.aim.obliqueOwn} m`)
      expect(Math.abs(k.aim.down - k.aim.downOwn)).toBeLessThanOrEqual(1)
      expect(Math.abs(k.aim.oblique - k.aim.obliqueOwn)).toBeLessThanOrEqual(1)
    }, 240_000)
  }
})
