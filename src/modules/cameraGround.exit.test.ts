/**
 * The chase cameras stay over the ground (owner 2026-12-14: "I should not be seeing through the plenitude. Also, don't
 * allow camera to hop inside the sphere"). Both chases pull their boom in from the anchor until the camera stands
 * `CAMERA_GROUND_M` over the ground under it (`boomOverGround`): the helm's (anchor: her centre; it had no clamp) and the
 * walker's (anchor: his head; before, a radial lift to 0.6 m, which kept the height but could stand beyond a rise).
 *
 * Gates, toy and pseudo-real Earth:
 * - Helm chase, landed (V down), the mouse at either pitch stop, the wheel zoomed fully out: the camera never under
 *   `CAMERA_GROUND_M` over the ground (less 1 mm). KNOWN POSITIVE (`groundCamera` off, the build before): mouse up, it
 *   stands far under the ground.
 * - Walker on the steepest slope found, facing downhill (the ground behind him rises), his chase at either pitch stop:
 *   the same. KNOWN POSITIVE (toy, no clamp at all): under the ground; pseudo-real's ground is too gentle to put it
 *   under (reported).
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
import { makePose } from '@/universe/frames'
import { CAMERA_GROUND_M } from '@/universe/groundClamp'
import { SURFACE_PITCH_MAX, SURFACE_PITCH_MIN } from '@/layers/surface/SurfacePawn'
import type { PawnMount } from '@/layers/surface/SurfacePawn'

const DT = 1 / 60
const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }
/** Landed this long before Shift, s (toy: the station turns ~185°). */
const SIT_S = 240
/** Her hull no deeper than this into the ground (the keep's own allowance, `KEEP_INTO_M`), m. */
const KEEP_M = 2

async function helmCam(profile: ScaleProfile, pitchPx: number, fix = true) {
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
  pilot.groundCamera = fix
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
  // V down to the ground, then the mouse to its pitch stop and the wheel zoomed out
  pilot.descend = true
  for (let i = 0; i < 60 * 120 && !pilot.ship.landed; i++) await step()
  pilot.descend = false
  if (!pilot.ship.landed) throw new Error('she did not land')
  pilot.look(0, pitchPx)
  pilot.zoom(1e5)
  let lowest = Infinity
  const sp = makePose()
  const pp = makePose()
  const rel = new Vector3()
  for (let k = 0; k < 120; k++) {
    await step()
    // the camera's place, independently of the clamp's own chain (toFlight, radiusUnder): through the frame tree
    // (the station's pose, less the planet's) into the planet's turning frame, against its surface there
    frames.pose(sid, clock.t, sp)
    frames.pose(planet.id, clock.t, pp)
    rel.copy(cm.position).applyQuaternion(sp.quaternion).add(sp.position).sub(pp.position)
    view.toBody(rel)
    lowest = Math.min(lowest, rel.length() - surface.desc.surfaceRadiusAt(rel.clone().normalize()))
  }
  const r = { lowest }
  view.dispose()
  surface.dispose()
  mount.dispose()
  pilot.dispose()
  return r
}

/** The steepest land in a 2° grid: the most the ground rises over 15 m (toward `uphill`). */
function slopeSite(s: SurfaceLayer): { dir: Vector3; uphill: Vector3; rise: number } {
  const d = s.desc
  let best = { dir: new Vector3(), uphill: new Vector3(), rise: 0 }
  for (let lat = -70; lat <= 70; lat += 2) {
    for (let lon = 0; lon < 360; lon += 2) {
      const la = (lat * Math.PI) / 180
      const lo = (lon * Math.PI) / 180
      const dir = new Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo))
      const h0 = d.surfaceRadiusAt(dir)
      if (h0 - d.radius < 5) continue
      const t1 = new Vector3(0, 1, 0).cross(dir).normalize()
      const t2 = dir.clone().cross(t1)
      for (const t of [t1, t2, t1.clone().negate(), t2.clone().negate()]) {
        const q = dir.clone().multiplyScalar(d.radius).addScaledVector(t, 15).normalize()
        const rise = d.surfaceRadiusAt(q) - h0
        if (rise > best.rise) best = { dir, uphill: t.clone(), rise }
      }
    }
  }
  return best
}

