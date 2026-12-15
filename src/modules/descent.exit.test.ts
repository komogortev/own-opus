/**
 * PLAN S4 slice H4.3 exit test (`docs/plans/s4-handover.md`): a scripted descent from dock 3 to 50 m above the ground,
 * in the station scene's frame, on toy planet-a and pseudo-real Earth. The pilot flies in the planet's frame (H4.2);
 * the station camera is the helm's chase mount; the surface layer is the world's surface (a fixture service builds
 * its tiles each frame, as the worker would land them).
 *
 * Gates:
 * - She comes down to 50 m (KNOWN POSITIVE: the ship's old surface keep, tallest point + her length, holds her up).
 * - Below `ENTER_AT_M` (her height) the near pass draws within 3 frames: it starts only once the tile under the eye
 *   is fine enough for its height, so the detail must be there when she gets there (KNOWN POSITIVE: streaming only from `ENTER_AT_M` down leaves
 *   frames below it with no near pass). No frame below it without a tile under the eye.
 * - Once on, the near pass never drops out below `EXIT_AT_M` (no flicker).
 * - The two passes see from one eye: the surface camera, taken back to the star frame, is the station camera within
 *   1 mm and 1e-6 rad on every frame (KNOWN POSITIVE: the planet's spin left out puts it km off).
 * - Reported: the frame-to-frame eye step at the handover against the step before it, and the ground's height above
 *   sea level under the eye there.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { BenchPilot } from '@/forge/pilot'
import type { CameraMount } from '@/player/CameraRig'
import { SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import { STATION_PILOT } from '@/modules/ternHelm'
import { ternBerthPose } from '@/station/ternBerth'
import { stationInPlanet } from '@/vehicles/carrierFrame'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { loadHeightmaps } from '@/universe/heightmaps'
import { makePose } from '@/universe/frames'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { UniverseFrames, planetSpinAngle } from '@/universe/station'
import type { ShipInput } from '@/vehicles/Ship'
import { DescentView, ENTER_AT_M, EXIT_AT_M } from './descentView'

const DT = 1 / 60
const T0 = 5_000.25
const MM = 1e-3
const LENGTH = 40

interface Run {
  reached: number
  frames: number
  belowEnter: number
  uncoveredBelowEnter: number
  bareBelowEnter: number
  worstTurn: number
  dropouts: number
  worstSeam: number
  handoverStep: number
  stepBefore: number
  seaGap: number
  builds: number
}

async function descend(profile: ScaleProfile, opts: { keep?: boolean; preload?: boolean; spin?: boolean } = {}): Promise<Run> {
  const { keep = true, preload = true, spin = true } = opts
  const clock = { t: T0 }
  const frames = new UniverseFrames(profile.planets, profile.station)
  const sid = profile.station.id
  const planet = profile.station.parent
  const node = frames.carry('tern', sid)
  const craft = new Object3D()
  const berth = ternBerthPose()
  craft.position.set(...berth.position)
  craft.quaternion.set(...berth.quaternion)
  node.local.position.copy(craft.position)
  node.local.quaternion.copy(craft.quaternion)
  const pilot = new BenchPilot(craft, LENGTH, () => 'full', { ...STATION_PILOT, frame: stationInPlanet(frames, sid, planet, () => clock.t) })
  pilot.ship.vel.set(0, 0, 0)
  pilot.engage()
  const service = new ManualTileBuildService()
  const surface = await SurfaceLayer.create({ service, spec: planet, haze: false })
  const view = new DescentView(surface, pilot, frames, sid, planet, () => clock.t)
  if (!keep) pilot.ship.ground = null
  if (!spin) view.toBody = (v) => v // the known positive: the planet's turn left out
  if (!preload) {
    const update = view.update.bind(view)
    // stream only from the near pass's own threshold down
    view.update = (cam) => {
      const keepView = surface.viewFrom.bind(surface)
      if (view.last.altitude > ENTER_AT_M) surface.viewFrom = () => {}
      const r = update(cam)
      surface.viewFrom = keepView
      return r
    }
  }
  const cam = new PerspectiveCamera(65, 16 / 9, 0.05, 400)
  const mount: CameraMount = { position: new Vector3(), target: new Vector3(), up: new Vector3() } as CameraMount
  const sp = makePose()
  const pp = makePose()
  const thrust: ShipInput = { thrust: new Vector3() }
  const stationCamWorld = () => {
    frames.pose(sid, clock.t, sp)
    return cam.position.clone().applyQuaternion(sp.quaternion).add(sp.position)
  }
  const surfaceCamWorld = () => {
    frames.pose(planet.id, clock.t, pp)
    const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), planetSpinAngle(planet, clock.t))
    return surface.camera.position.clone().applyQuaternion(q).add(pp.position)
  }
  const run: Run = { reached: Infinity, frames: 0, belowEnter: 0, uncoveredBelowEnter: 0, bareBelowEnter: 0, worstTurn: 0, dropouts: 0, worstSeam: 0, handoverStep: 0, stepBefore: 0, seaGap: NaN, builds: 0 }
  let wasNear = false
  let lastEye: Vector3 | null = null
  let lastStep = 0
  for (let i = 0; i < 60 * 90; i++) {
    clock.t += DT
    // straight down at the cap: thrust along −radial in the planet's frame
    thrust.thrust.copy(pilot.ship.rel).normalize().negate()
    ;(pilot as unknown as { step(dt: number, input: ShipInput): void }).step(DT, thrust)
    node.local.position.copy(craft.position)
    pilot.cameraMount(mount, DT)
    cam.position.copy(mount.position)
    cam.up.copy(mount.up)
    cam.lookAt(mount.target)
    cam.updateMatrixWorld()
    const f = view.update(cam)
    if (service.pending > 0) await service.flush()
    run.frames++
    run.reached = Math.min(run.reached, f.altitude)
    if (f.altitude < ENTER_AT_M) {
      run.belowEnter++
      if (!f.covered) run.uncoveredBelowEnter++
      if (!f.near) run.bareBelowEnter++
    }
    if (wasNear && !f.near && f.altitude < EXIT_AT_M) run.dropouts++
    const eye = stationCamWorld()
    if (f.near) {
      run.worstSeam = Math.max(run.worstSeam, eye.distanceTo(surfaceCamWorld()))
      const spinQ = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), planetSpinAngle(planet, clock.t))
      const surfaceQ = surface.camera.quaternion.clone().premultiply(spinQ)
      const stationQ = cam.quaternion.clone().premultiply(sp.quaternion)
      run.worstTurn = Math.max(run.worstTurn, surfaceQ.angleTo(stationQ))
    }
    const bodyEye = surface.camera.position.clone() // the step is read in the planet's frame (the star frame adds its orbit)
    if (lastEye) {
      const step = bodyEye.distanceTo(lastEye)
      if (f.near && !wasNear && run.handoverStep === 0) {
        run.handoverStep = step
        run.stepBefore = lastStep
        run.seaGap = surface.camera.position.length() - planet.radiusM - f.eyeAltitude // the ground under the eye above sea level
      }
      lastStep = step
    }
    lastEye = bodyEye
    wasNear = f.near
    if (f.altitude <= 50) break
  }
  run.builds = service.built
  view.dispose()
  surface.dispose()
  return run
}

const GRADES: [string, ScaleProfile][] = [
  ['toy', TOY],
  ['pseudo-real', PSEUDO_REAL],
]

describe('H4.3 descent: dock 3 to 50 m, one mount', () => {
  beforeAll(loadHeightmaps)

  for (const [name, profile] of GRADES) {
    it(`${name}: KNOWN POSITIVE: the ship's old surface keep holds her far above 50 m`, async () => {
      const r = await descend(profile, { keep: false })
      console.info(`[descent KP keep] ${name}: lowest ${r.reached.toFixed(1)} m above the ground`)
      expect(r.reached).toBeGreaterThan(50) // fails the 50 m gate (her test hull is 40 m; the Tern's is 354 m)
    }, 120_000)

    it(`${name}: KNOWN POSITIVE: streaming only from ${ENTER_AT_M} m down leaves the eye over no tile`, async () => {
      const r = await descend(profile, { preload: false })
      console.info(`[descent KP preload] ${name}: ${r.bareBelowEnter} of ${r.belowEnter} frames below ${ENTER_AT_M} m with no near pass`)
      expect(r.bareBelowEnter).toBeGreaterThan(0)
    }, 120_000)

    it(`${name}: KNOWN POSITIVE: the planet's spin left out puts the surface camera off the station camera`, async () => {
      const r = await descend(profile, { spin: false })
      console.info(`[descent KP spin] ${name}: surface vs station eye ${r.worstSeam.toFixed(1)} m, ${r.worstTurn.toExponential(2)} rad`)
      expect(r.worstSeam).toBeGreaterThan(1)
    }, 120_000)

    it(`${name}: down to 50 m; below ${ENTER_AT_M} m tiles under the eye every frame; one eye for both passes`, async () => {
      const r = await descend(profile)
      console.info(
        `[descent] ${name}: lowest ${r.reached.toFixed(1)} m in ${(r.frames * DT).toFixed(1)} s; below ${ENTER_AT_M} m: ${r.belowEnter} frames, ${r.uncoveredBelowEnter} with no tile under the eye, ${r.bareBelowEnter} with no near pass; dropouts ${r.dropouts}; ` +
          `eye seam ${(r.worstSeam / MM).toExponential(2)} mm / ${r.worstTurn.toExponential(2)} rad; eye step at the handover ${r.handoverStep.toFixed(2)} m (before ${r.stepBefore.toFixed(2)} m); ground under the eye ${r.seaGap.toFixed(1)} m above sea level; ${r.builds} tile builds`,
      )
      expect(r.reached).toBeLessThanOrEqual(50)
      expect(r.belowEnter).toBeGreaterThan(60)
      expect(r.uncoveredBelowEnter).toBe(0)
      // the start may lag the threshold by the LOD's own refinement: pseudo-real starts 2 frames (≈ 20 m) late at this
      // descent rate; the known positive (streaming from 1 km) is bare all the way down
      expect(r.bareBelowEnter).toBeLessThanOrEqual(3)
      expect(r.dropouts).toBe(0)
      expect(r.worstSeam).toBeLessThan(MM)
      expect(r.worstTurn).toBeLessThan(1e-6)
    }, 120_000)
  }
})
