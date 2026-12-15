/**
 * PLAN shared-frame A0 (`docs/plans/shared-frame.md`, owner 2026-12-14: "Merge the plan and start A0"): the frame
 * contract. Each conversion between the station's metres and a planet's (C1–C5, C7–C8 in the plan's table) equals the
 * frame tree's answer, `poseIn(frame, ref, t)`, within 0.01 mm and 1e-9 rad, on toy, pseudo-real and PS. Nothing is
 * rewired: the conversions run as they do in the game; only the tree is asked alongside.
 *
 * KNOWN POSITIVES (written before the first real run): the tree with the planet's spin turned the wrong way misses the
 * spin's conversions (C2–C5, C8) by more than 1 m; the tree without the station's turn misses C1 by more than 1 m; the
 * berth without its turn misses C7 by more than 1 m.
 *
 * True by construction, and said so (review of A0): "C1 station→star" composes the same chain as `worldPose`, so it is
 * 0 exactly; "C7 atBerth" is held to a frame the test builds from the same `ternBerthPose()` `atBerth` reads (its known
 * positive drops a turn the test added); "C2 toBody" calls the same `planetSpinAngle` on both sides, and only its
 * flipped-spin known positive gives it teeth. The others compare two different paths (C1 via star metres against the
 * common ancestor; C5 the ship's flight frame against her drawn group through `toCraft`).
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { BenchPilot } from '@/forge/pilot'
import { STATION_PILOT, atBerth } from '@/modules/ternHelm'
import { ternBerthPose } from '@/station/ternBerth'
import { stationInPlanet, stationInSystem } from '@/vehicles/carrierFrame'
import { loadHeightmaps } from '@/universe/heightmaps'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { combination, comboProfile } from '@/universe/combinations'
import { UniverseFrames, planetSpinAngle } from '@/universe/station'
import { CarriedFrame, SpinFrame, makePose, poseIn, type Frame, type Pose } from '@/universe/frames'
import { YACHT_TERN_DRAFT } from '@/entities/defs/yachtTernDraft'
import type { RigInput } from '@/player/CameraRig'
import type { SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import { DescentView } from './descentView'
import { TernAshore } from './ternAshore'

const DT = 1 / 60
const MAX_M = 1e-5 // 0.01 mm
const MAX_RAD = 1e-9
const KP_MIN_M = 1
const AHEAD: RigInput = { forward: 1, right: 0, jump: false, run: false }

/** A point in `pose`'s frame, in the frame `pose` is given in. */
const apply = (pose: Pose, p: Vector3) => p.clone().applyQuaternion(pose.quaternion).add(pose.position)
/** The angle between two orientations, rad (from the relative turn's vector part: no acos floor near 0). */
const angle = (a: Quaternion, b: Quaternion) => {
  const r = a.clone().invert().multiply(b)
  return 2 * Math.asin(Math.min(1, Math.hypot(r.x, r.y, r.z)))
}
const inverse = (p: Pose): Pose => {
  const q = p.quaternion.clone().invert()
  return { position: p.position.clone().negate().applyQuaternion(q), quaternion: q }
}

/** Station-metre points: the berth, the helm, and a kilometre out each way. */
const STATION_POINTS = [new Vector3(...ternBerthPose().position), new Vector3(0, 0, 0), new Vector3(1000, -400, 250), new Vector3(-3000, 1200, -800)]
/** Tern def points: her origin, the helm stand, the bow and a deck corner. */
const DEF_POINTS = [new Vector3(0, 0, 0), new Vector3(-1.0, 4.4, -29.8), new Vector3(0, 2, 40), new Vector3(6, 3.5, -12)]

function setup(profile: ScaleProfile, t0: number) {
  const clock = { t: t0 }
  const now = () => clock.t
  const frames = new UniverseFrames(profile.planets, profile.station)
  const sid = profile.station.id
  const planet = profile.station.parent
  const node = frames.carry('tern', sid)
  const craft = new Object3D()
  const berth = ternBerthPose()
  craft.position.set(...berth.position)
  craft.quaternion.set(...berth.quaternion)
  const pilot = new BenchPilot(craft, 40, () => 'full', { ...STATION_PILOT, frame: stationInPlanet(frames, sid, planet, now) })
  pilot.ship.vel.set(0, 0, 0)
  pilot.engage()
  for (let i = 0; i < 120; i++) {
    clock.t += DT
    pilot.applyInput(AHEAD, DT) // off the berth, turned and moving: not a trivial pose
  }
  node.local.position.copy(craft.position)
  node.local.quaternion.copy(craft.quaternion)
  const surface = { desc: { surfaceRadiusAt: () => 1 } } as unknown as SurfaceLayer // the conversions read no ground
  const view = new DescentView(surface, pilot, frames, sid, planet, now)
  const station = frames.node(sid)
  const planetFrame = frames.node(planet.id)
  const body = frames.body(planet.id)
  // the known positive's tree: the same planet turned the other way
  const wrongBody = new SpinFrame('wrong:body', planetFrame, (t) => -planetSpinAngle(planet, t))
  return { clock, frames, sid, planet, node, craft, pilot, view, station, planetFrame, body, wrongBody }
}

