/**
 * The landing level assist (owner 2026-12-14, flying the readouts dev server, main + R5 + R6 WIP: "while connecting at low speeds during the landing
 * procedure. Autocorrect the position of the deck with a keel to bottom to properly assist landing shape on surface";
 * his screenshot: the Tern down on her struts 30–60° off level). Low and slow over the ground (`LEVEL_ASSIST_M`,
 * `LEVEL_ASSIST_MS`) her keel turns to the local vertical (gravity's, not the slope's) at `LEVEL_RATE`, V held or not.
 *
 * The flight: the Tern (her real hull) held on V from dock 3 down to `START_M` over the ground under the station, then
 * tipped 45° about her own right and sent down at 2 m/s:
 * - 'c': V let go, C held into the ground (his landing without V).
 * - 'v': V held on to the ground.
 *
 * Gates, toy and pseudo-real Earth:
 * - Landed, her mast within `MAX_TILT_DEG` of the local vertical at touchdown and 5 s after (she rests upright),
 *   touchdown ≤ 2.05 m/s. 'v': no smash.
 * - KNOWN POSITIVE (`BenchPilot.levelAssist` off, the build before): the 'c' landing comes down tilted (> 30°).
 * - He keeps the helm: under the assist a mouse turn of 40° turns her heading by 40° (± 2°, signed); a hover (keys up,
 *   not closing on the ground) keeps the tip he left her at (the assist acts only closing ≥ `LEVEL_ASSIST_CLOSING_MS`).
 * - 'v' is a regression gate (V levelled her before this change too): no known positive of its own.
 * - 'c' still counts its smash: the owner's rule "contact without v smashes her" (2026-12-12) is not this change's.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Group, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { BenchPilot, LEVEL_ASSIST_M } from '@/forge/pilot'
import { SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import { STATION_PILOT } from '@/modules/ternHelm'
import { mountTernBerth, ternBerthPose } from '@/station/ternBerth'
import { stationInPlanet } from '@/vehicles/carrierFrame'
import { hullPoints } from '@/vehicles/vesselHull'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { createToonRamp } from '@/render/palette'
import { loadHeightmaps } from '@/universe/heightmaps'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { UniverseFrames } from '@/universe/station'
import type { CameraMount, RigInput } from '@/player/CameraRig'
import { FEEL } from '@/universe/feel'
import { DescentView } from './descentView'

const DT = 1 / 60
const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }
/** Where the tilted approach starts, m over the ground (inside the assist's height). */
const START_M = 40
const TIP_DEG = 45
const CLOSE_MS = 2
const MAX_TILT_DEG = 5
/** The mouse turn under the assist, rad. */
const TURN_RAD = (40 * Math.PI) / 180

type Hands = 'c' | 'v' | 'turn' | 'hover'

