/**
 * PLAN S4 slice H4.6b exit test (`docs/plans/s4-handover.md`): from planet-a to the Moon and back out. The Tern (her
 * real hull, as the station mounts her) leaves dock 3 in planet-a's frame, flies to the Moon (her ship's SOI bands hand
 * her to it: owner 2026-12-14, "Laplace radius"), comes down on V and lands (she feels its gravity: "Yes, inside its
 * SOI"), rests 10 s, lifts off and climbs straight up out of the Moon's SOI, on toy and on pseudo-real (P1: the Moon at
 * its real distance × 1/100, 3,844 km). The cruise is headless (as H4.6's): stepped at `CRUISE_DT` while she is far from
 * the Moon and high over planet-a, at 1/60 s everywhere else.
 *
 * Gates:
 * - Locked to the Moon, landed on it, no smash; touchdown ≤ 2.05 m/s.
 * - The Moon's surface asked for once, its own part (by its index after the planets).
 * - No bare frame: below `ENTER_AT_M` over the Moon, at most 3 frames without the near pass, none without a tile under
 *   the eye (H4.6's gate).
 * - Landed, 10 s at rest move her drawn place < 1 mm in the Moon's body frame (it turns: tidally locked).
 * - Out of the Moon's SOI she is in planet-a's frame, not the star's. KNOWN POSITIVE: with flat bands (`Ship.nest`
 *   off), the same climb drops her into the star's frame inside planet-a's SOI.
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
import { YACHT_TERN_DRAFT, YACHT_TERN_DRAFT_DOORS } from '@/entities/defs/yachtTernDraft'
import { ENTER_AT_M, type DescentFrame } from './descentView'
import { PlanetViews } from './planetViews'
import { TernAshore } from './ternAshore'

const DT = 1 / 60
const CRUISE_DT = 0.5
const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }
const Y = new Vector3(0, 1, 0)
const FAR = 1e12
/** A moon's surface takes this many steps to come in (5 s: as the worker builds it, not within a step). */
const MOON_LATENCY = 300
const DEF = YACHT_TERN_DRAFT[0]!

type Variant = 'nested' | 'flat' | 'late-ask'