type Setup = ReturnType<typeof setup>

/** The largest position and angle misses of each conversion against the tree (`body`: the turning frame asked). */
function misses(s: Setup, body: Frame, stationTurn = true, berthTurn = true) {
  const t = s.clock.t
  const out: Record<string, { m: number; rad: number }> = {}
  const note = (k: string, m: number, rad = 0) => {
    const o = (out[k] ??= { m: 0, rad: 0 })
    o.m = Math.max(o.m, m)
    o.rad = Math.max(o.rad, rad)
  }
  const sIn = (f: Frame, ref: Frame) => poseIn(f, ref, t)
  const noTurn = (p: Pose): Pose => (stationTurn ? p : { position: p.position, quaternion: new Quaternion() })

  // C1: the flight frame ↔ the station (planet-centred, and the star's for H4.6)
  const inPlanet = stationInPlanet(s.frames, s.sid, s.planet, () => t)
  const inSystem = stationInSystem(s.frames, s.sid, s.frames.planets, () => t)
  const stInPl = noTurn(sIn(s.station, s.planetFrame))
  const stInRoot = noTurn(sIn(s.station, s.frames.system))
  for (const p of STATION_POINTS) {
    const q = new Quaternion().setFromAxisAngle(new Vector3(1, 2, 3).normalize(), 0.7)
    const a = p.clone()
    const qa = q.clone()
    inPlanet.toFlight(a, qa)
    note('C1 station→planet', a.distanceTo(apply(stInPl, p)), angle(qa, q.clone().premultiply(stInPl.quaternion)))
    const back = a.clone()
    inPlanet.toCraft(back)
    note('C1 planet→station', back.distanceTo(apply(inverse(stInPl), a)))
    const b = p.clone()
    inSystem.toFlight(b)
    note('C1 station→star', b.distanceTo(apply(stInRoot, p)))
  }

  // C2: planet-centred inertial → the planet's body frame (her place, and a point a radius out)
  const plInBody = sIn(s.planetFrame, body)
  for (const v of [s.pilot.ship.rel.clone(), new Vector3(1, 0.3, -0.2).normalize().multiplyScalar(s.planet.radiusM)]) {
    const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.3)
    const a = v.clone()
    const qa = q.clone()
    s.view.toBody(a, qa)
    note('C2 toBody', a.distanceTo(apply(plInBody, v)), angle(qa, q.clone().premultiply(plInBody.quaternion)))
  }

  // C3: the body frame → station metres (a point, a direction, an orientation)
  const bodyInSt = noTurn(sIn(body, s.station))
  for (const p of [new Vector3(...s.pilot.ship.rel.toArray()), new Vector3(0, s.planet.radiusM, 0)]) {
    note('C3 bodyToStation', s.view.bodyToStation(p.clone()).distanceTo(apply(bodyInSt, p)))
    const d = p.clone().normalize()
    note('C3 bodyToStation dir', s.view.bodyToStation(d.clone(), true).distanceTo(d.clone().applyQuaternion(bodyInSt.quaternion)) * s.planet.radiusM)
    const q = new Quaternion().setFromAxisAngle(d, 1.1)
    note('C3 bodyToStationQ', 0, angle(s.view.bodyToStationQ(q.clone()), q.clone().premultiply(bodyInSt.quaternion)))
  }

  // C4: the station's camera → the surface camera (the near pass)
  const cam = new PerspectiveCamera(65, 1.6, 0.1, 1e7)
  cam.position.copy(s.craft.position).add(new Vector3(3, 6, 14))
  cam.quaternion.setFromAxisAngle(new Vector3(0.2, 1, 0).normalize(), 0.4)
  cam.up.set(0, 1, 0).applyQuaternion(cam.quaternion)
  const eye = s.view.placeEye(cam, new PerspectiveCamera())
  const stInBody = noTurn(sIn(s.station, body))
  note('C4 placeEye', eye.position.distanceTo(apply(stInBody, cam.position)), angle(eye.quaternion, cam.quaternion.clone().premultiply(stInBody.quaternion)))
  note('C4 placeEye up', eye.up.distanceTo(cam.up.clone().applyQuaternion(stInBody.quaternion)) * s.planet.radiusM)

  // C5: her pose in the body frame (from the ship) against her node (from her drawn group)
  const herP = new Vector3()
  const herQ = new Quaternion()
  s.view.herPose(herP, herQ)
  const ternInBody = sIn(s.node, body)
  note('C5 herPose', herP.distanceTo(ternInBody.position), angle(herQ, ternInBody.quaternion))

  // C7: her def frame → station metres at the berth
  const berth = ternBerthPose()
  const atBerthFrame = new CarriedFrame('tern-at-berth', s.station)
  atBerthFrame.local.position.set(...berth.position)
  if (berthTurn) atBerthFrame.local.quaternion.set(...berth.quaternion)
  const defInSt = sIn(atBerthFrame, s.station)
  for (const p of DEF_POINTS) note('C7 atBerth', atBerth(p.toArray()).distanceTo(apply(defInSt, p)))

  // C8: her def frame ↔ the body frame at her pose (the step-out's)
  const ashore = new TernAshore(s.view, s.pilot, YACHT_TERN_DRAFT[0]!, [])
  s.view.herPose(ashore.herPosition, ashore.herQuaternion)
  for (const p of DEF_POINTS) {
    const inBody = ashore.fromDef(p.toArray())
    note('C8 fromDef', inBody.distanceTo(apply(ternInBody, p)))
    note('C8 toDef', ashore.toDef(inBody).distanceTo(apply(inverse(ternInBody), inBody)))
  }
  return out
}

