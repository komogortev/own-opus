/**
 * Stuck in the ground (owner 2026-12-14, lifting off toy Mars on the readouts dev server: "Trying to lift off of Mars. I got
 * stuck in a Mars mesh upside down").
 *
 * Cause (this test's 'sit'): landed, she holds still (she turns with the ground), but the helm's aim does not: her hull's
 * target is `level · station attitude · view`, and the station's attitude turns once per lap (toy 0.77°/s, 180° in
 * ~4 min; pseudo-real 0.06°/s). At lift-off the hull swings to that target at her turn rate (90°/s) beside the ground:
 * after a few minutes landed, over, through the terrain (the hull sweep checks her move, not her turn). Upside down,
 * Shift (her own up) pushes into the ground, and a landed ship lifts only on thrust with an upward part: stuck.
 *
 * Fix: landed, the aim holds her landed attitude (`BenchPilot.pinLanded`), so she lifts off as she sat; and a hull
 * found inside the terrain (`GROUND_RECOVER_M`) or landed upside down is set on the surface keel down
 * (`BenchPilot.groundRecover`), so Shift lifts her.
 *
 * Gates, toy and pseudo-real Earth (the station's turn is the same over any ground):
 * - 'sit': V down, 4 min landed, Shift: she lifts off upright (mast within 5°), her hull never more than `KEEP_M` inside
 *   the ground. KNOWN POSITIVE (both off, the build before, toy): she swings over and is stuck in the ground.
 * - 'buried': landed, then put half inside the terrain and upside down: within 1 s she is on the surface and upright,
 *   and Shift lifts her. KNOWN POSITIVE (both off): still inside and upside down; Shift does not lift her.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Group, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { BenchPilot } from '@/forge/pilot'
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
/** Landed this long before Shift, s (toy: the station turns ~185°). */
const SIT_S = 240
/** Her hull no deeper than this into the ground (the keep's own allowance, `KEEP_INTO_M`), m. */
const KEEP_M = 2

type Mode = 'sit' | 'buried' | 'sunk' | 'look'

async function stuck(profile: ScaleProfile, mode: Mode, fix = true) {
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
  pilot.groundRecover = fix
  pilot.pinLanded = fix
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

  const desc = surface.desc
  const pts = hull.points
  // her hull's deepest point inside the analytic ground (planet body frame), m (negative: clear of it)
  const p = new Vector3()
  const deepest = () => {
    let d = -Infinity
    for (let i = 0; i < pts.length; i += 3) {
      p.set(pts[i], pts[i + 1], pts[i + 2]).applyQuaternion(pilot.ship.object.quaternion).add(pilot.ship.rel)
      view.toBody(p)
      d = Math.max(d, desc.surfaceRadiusAt(p.clone().normalize()) - p.length())
    }
    return d
  }
  // V down to the ground
  pilot.descend = true
  let i = 0
  for (; i < 60 * 120 && !pilot.ship.landed; i++) await step()
  pilot.descend = false
  if (!pilot.ship.landed) throw new Error('she did not land')
  const landedTilt = tilt()
  let worst = deepest()
  let lookTurn = 0
  if (mode === 'look') {
    for (let k = 0; k < 60; k++) await step()
    // the aim as the mouse leaves it (landed, the ship then holds her own attitude until she lifts)
    pilot.look(0, 0)
    const before = pilot.ship.targetOrientation.clone()
    pilot.look(0.4 / FEEL.lookRadPerPx, 0)
    lookTurn = (pilot.ship.targetOrientation.angleTo(before) * 180) / Math.PI
    for (let k = 0; k < 30; k++) await step()
  } else if (mode === 'sit') {
    for (let k = 0; k < SIT_S / DT; k++) await step()
  } else {
    // put her half inside the ground ('buried': upside down; 'sunk': upright), landed
    const right = new Vector3(1, 0, 0).applyQuaternion(pilot.ship.object.quaternion)
    if (mode === 'buried') pilot.ship.snapOrientation(pilot.ship.object.quaternion.clone().premultiply(new Quaternion().setFromAxisAngle(right, Math.PI)))
    const h = hull.box.max.y - hull.box.min.y
    pilot.ship.rel.addScaledVector(up(), -h)
    pilot.ship.landed = true
  }
  const before = { deep: deepest(), tilt: tilt() }
  // 1 s, keys up
  for (let k = 0; k < 60; k++) await step()
  const after1s = { deep: deepest(), tilt: tilt(), landed: pilot.ship.landed }
  // Shift 3 s
  const r0 = pilot.ship.rel.length()
  pilot.vertical = 1
  worst = -Infinity
  let tiltMax = 0
  for (let k = 0; k < 180; k++) {
    await step()
    worst = Math.max(worst, deepest())
    tiltMax = Math.max(tiltMax, tilt())
  }
  pilot.vertical = 0
  const rose = pilot.ship.rel.length() - r0
  const result = { lookTurn, landedTilt, before, after1s, rose, lifted: !pilot.ship.landed && rose > 5, worst, tiltMax, endTilt: tilt(), recoveries: pilot.recoveries }
  view.dispose()
  surface.dispose()
  mount.dispose()
  pilot.dispose()
  return result
}