async function walkerCam(profile: ScaleProfile, pitch: number, clamp: boolean) {
  const service = new ManualTileBuildService()
  const s = await SurfaceLayer.create({ service, spec: profile.station.parent, haze: false })
  const site = slopeSite(s)
  const start = site.dir.clone().multiplyScalar(s.desc.surfaceRadiusAt(site.dir))
  s.enter({ simTime: 0, camera: { position: start.toArray() as [number, number, number], quaternion: [0, 0, 0, 1] } })
  s.walker.placeAt(site.dir.clone(), site.uphill.clone().negate()) // facing downhill: the ground behind him rises
  s.pawn.groundCamera = clamp
  const out: PawnMount = { position: new Vector3(), target: new Vector3(), up: new Vector3() }
  const height = (p: Vector3) => p.length() - s.desc.surfaceRadiusAt(p.clone().normalize())
  let lowest = Infinity
  const step = async () => {
    s.tick(DT)
    s.frame(DT)
    if (service.pending > 0) await service.flush()
    s.pawn.pitch = pitch
    s.pawn.cameraMount(out, DT)
  }
  // full-detail ground under him and his feet on it, then the chase at rest
  for (let k = 0; k < 600 && !(s.groundReady && s.walker.grounded && k > 30); k++) await step()
  for (let k = 0; k < 120; k++) {
    await step()
    if (k > 30) lowest = Math.min(lowest, height(out.position))
  }
  const r = { lowest, rise: site.rise, grounded: s.walker.grounded }
  s.dispose()
  return r
}

describe('the chase cameras stay over the ground', () => {
  beforeAll(loadHeightmaps)
  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL]] as const) {
    it(`${name}: KNOWN POSITIVE: the helm chase landed, mouse fully up, zoomed out (the build before): under the ground`, async () => {
      const r = await helmCam(profile, -1e6, false)
      console.info(`[cam KP helm] ${name} mouse up: lowest ${r.lowest.toFixed(2)} m over the ground`)
      expect(r.lowest).toBeLessThan(0)
    }, 900_000)

    for (const [dir, px] of [['up', -1e6], ['down', 1e6]] as const) {
      it(`${name}: the helm chase landed, mouse fully ${dir}, zoomed out: at least ${CAMERA_GROUND_M} m over the ground`, async () => {
        const r = await helmCam(profile, px)
        console.info(`[cam helm] ${name} mouse ${dir}: lowest ${r.lowest.toFixed(3)} m over the ground`)
        expect(r.lowest).toBeGreaterThanOrEqual(CAMERA_GROUND_M - 1e-3)
      }, 900_000)
    }

    it(`${name}: KNOWN POSITIVE: the walker's chase on a slope facing downhill, pitch low, no clamp: under the ground`, async () => {
      const r = await walkerCam(profile, SURFACE_PITCH_MIN, false)
      console.info(`[cam KP walker] ${name}: ground rises ${r.rise.toFixed(1)} m over 15 m behind him; pitch ${SURFACE_PITCH_MIN}: lowest ${r.lowest.toFixed(2)} m over the ground`)
      if (name === 'toy') expect(r.lowest).toBeLessThan(0) // pseudo-real's ground is too gentle for it: reported
    }, 900_000)

    for (const pitch of [SURFACE_PITCH_MIN, SURFACE_PITCH_MAX]) {
      it(`${name}: the walker's chase on a slope facing downhill, pitch ${pitch}: at least ${CAMERA_GROUND_M} m over the ground`, async () => {
        const r = await walkerCam(profile, pitch, true)
        console.info(`[cam walker] ${name}: ground rises ${r.rise.toFixed(1)} m over 15 m; pitch ${pitch}: lowest ${r.lowest.toFixed(3)} m over the ground (grounded ${r.grounded})`)
        if (name === 'toy') expect(r.rise).toBeGreaterThan(6)
        expect(r.lowest).toBeGreaterThanOrEqual(CAMERA_GROUND_M - 1e-3)
      }, 900_000)
    }
  }
})
