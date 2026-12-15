/**
 * PLAN S4 slice H4.6 exit test, the PLAN §5 exit (`docs/plans/s4-handover.md`): take off from one planet and land on
 * another with no load screen. The Tern (her real hull, as the station mounts her) is held on V from dock 3 down to
 * planet-a, lifts off, climbs out of planet-a's SOI, crosses to planet-b (her ship's SOI bands hand her over, as in the
 * S3a exit), comes down on V and lands, on toy and on pseudo-real (Earth → Mars). The cruise is headless only (owner
 * 2026-12-13: "Test-only cruise"): on pseudo-real it is hours of the world's clock, stepped at `CRUISE_DT` while she is
 * farther than 3 SOI radii from both planets (no ground, no band to cross there), at 1/60 s everywhere else.
 *
 * Each planet's surface is its own part, asked for when she first locks to it (owner 2026-12-13: "Own part, built on SOI
 * entry"), from a fixture tile service built each step (as the worker would land them).
 *
 * Gates:
 * - Landed on planet-a, out of its SOI, locked to planet-b, landed there, no smash; touchdown ≤ 2.05 m/s on both.
 * - Each planet's surface asked for once (the mount count: one route, one part per planet, no scene switch).
 * - No load screen: below `ENTER_AT_M` over planet-b, at most 3 frames without the near pass (it starts on settled
 *   tiles, as in H4.3) and none without a tile under the eye (KNOWN POSITIVE: the part asked for only once she is down to
 *   `ENTER_AT_M`, the frames there go bare).
 * - Jitter at the largest coordinate (pseudo-real Earth, R 63.78 km; Mars 2.28e9 m from the star): landed, 10 s at rest
 *   move her drawn place (station metres, taken through the star frame) < 1 mm in the planet's body frame, on both
 *   planets (KNOWN POSITIVE: the same reading on the step before's clock misses by > 0.1 m: 0.43 m on toy planet-a, 61 km on Mars).
 * - Each planet's part asked once: structural (`PlanetViews` keeps one load per planet), recorded, no known positive.
 *   The plan's mount-count KP (the menu's scene switch) cannot be built: no surface scene exists for planet-b.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { BenchPilot } from '@/forge/pilot'
import { SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import { STATION_PILOT } from '@/modules/ternHelm'
import { mountTernBerth, ternBerthPose } from '@/station/ternBerth'
import { stationInSystem } from '@/vehicles/carrierFrame'
import { hullPoints } from '@/vehicles/vesselHull'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { createToonRamp } from '@/render/palette'
import { loadHeightmaps } from '@/universe/heightmaps'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { UniverseFrames, planetSpinAngle } from '@/universe/station'
import { makePose } from '@/universe/frames'
import type { CameraMount, RigInput } from '@/player/CameraRig'
import { ENTER_AT_M, type DescentFrame } from './descentView'
import { PlanetViews } from './planetViews'

const DT = 1 / 60
const CRUISE_DT = 0.5
const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }
const Y = new Vector3(0, 1, 0)
const FAR = 1e12 // a course this long is full thrust along it (`flyAutopilot`: course / cap, normalized)

type Variant = 'soi' | 'late-ask'

interface Leg {
  landed: boolean
  touchdown: number
  seconds: number
  drift: number
  stale: number
}

async function cross(profile: ScaleProfile, variant: Variant = 'soi', t0 = 5_000.25) {
  const clock = { t: t0 }
  const frames = new UniverseFrames(profile.planets, profile.station)
  const [a, b] = frames.planets as [(typeof frames.planets)[0], (typeof frames.planets)[0]]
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

  // each planet's surface, from a fixture tile service; the late-ask KP holds planet-b's back until she is low
  const services: ManualTileBuildService[] = []
  const surfaces: SurfaceLayer[] = []
  const asked = frames.bodies.map(() => 0) // the planets, then planet-a's Moon (H4.6b: asked with planet-a)
  let loading = 0
  let releaseLate: (() => void) | undefined
  const source = async (i: number) => {
    asked[i]!++
    loading++
    try {
      if (variant === 'late-ask' && i === 1) await new Promise<void>((r) => (releaseLate = r))
      const service = new ManualTileBuildService()
      services.push(service)
      const s = await SurfaceLayer.create({ service, spec: frames.bodies[i]!, haze: false })
      surfaces.push(s)
      return s
    } finally {
      loading--
    }
  }
  const pilot = new BenchPilot(craft, hull.box.max.z - hull.box.min.z, () => 'full', { ...STATION_PILOT, frame: stationInSystem(frames, sid, frames.bodies, () => clock.t) }) // as the helm (H4.6b: the moons too)
  pilot.ship.vel.set(0, 0, 0) // as the helm's take(): engage adds the station's velocity to hers
  pilot.engage()
  const views = new PlanetViews(pilot, frames, sid, source, () => clock.t, hull)
  await views.load(a.id)

  const cam = new PerspectiveCamera(65, 16 / 9, 0.05, 400)
  const cm: CameraMount = { position: new Vector3(), target: new Vector3(), up: new Vector3() } as CameraMount
  const pp = makePose()
  const planetAt = (id: string, t: number, out = new Vector3()) => out.copy(frames.pose(id, t, pp).position)
  const step = async (dt: number, input: RigInput = IDLE) => {
    clock.t += dt
    pilot.applyInput(input, dt)
    node.local.position.copy(craft.position)
    node.local.quaternion.copy(craft.quaternion)
    mount.setGrounded(pilot.ship.landed)
    pilot.cameraMount(cm, dt)
    cam.position.copy(cm.position)
    cam.up.copy(cm.up)
    cam.lookAt(cm.target)
    cam.updateMatrixWorld()
    const f = views.active?.update(cam)
    for (const s of services) if (s.pending > 0) await s.flush()
    if (loading > 0) await new Promise((r) => setTimeout(r, 0)) // a surface coming in
    return f
  }
  // her drawn place (the craft, station metres) in the planet's body frame, through the star frame's coordinates (1e9 m on
  // pseudo-real): the station's pose, less the planet's, turned back by its spin, all at the clock's time less `back`
  const sp = makePose()
  const drawnInBody = (spec: typeof a, back = 0) => {
    const t = clock.t - back
    frames.pose(sid, t, sp)
    const p = craft.position.clone().applyQuaternion(sp.quaternion).add(sp.position).sub(planetAt(spec.id, t))
    return p.applyAxisAngle(Y, -planetSpinAngle(spec, t))
  }

  /** V from where she is to the ground of the planet she is locked to; then 10 s at rest. */
  const landOn = async (spec: typeof a, watch?: (f: DescentFrame | undefined) => void): Promise<Leg> => {
    pilot.autopilot = 'off'
    pilot.descend = true
    let i = 0
    for (; i < 60 * 1800 && !pilot.ship.landed; i++) {
      const f = await step(DT)
      if (variant === 'late-ask' && releaseLate && pilot.ship.frame?.id === b.id && pilot.ship.altitude < ENTER_AT_M) releaseLate(), (releaseLate = undefined)
      watch?.(f)
    }
    pilot.descend = false
    const landed = pilot.ship.landed
    const touchdown = pilot.ship.touchdownSpeed
    if (!landed) return { landed, touchdown, seconds: i * DT, drift: NaN, stale: NaN }
    const b0 = drawnInBody(spec)
    for (let k = 0; k < 600 && pilot.ship.landed; k++) await step(DT)
    // KNOWN POSITIVE: the same reading on the step before's clock misses by the planet's orbital speed × dt
    return { landed, touchdown, seconds: i * DT, drift: drawnInBody(spec).distanceTo(b0), stale: drawnInBody(spec, DT).distanceTo(drawnInBody(spec)) }
  }

  // 1. down to planet-a from dock 3
  const legA = await landOn(a)

  // 2. lift off (Shift), then straight up out of planet-a's SOI
  const lift = { leftAt: NaN, seconds: 0 }
  pilot.vertical = 1
  for (let k = 0; k < 120; k++) await step(DT)
  pilot.vertical = 0
  const up = new Vector3()
  const dir = new Vector3()
  let k = 0
  for (; k < 60 * 600 && pilot.ship.frame?.id === a.id; k++) {
    pilot.autopilot = 'hold'
    pilot.course.copy(up.copy(pilot.ship.rel).normalize()).multiplyScalar(FAR)
    await step(DT)
  }
  lift.seconds = k * DT
  lift.leftAt = pilot.ship.frame === null ? pilot.ship.altitude : NaN

  // 3. across to planet-b: full thrust at where planet-b will be when she gets there (its place a crossing's time ahead)
  const cruise = { seconds: 0, steps: 0, coarse: 0 }
  const soiA = views.view(a.id) ? pilot.where.frame!.attractors()[0]!.soiRadius! : Infinity
  const soiB = pilot.where.frame!.attractors()[1]!.soiRadius!
  const her = new Vector3()
  const target = new Vector3()
  while (pilot.ship.frame?.id !== b.id && cruise.seconds < 3 * 24 * 3600) {
    her.copy(pilot.ship.worldPosition)
    let lead = 0
    for (let n = 0; n < 4; n++) lead = planetAt(b.id, clock.t + lead, target).distanceTo(her) / Math.max(pilot.ship.cap, 1)
    planetAt(b.id, clock.t + lead, target)
    pilot.autopilot = 'hold'
    pilot.course.copy(dir.subVectors(target, her).normalize()).multiplyScalar(FAR)
    const far = her.distanceTo(planetAt(a.id, clock.t)) > 3 * soiA && her.distanceTo(planetAt(b.id, clock.t)) > 3 * soiB
    const dt = far ? CRUISE_DT : DT
    if (far) cruise.coarse++
    await step(dt)
    cruise.seconds += dt
    cruise.steps++
  }
  const lockedB = pilot.ship.frame?.id === b.id
  const soiEntry = { altitude: pilot.ship.altitude, speed: pilot.ship.speed }

  // 4. down to planet-b on V: the near pass's frames below ENTER_AT_M
  const below = { frames: 0, bare: 0, uncovered: 0, groundInAt: NaN }
  const legB = lockedB
    ? await landOn(b, (f) => {
        if (Number.isNaN(below.groundInAt) && views.active === views.view(b.id) && views.active) below.groundInAt = pilot.ship.altitude
        if (pilot.ship.altitude >= ENTER_AT_M) return
        below.frames++
        if (!f?.near) below.bare++
        if (f && !f.covered) below.uncovered++
      })
    : { landed: false, touchdown: NaN, seconds: 0, drift: NaN, stale: NaN }
  const result = { legA, lift, cruise, lockedB, soiEntry, below, legB, asked: [...asked], smashes: pilot.smashes, onB: pilot.ship.frame?.id === b.id }
  views.dispose()
  for (const s of surfaces) s.dispose()
  mount.dispose()
  pilot.dispose()
  return result
}