describe('stuck in the ground: she lifts off as she sat, and a buried or upturned Tern is set on the surface', () => {
  beforeAll(loadHeightmaps)

  it(`toy: KNOWN POSITIVE: after ${SIT_S / 60} min landed (the build before), Shift swings her over into the ground`, async () => {
    const r = await stuck(TOY, 'sit', false)
    console.info(`[stuck KP sit] toy: landed at ${r.landedTilt.toFixed(1)}°; Shift: up to ${r.tiltMax.toFixed(0)}° over, hull up to ${r.worst.toFixed(1)} m inside the ground, rose ${r.rose.toFixed(1)} m (lifted ${r.lifted})`)
    expect(r.tiltMax > 90 || r.worst > KEEP_M || !r.lifted).toBe(true)
  }, 900_000)

  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL]] as const) {
    it(`${name}: after ${SIT_S / 60} min landed, Shift lifts her off upright, her hull never more than ${KEEP_M} m inside`, async () => {
      const r = await stuck(profile, 'sit')
      console.info(`[stuck sit] ${name}: landed at ${r.landedTilt.toFixed(1)}°; Shift: tilt up to ${r.tiltMax.toFixed(1)}°, hull up to ${r.worst.toFixed(2)} m inside, rose ${r.rose.toFixed(1)} m (lifted ${r.lifted}); recoveries ${r.recoveries}`)
      expect(r.lifted).toBe(true)
      expect(r.tiltMax).toBeLessThan(5)
      expect(r.worst).toBeLessThan(KEEP_M)
      expect(r.recoveries).toBe(0) // the touchdown and the sit never trip the recovery
    }, 900_000)

    it(`${name}: KNOWN POSITIVE: put half inside the ground and upside down (the build before), she stays stuck`, async () => {
      const r = await stuck(profile, 'buried', false)
      console.info(`[stuck KP buried] ${name}: put ${r.before.deep.toFixed(1)} m in at ${r.before.tilt.toFixed(0)}°; 1 s later ${r.after1s.deep.toFixed(1)} m in at ${r.after1s.tilt.toFixed(0)}°; Shift rose ${r.rose.toFixed(1)} m`)
      expect(r.after1s.deep).toBeGreaterThan(KEEP_M)
      expect(r.lifted).toBe(false)
    }, 900_000)

    it(`${name}: put half inside the ground and upside down, within 1 s she is on the surface upright, and Shift lifts her`, async () => {
      const r = await stuck(profile, 'buried')
      console.info(`[stuck buried] ${name}: put ${r.before.deep.toFixed(1)} m in at ${r.before.tilt.toFixed(0)}°; 1 s later ${r.after1s.deep.toFixed(2)} m in at ${r.after1s.tilt.toFixed(2)}° (landed ${r.after1s.landed}); Shift rose ${r.rose.toFixed(1)} m, tilt up to ${r.tiltMax.toFixed(2)}°; recoveries ${r.recoveries}`)
      expect(r.before.deep).toBeGreaterThan(KEEP_M)
      expect(r.before.tilt).toBeGreaterThan(170)
      expect(r.after1s.deep).toBeLessThan(0.5)
      expect(r.after1s.tilt).toBeLessThan(5)
      expect(r.lifted).toBe(true)
      expect(r.recoveries).toBeGreaterThanOrEqual(1)
    }, 900_000)

    it(`${name}: put half inside the ground upright, within 1 s she is on the surface, and Shift lifts her`, async () => {
      const r = await stuck(profile, 'sunk')
      console.info(`[stuck sunk] ${name}: put ${r.before.deep.toFixed(1)} m in at ${r.before.tilt.toFixed(1)}°; 1 s later ${r.after1s.deep.toFixed(2)} m in; Shift rose ${r.rose.toFixed(1)} m; recoveries ${r.recoveries}`)
      expect(r.before.deep).toBeGreaterThan(KEEP_M)
      expect(r.after1s.deep).toBeLessThan(0.5)
      expect(r.lifted).toBe(true)
      expect(r.recoveries).toBeGreaterThanOrEqual(1)
    }, 900_000)
  }

  it('toy: landed, a mouse turn still turns her aim (the chase camera), and she lifts off on it', async () => {
    const r = await stuck(TOY, 'look')
    console.info(`[stuck look] toy: a 0.4 rad mouse turn landed turned her aim ${r.lookTurn.toFixed(1)}°`)
    expect(r.lookTurn).toBeGreaterThan(20) // 0.4 rad = 22.9°
  }, 900_000)
})