async function tiltedLanding(profile: ScaleProfile, hands: Hands, assist = true) {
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
  const surface = await SurfaceLayer.create({ service, spec: planet, haze: false })
  const pilot = new BenchPilot(craft, hull.box.max.z - hull.box.min.z, () => 'full', { ...STATION_PILOT, frame: stationInPlanet(frames, sid, planet, () => clock.t) })
  pilot.levelAssist = assist
  pilot.ship.vel.set(0, 0, 0)
  pilot.engage()
  const view = new DescentView(surface, pilot, frames, sid, planet, () => clock.t, hull)
  const cam = new PerspectiveCamera(65, 16 / 9, 0.05, 400)
  const cm: CameraMount = { position: new Vector3(), target: new Vector3(), up: new Vector3() } as CameraMount
  const step = async (input: RigInput = IDLE) => {
    clock.t += DT
    pilot.applyInput(input, DT)
    node.local.position.copy(craft.position)
    mount.setGrounded(pilot.ship.landed)
    pilot.cameraMount(cm, DT)
    cam.position.copy(cm.position)
    cam.up.copy(cm.up)
    cam.lookAt(cm.target)
    cam.updateMatrixWorld()
    view.update(cam)
    if (service.pending > 0) await service.flush()
  }
  const up = () => pilot.ship.rel.clone().normalize()
  // her mast off the local vertical, degrees
  const tilt = () => (new Vector3(0, 1, 0).applyQuaternion(pilot.ship.object.quaternion).angleTo(up()) * 180) / Math.PI
  // her nose across the local horizontal, in the flight frame
  const heading = () => {
    const u = up()
    return new Vector3(0, 0, -1).applyQuaternion(pilot.ship.object.quaternion).projectOnPlane(u).normalize()
  }

  // V from dock 3 to the start height (levelled by V on the way)
  pilot.descend = true
  let i = 0
  for (; i < 60 * 120 && pilot.ship.altitude > START_M; i++) await step()
  if (!(pilot.ship.altitude <= START_M) || pilot.ship.landed) throw new Error(`no start: ${pilot.ship.altitude} m`)
  const startAlt = pilot.ship.altitude
  // tipped 45° about her own right, sent down at 2 m/s against the ground
  const right = new Vector3(1, 0, 0).applyQuaternion(pilot.ship.object.quaternion)
  pilot.level.premultiply(new Quaternion().setFromAxisAngle(right, (TIP_DEG * Math.PI) / 180))
  const g = pilot.ship.ground!
  g.velocity!(pilot.ship.rel, pilot.ship.vel).addScaledVector(up(), hands === 'hover' ? 0 : -CLOSE_MS)
  pilot.descend = hands === 'v'
  pilot.vertical = hands === 'c' || hands === 'turn' ? -1 : 0
  await step()
  pilot.ship.object.quaternion.copy(pilot.ship.targetOrientation) // the hull at the tip at once (it turns at ≤ 90°/s)
  const tippedAt = tilt()
  let turned = NaN
  let hoverTilt = NaN
  if (hands === 'turn') {
    // C held: 4 s down she is level, then he turns her with the mouse; her heading follows the turn, signed about the up
    for (let k = 0; k < 240 && !pilot.ship.landed; k++) await step()
    const h0 = heading()
    pilot.look(-TURN_RAD / FEEL.lookRadPerPx, 0)
    for (let k = 0; k < 60 && !pilot.ship.landed; k++) await step() // her turn rate (90°/s) lets her follow
    const h1 = heading()
    turned = (Math.atan2(h0.clone().cross(h1).dot(up()), h0.dot(h1)) * 180) / Math.PI
  }
  if (hands === 'hover') {
    // keys up, the ground holds her: a hover, not a landing; the assist leaves her tip (his pitch) alone
    for (let k = 0; k < 300; k++) await step()
    hoverTilt = tilt()
    pilot.vertical = -1
  }
  const smashes0 = pilot.smashes
  let n = 0
  for (; n < 60 * 60 && !pilot.ship.landed; n++) await step()
  const landed = pilot.ship.landed
  const atTouchdown = tilt()
  const touchdown = pilot.ship.touchdownSpeed
  const smashes = pilot.smashes - smashes0
  pilot.descend = false
  pilot.vertical = 0
  for (let k = 0; k < 300; k++) await step()
  const rested = tilt()
  const stayed = pilot.ship.landed
  view.dispose()
  surface.dispose()
  mount.dispose()
  pilot.dispose()
  return { startAlt, tippedAt, landed, atTouchdown, rested, stayed, touchdown, smashes, seconds: n * DT, turned, hoverTilt }
}