async function moonTrip(profile: ScaleProfile, variant: Variant = 'nested', t0 = 5_000.25) {
  const nest = variant !== 'flat'
  const clock = { t: t0 }
  const frames = new UniverseFrames(profile.planets, profile.station)
  const a = frames.planets[0]!
  const moon = frames.bodies.find((b) => b.id === a.moon?.id)
  if (!moon) throw new Error(`${profile.label}: planet-a has no moon`)
  const moonIndex = frames.bodies.indexOf(moon)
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

  const services: ManualTileBuildService[] = []
  const surfaces: SurfaceLayer[] = []
  const asked = frames.bodies.map(() => 0)
  let loading = 0
  const waiting: { n: number; go: () => void }[] = []
  const source = async (i: number) => {
    asked[i]!++
    loading++
    try {
      if (i === moonIndex) await new Promise<void>((go) => waiting.push({ n: MOON_LATENCY, go }))
      const service = new ManualTileBuildService()
      services.push(service)
      const s = await SurfaceLayer.create({ service, spec: frames.bodies[i]!, haze: false })
      surfaces.push(s)
      return s
    } finally {
      loading--
    }
  }
  const pilot = new BenchPilot(craft, hull.box.max.z - hull.box.min.z, () => 'full', { ...STATION_PILOT, frame: stationInSystem(frames, sid, frames.bodies, () => clock.t) })
  pilot.ship.nest = nest
  pilot.ship.vel.set(0, 0, 0) // as the helm's take(): engage adds the station's velocity to hers
  pilot.engage()
  const views = new PlanetViews(pilot, frames, sid, source, () => clock.t, hull, variant !== 'late-ask')
  await views.load(a.id)
  const startFrame = pilot.ship.frame?.id ?? null

  const cam = new PerspectiveCamera(65, 16 / 9, 0.05, 400)
  const cm: CameraMount = { position: new Vector3(), target: new Vector3(), up: new Vector3() } as CameraMount
  const pp = makePose()
  const bodyAt = (id: string, t: number, out = new Vector3()) => out.copy(frames.pose(id, t, pp).position)
  const step = async (dt: number, input: RigInput = IDLE) => {
    clock.t += dt
    for (const w of waiting.splice(0)) if (--w.n > 0) waiting.push(w)
    else w.go()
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
    if (loading > 0) await new Promise((r) => setTimeout(r, 0))
    return f
  }
  const sp = makePose()
  const drawnInBody = (back = 0) => {
    const t = clock.t - back
    frames.pose(sid, t, sp)
    const p = craft.position.clone().applyQuaternion(sp.quaternion).add(sp.position).sub(bodyAt(moon.id, t))
    return p.applyAxisAngle(Y, -planetSpinAngle(moon, t))
  }
  const soiOf = (id: string) => pilot.where.frame!.attractors().find((x) => x.id === id)!.soiRadius!

  // 1. from dock 3 to the Moon, as a pilot would arrive: her velocity matched to the Moon's (relative to planet-a, her
  // frame), plus a closing speed that falls with the distance (d / 8 s: her braking ramp is ≈ 3.3 s), so she enters its
  // small SOI slow enough to stay (at full speed she crosses toy's 2 km SOI in a second and falls back to planet-a)
  const cruise = { seconds: 0, steps: 0, coarse: 0 }
  const soiMoon = soiOf(moon.id)
  const her = new Vector3()
  const to = new Vector3()
  const vMoon = new Vector3()
  const m0 = new Vector3()
  const p0 = new Vector3()
  const H = 1e-3
  const moonRel = (t: number, out: Vector3) => bodyAt(moon.id, t, out).sub(bodyAt(a.id, t, p0))
  // first straight up, clear of planet-a's ground (the station rides 4 km over pseudo-real Earth: aimed at a Moon below
  // the horizon she would scrape along the ground, each touch a smash)
  const climb = { seconds: 0 }
  // her height from her place (the ship's `altitude` is unset before her first step)
  const heightOverA = () => pilot.ship.worldPosition.distanceTo(bodyAt(a.id, clock.t)) - a.radiusM
  while (pilot.ship.frame?.id === a.id && heightOverA() < 0.5 * a.radiusM && climb.seconds < 3600) {
    pilot.autopilot = 'hold'
    pilot.course.copy(pilot.ship.rel).normalize().multiplyScalar(FAR)
    await step(DT)
    climb.seconds += DT
  }
  const smashesAtClimb = pilot.smashes
  while (pilot.ship.frame?.id !== moon.id && cruise.seconds < 2 * 24 * 3600) {
    her.copy(pilot.ship.worldPosition)
    to.subVectors(bodyAt(moon.id, clock.t), her)
    const d = to.length()
    moonRel(clock.t + H, vMoon)
    moonRel(clock.t - H, m0)
    vMoon.sub(m0).divideScalar(2 * H)
    pilot.autopilot = 'hold'
    pilot.course.copy(vMoon).addScaledVector(to.divideScalar(d), Math.max(0, d - 0.3 * soiMoon) / 8)
    const far = d > 3 * soiMoon && pilot.ship.altitude > a.radiusM
    const dt = far ? CRUISE_DT : DT
    if (far) cruise.coarse++
    await step(dt)
    cruise.seconds += dt
    cruise.steps++
  }
  const lockedMoon = pilot.ship.frame?.id === moon.id
  const soiEntry = { altitude: pilot.ship.altitude, speed: pilot.ship.speed }

  // 2. down on V; the near pass's frames below ENTER_AT_M
  const below = { frames: 0, bare: 0, uncovered: 0, groundInAt: NaN }
  pilot.autopilot = 'off'
  pilot.descend = true
  let i = 0
  for (; lockedMoon && i < 60 * 1800 && !pilot.ship.landed; i++) {
    const f = await step(DT)
    if (Number.isNaN(below.groundInAt) && views.active && views.active === views.view(moon.id)) below.groundInAt = pilot.ship.altitude
    if (pilot.ship.altitude >= ENTER_AT_M) continue
    below.frames++
    if (!f?.near) below.bare++
    if (f && !(f as DescentFrame).covered) below.uncovered++
  }
  pilot.descend = false
  const landed = pilot.ship.landed && pilot.ship.frame?.id === moon.id
  const land = { landed, seconds: i * DT, touchdown: pilot.ship.touchdownSpeed, drift: NaN, stale: NaN }
  if (landed) {
    const b0 = drawnInBody()
    for (let k = 0; k < 600 && pilot.ship.landed; k++) await step(DT)
    land.drift = drawnInBody().distanceTo(b0)
    land.stale = drawnInBody(DT).distanceTo(drawnInBody()) // KNOWN POSITIVE: the step before's clock misses
  }

  // 2b. he steps out and back (the Moon has no sea: its lowland plains sit at the base radius, where a planet's sea is)
  const ashoreR = { water: true, out: false, grounded: false, back: false, lowlandShare: NaN }
  const mv = views.view(moon.id)
  if (landed && mv) {
    const desc = mv.surface.desc
    let low = 0
    const N = 4000
    for (let n = 0; n < N; n++) {
      const z = 1 - (2 * (n + 0.5)) / N
      const rr = Math.sqrt(1 - z * z)
      const ph = n * 2.399963
      if (desc.surfaceRadiusAt({ x: rr * Math.cos(ph), y: z, z: rr * Math.sin(ph) }) - desc.radius <= 1e-6) low++
    }
    ashoreR.lowlandShare = low / N // KNOWN POSITIVE: the sea rule alone refuses this share of the Moon
    const ashore = new TernAshore(mv, pilot, DEF, YACHT_TERN_DRAFT_DOORS)
    ashoreR.water = ashore.overWater()
    ashoreR.out = ashore.out()
    for (let k = 0; k < 120 && ashoreR.out; k++) {
      clock.t += DT
      ashore.applyInput(IDLE, DT)
    }
    ashoreR.grounded = mv.surface.walker.grounded
    ashore.back()
    ashoreR.back = ashoreR.out && !ashore.on && pilot.ship.landed
  }

  // 3. lift off (Shift), then straight up (away from the Moon) until she leaves its frame
  const out = { leftAt: NaN, seconds: 0, frame: undefined as string | null | undefined, insidePlanetSoi: false }
  if (landed) {
    pilot.vertical = 1
    for (let k = 0; k < 120; k++) await step(DT)
    pilot.vertical = 0
    const up = new Vector3()
    let k = 0
    for (; k < 60 * 3600 && pilot.ship.frame?.id === moon.id; k++) {
      pilot.autopilot = 'hold'
      pilot.course.copy(up.copy(pilot.ship.rel).normalize()).multiplyScalar(FAR)
      await step(DT)
    }
    out.seconds = k * DT
    out.frame = pilot.ship.frame?.id ?? null
    out.leftAt = pilot.ship.worldPosition.distanceTo(bodyAt(moon.id, clock.t)) - moon.radiusM
    out.insidePlanetSoi = pilot.ship.worldPosition.distanceTo(bodyAt(a.id, clock.t)) < soiOf(a.id)
  }
  const result = { startFrame, ashore: ashoreR, climb, smashesAtClimb, cruise, lockedMoon, soiMoon, soiEntry, below, land, out, asked: asked[moonIndex]!, askedAll: [...asked], smashes: pilot.smashes, planetId: a.id }
  views.dispose()
  for (const s of surfaces) s.dispose()
  mount.dispose()
  pilot.dispose()
  return result
}