describe('H4.6 take off → second planet: one route, no load screen', () => {
  beforeAll(loadHeightmaps)

  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL]] as const) {
    it(`${name}: KNOWN POSITIVE: planet-b's surface asked for only once she is down to ${ENTER_AT_M} m leaves bare frames`, async () => {
      const r = await cross(profile, 'late-ask')
      console.info(`[crossing KP late] ${name}: below ${ENTER_AT_M} m over planet-b ${r.below.frames} frames, ${r.below.bare} with no near pass; landed ${r.legB.landed}`)
      expect(r.below.bare).toBeGreaterThan(3)
    }, 1_200_000)

    it(`${name}: lands on planet-a, lifts off, crosses, lands on planet-b`, async () => {
      const r = await cross(profile)
      const mm = (m: number) => `${(m * 1000).toFixed(3)} mm`
      console.info(
        `[crossing] ${name}: planet-a landed ${r.legA.landed} in ${r.legA.seconds.toFixed(1)} s at ${r.legA.touchdown.toFixed(2)} m/s, 10 s at rest ${mm(r.legA.drift)} (KP stale clock ${r.legA.stale.toFixed(1)} m); ` +
          `out of its SOI at ${(r.lift.leftAt / 1000).toFixed(1)} km after ${r.lift.seconds.toFixed(1)} s; ` +
          `cruise ${(r.cruise.seconds / 3600).toFixed(2)} h (${r.cruise.steps} steps, ${r.cruise.coarse} at ${CRUISE_DT} s); ` +
          `into planet-b's SOI at ${(r.soiEntry.altitude / 1000).toFixed(1)} km, ${(r.soiEntry.speed / 1000).toFixed(2)} km/s relative; its ground in at ${(r.below.groundInAt / 1000).toFixed(1)} km; ` +
          `below ${ENTER_AT_M} m ${r.below.frames} frames, ${r.below.bare} with no near pass, ${r.below.uncovered} with no tile under the eye; ` +
          `planet-b landed ${r.legB.landed} in ${r.legB.seconds.toFixed(1)} s at ${r.legB.touchdown.toFixed(2)} m/s, 10 s at rest ${mm(r.legB.drift)} (KP stale clock ${r.legB.stale.toFixed(1)} m); ` +
          `surfaces asked ${r.asked.join(' / ')}; smashes ${r.smashes}`,
      )
      expect(r.legA.landed).toBe(true)
      expect(r.legA.touchdown).toBeLessThanOrEqual(2.05)
      expect(Number.isFinite(r.lift.leftAt)).toBe(true)
      expect(r.lockedB).toBe(true)
      expect(r.legB.landed).toBe(true)
      expect(r.onB).toBe(true)
      expect(r.legB.touchdown).toBeLessThanOrEqual(2.05)
      expect(r.smashes).toBe(0)
      // structural (one load per body in `PlanetViews`; the Moon asked with planet-a, H4.6b): no known positive, a record
      expect(r.asked).toEqual(profile.planets[0]!.moon ? [1, 1, 1] : [1, 1])
      expect(r.below.frames).toBeGreaterThan(60)
      expect(r.below.bare).toBeLessThanOrEqual(3)
      expect(r.below.uncovered).toBe(0)
      expect(r.below.groundInAt).toBeGreaterThan(ENTER_AT_M)
      expect(r.legA.drift).toBeLessThan(1e-3)
      expect(r.legB.drift).toBeLessThan(1e-3)
      expect(r.legA.stale).toBeGreaterThan(0.1) // KNOWN POSITIVES: the reading can miss (toy planet-a 0.43 m), 100× the gate
      expect(r.legB.stale).toBeGreaterThan(0.1)
    }, 1_200_000)
  }
})