const GRADES = [['toy', TOY], ['pseudo-real', PSEUDO_REAL], ['PS', comboProfile(combination('PS'))]] as const
const TIMES = [5_000.25, 2_500_000.5] // early, and a month of spin and orbit later

describe('shared-frame A0: every conversion equals the frame tree', () => {
  beforeAll(loadHeightmaps)

  for (const [name, profile] of GRADES) {
    for (const t0 of TIMES) {
      it(`${name}, t ${t0}: C1–C5 and C7–C8 within 0.01 mm and 1e-9 rad`, () => {
        const s = setup(profile, t0)
        const r = misses(s, s.body)
        console.info(`[A0] ${name} t ${t0}: ${Object.entries(r).map(([k, v]) => `${k} ${(v.m * 1000).toExponential(2)} mm ${v.rad.toExponential(1)} rad`).join('; ')}`)
        for (const [k, v] of Object.entries(r)) {
          expect(v.m, k).toBeLessThanOrEqual(MAX_M)
          expect(v.rad, k).toBeLessThanOrEqual(MAX_RAD)
        }
      })
    }

    it(`${name}: KNOWN POSITIVES: the spin turned the wrong way, the station or the berth without its turn, each misses by more than 1 m`, () => {
      const s = setup(profile, TIMES[0])
      const spin = misses(s, s.wrongBody)
      const turn = misses(s, s.body, false, false)
      console.info(`[A0 KP] ${name}: spin flipped ${['C2 toBody', 'C3 bodyToStation', 'C4 placeEye', 'C5 herPose', 'C8 fromDef'].map((k) => `${k} ${spin[k]!.m.toFixed(1)} m`).join(', ')}; no station turn C1 ${turn['C1 station→planet']!.m.toFixed(1)} m; no berth turn C7 ${turn['C7 atBerth']!.m.toFixed(1)} m`)
      for (const k of ['C2 toBody', 'C3 bodyToStation', 'C4 placeEye', 'C5 herPose', 'C8 fromDef']) expect(spin[k]!.m, k).toBeGreaterThan(KP_MIN_M)
      for (const k of ['C1 station→planet', 'C3 bodyToStation', 'C4 placeEye']) expect(turn[k]!.m, k).toBeGreaterThan(KP_MIN_M) // review: C3 and C4 carry the station's turn too
      expect(turn['C7 atBerth']!.m).toBeGreaterThan(KP_MIN_M)
    })
  }

  it('poseIn composes only up to the common ancestor: two frames under one planet never pass through star metres', () => {
    const frames = new UniverseFrames(PSEUDO_REAL.planets, PSEUDO_REAL.station)
    const a = frames.carry('a', PSEUDO_REAL.station.id)
    a.local.position.set(0.123456789, 0, 0)
    const b = frames.carry('b', PSEUDO_REAL.station.id)
    b.local.position.set(0, 0, 0.5)
    b.local.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2) // review: a ref that moves and turns
    const p = poseIn(a, b, 1e6, makePose())
    // a at (0.123456789, 0, 0) seen from b at (0, 0, 0.5) turned 90° about +Y: (0.5, 0, 0.123456789)
    expect(p.position.x).toBeCloseTo(0.5, 12)
    expect(p.position.z).toBeCloseTo(0.123456789, 12)
  })

  it('a carried frame may sit on a turning surface, and may not take its name (review of A0)', () => {
    const frames = new UniverseFrames(PSEUDO_REAL.planets, PSEUDO_REAL.station)
    const id = PSEUDO_REAL.station.parent.id
    const landed = frames.carry('landed', `${id}:body`)
    expect(landed.parent).toBe(frames.body(id))
    expect(() => frames.carry(`${id}:body`, PSEUDO_REAL.station.id)).toThrow(/turning frame/)
    expect(frames.pose(`${id}:body`, 10).position.length()).toBeGreaterThan(0)
  })
})