describe('H4.6b the Moon: land on it, leave it into its planet\'s frame', () => {
  beforeAll(loadHeightmaps)

  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL]] as const) {
    it(`${name}: KNOWN POSITIVE: with flat SOI bands, leaving the Moon drops her into the star's frame`, async () => {
      const r = await moonTrip(profile, 'flat')
      console.info(`[moon KP flat] ${name}: landed ${r.land.landed}; out of the Moon's SOI ${(r.out.leftAt / 1000).toFixed(1)} km up, frame ${r.out.frame}, inside planet-a's SOI ${r.out.insidePlanetSoi}`)
      expect(r.land.landed).toBe(true)
      expect(r.out.insidePlanetSoi).toBe(true)
      expect(r.out.frame).toBeNull()
    }, 1_200_000)

    if (name === 'toy')
      it(`${name}: KNOWN POSITIVE: the Moon's surface asked for only at its SOI entry (${(MOON_LATENCY * DT).toFixed(0)} s to come in) leaves bare frames`, async () => {
        const r = await moonTrip(profile, 'late-ask')
        console.info(`[moon KP late] ${name}: below ${ENTER_AT_M} m ${r.below.frames} frames, ${r.below.bare} with no near pass; its ground in at ${(r.below.groundInAt / 1000).toFixed(2)} km; landed ${r.land.landed}`)
        expect(r.below.bare).toBeGreaterThan(3)
      }, 1_200_000)

    it(`${name}: flies to the Moon, lands, leaves into planet-a's frame`, async () => {
      const r = await moonTrip(profile)
      const mm = (m: number) => `${(m * 1000).toFixed(3)} mm`
      console.info(
        `[moon] ${name}: start frame ${r.startFrame}; climbed ${r.climb.seconds.toFixed(1)} s (smashes ${r.smashesAtClimb}); Moon SOI ${(r.soiMoon / 1000).toFixed(2)} km; cruise ${(r.cruise.seconds / 60).toFixed(1)} min (${r.cruise.steps} steps, ${r.cruise.coarse} at ${CRUISE_DT} s); ` +
          `into its SOI at ${(r.soiEntry.altitude / 1000).toFixed(2)} km, ${r.soiEntry.speed.toFixed(1)} m/s relative; its ground in at ${(r.below.groundInAt / 1000).toFixed(2)} km; ` +
          `below ${ENTER_AT_M} m ${r.below.frames} frames, ${r.below.bare} with no near pass, ${r.below.uncovered} with no tile under the eye; ` +
          `landed ${r.land.landed} in ${r.land.seconds.toFixed(1)} s at ${r.land.touchdown.toFixed(2)} m/s, 10 s at rest ${mm(r.land.drift)} (KP stale clock ${r.land.stale.toFixed(2)} m); ` +
          `step out: water ${r.ashore.water}, out ${r.ashore.out}, standing ${r.ashore.grounded}, back ${r.ashore.back} (KP: ${(r.ashore.lowlandShare * 100).toFixed(0)} % of the Moon at its base radius); ` +
          `out of its SOI ${(r.out.leftAt / 1000).toFixed(2)} km up after ${r.out.seconds.toFixed(1)} s, frame ${r.out.frame}; surfaces asked ${r.askedAll.join(' / ')}; smashes ${r.smashes}`,
      )
      expect(r.lockedMoon).toBe(true)
      expect(r.land.landed).toBe(true)
      expect(r.land.touchdown).toBeLessThanOrEqual(2.05)
      expect(r.smashes).toBe(0)
      expect(r.asked).toBe(1)
      expect(r.below.frames).toBeGreaterThan(60)
      expect(r.below.bare).toBeLessThanOrEqual(3)
      expect(r.below.uncovered).toBe(0)
      expect(r.below.groundInAt).toBeGreaterThan(ENTER_AT_M)
      expect(r.land.drift).toBeLessThan(1e-3)
      expect(r.land.stale).toBeGreaterThan(0.01) // KNOWN POSITIVE: the reading can miss
      expect(r.ashore.water).toBe(false)
      expect(r.ashore.out).toBe(true)
      expect(r.ashore.grounded).toBe(true)
      expect(r.ashore.back).toBe(true)
      expect(r.ashore.lowlandShare).toBeGreaterThan(0.2) // KNOWN POSITIVE: without `airless` the sea rule refuses this share
      expect(r.out.frame).toBe(r.planetId)
    }, 1_200_000)
  }
})