describe('the landing level assist: low and slow, she comes down keel to the ground', () => {
  beforeAll(loadHeightmaps)

  it(`the assist reaches ${LEVEL_ASSIST_M} m over the ground, the start (${START_M} m) is inside it`, () => {
    expect(START_M).toBeLessThan(LEVEL_ASSIST_M)
  })

  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL]] as const) {
    it(`${name}: KNOWN POSITIVE: without the assist, tipped ${TIP_DEG}° and landed on C, she comes down tilted`, async () => {
      const r = await tiltedLanding(profile, 'c', false)
      console.info(`[level KP] ${name}: tipped ${r.tippedAt.toFixed(1)}° at ${r.startAlt.toFixed(1)} m; landed ${r.landed} after ${r.seconds.toFixed(1)} s at ${r.touchdown.toFixed(2)} m/s, tilt ${r.atTouchdown.toFixed(1)}°, 5 s later ${r.rested.toFixed(1)}°; smashes ${r.smashes}`)
      expect(r.landed).toBe(true)
      expect(r.atTouchdown).toBeGreaterThan(30)
    }, 600_000)

    it(`${name}: tipped ${TIP_DEG}° and landed on C (no V), she touches down and rests within ${MAX_TILT_DEG}° of level`, async () => {
      const r = await tiltedLanding(profile, 'c')
      console.info(`[level C] ${name}: tipped ${r.tippedAt.toFixed(1)}° at ${r.startAlt.toFixed(1)} m; landed ${r.landed} after ${r.seconds.toFixed(1)} s at ${r.touchdown.toFixed(2)} m/s, tilt ${r.atTouchdown.toFixed(2)}°, 5 s later ${r.rested.toFixed(2)}° (landed ${r.stayed}); smashes ${r.smashes}`)
      expect(r.tippedAt).toBeGreaterThan(TIP_DEG - 5)
      expect(r.landed).toBe(true)
      expect(r.touchdown).toBeLessThanOrEqual(2.05)
      expect(r.atTouchdown).toBeLessThan(MAX_TILT_DEG)
      expect(r.stayed).toBe(true)
      expect(r.rested).toBeLessThan(MAX_TILT_DEG)
      expect(r.smashes).toBe(1) // the owner's rule, unchanged: contact without V smashes her
    }, 600_000)

    it(`${name}: tipped ${TIP_DEG}° with V held, she touches down and rests within ${MAX_TILT_DEG}° of level, no smash`, async () => {
      const r = await tiltedLanding(profile, 'v')
      console.info(`[level V] ${name}: tipped ${r.tippedAt.toFixed(1)}° at ${r.startAlt.toFixed(1)} m; landed ${r.landed} after ${r.seconds.toFixed(1)} s at ${r.touchdown.toFixed(2)} m/s, tilt ${r.atTouchdown.toFixed(2)}°, 5 s later ${r.rested.toFixed(2)}°; smashes ${r.smashes}`)
      expect(r.landed).toBe(true)
      expect(r.touchdown).toBeLessThanOrEqual(2.05)
      expect(r.atTouchdown).toBeLessThan(MAX_TILT_DEG)
      expect(r.rested).toBeLessThan(MAX_TILT_DEG)
      expect(r.smashes).toBe(0)
    }, 600_000)

    it(`${name}: under the assist he keeps the helm: a mouse turn of 40° turns her heading by 40°`, async () => {
      const r = await tiltedLanding(profile, 'turn')
      console.info(`[level turn] ${name}: heading turned ${r.turned.toFixed(2)}°; landed tilt ${r.atTouchdown.toFixed(2)}°`)
      expect(Math.abs(r.turned - 40)).toBeLessThan(2)
      expect(r.atTouchdown).toBeLessThan(MAX_TILT_DEG)
    }, 600_000)

    it(`${name}: a hover low over the ground (keys up) is not a landing: her tip stays as he left it`, async () => {
      const r = await tiltedLanding(profile, 'hover')
      console.info(`[level hover] ${name}: tipped ${r.tippedAt.toFixed(1)}°, after 5 s hovering ${r.hoverTilt.toFixed(1)}°; then C: landed tilt ${r.atTouchdown.toFixed(2)}°`)
      expect(Math.abs(r.hoverTilt - r.tippedAt)).toBeLessThan(1)
      expect(r.atTouchdown).toBeLessThan(MAX_TILT_DEG) // C makes it a landing: levelled
    }, 600_000)
  }
})
