/**
 * PLAN S4 slice H4.4 exit test, touchdown (`docs/plans/s4-handover.md`): the Tern, her real hull (rev 47 mounted as the
 * station mounts her), held on V from dock 3 down to the ground under the station, toy and pseudo-real. The surface
 * layer is the world's surface with a fixture tile service (built each frame, as the worker would land them).
 *
 * Gates:
 * - Landed on the step of first contact; her speed over the ground then ≤ 2 m/s (KNOWN POSITIVE: without the approach
 *   limit, the altitude cap alone, she hits at hundreds of m/s).
 * - Her hull rests on the ground: its lowest point within 1 m of the ground's height there, never more than 1 m into
 *   it while descending (KNOWN POSITIVE: the hull with no ground colliders falls through: keel metres into the ground).
 * - The boards are down only when landed.
 * - Landed, she holds her place on the turning ground: 10 s at rest move her < 1 mm in the planet's body frame.
 * - Held V levels her (owner: "prolongated v leveling lands tern keel down"): her mast within 2° of the local vertical
 *   at touchdown (KNOWN POSITIVE: no levelling, 78° on pseudo-real).
 * - A touchdown without V (V to 30 m, then C; owner: "contact without v smashes her") counts as a smash; one with V is
 *   none. Since 2026-12-13 no reset (owner, flying f9517e8: "remove the tp for now"; it was "Wreck, back to dock"): she
 *   rests landed where she touched, Shift lifts her again (KNOWN POSITIVE: the old dock-3 reset leaves her at the berth).
 * - Shift lifts her off: not landed, rising.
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
import { combination, comboProfile } from '@/universe/combinations'
import { UniverseFrames, planetSpinAngle, starDirectionInBody } from '@/universe/station'
import type { CameraMount } from '@/player/CameraRig'
import type { RigInput } from '@/player/CameraRig'
import { DescentView } from './descentView'
import { makePose } from '@/universe/frames'
import { FEEL } from '@/universe/feel'

const DT = 1 / 60
const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }
const Y = new Vector3(0, 1, 0)

type Variant = 'sun-shadow' | 'sea-readout' | 'day-land' | 'hull' | 'no-colliders' | 'no-limit' | 'no-level' | 'keys-down' | 'keys-down-reset' | 'pitched' | 'no-slide'

async function land(profile: ScaleProfile, variant: Variant = 'hull', t0 = 5_000.25) {
  const clock = { t: t0 }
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
  // day over land: a time when, over the last 20 s of a ~30 s descent (the near pass), the ground under the station's path
  // stands ≥ 5 m above sea level and the sun ≥ 17° above it (the cue known positives need both: the default site is night over the sea)
  let site = { t: clock.t, minHeight: NaN, minSun: NaN }
  if (variant === 'sun-shadow' || variant === 'sea-readout' || variant === 'day-land') {
    const sp = makePose()
    const pp = makePose()
    const under = (t: number) => {
      frames.pose(sid, t, sp)
      frames.pose(planet.id, t, pp)
      return sp.position.sub(pp.position).normalize().applyAxisAngle(Y, -planetSpinAngle(planet, t))
    }
    let best = -Infinity
    for (let t = clock.t; t < clock.t + 6 * 3600 && best < 30; t += 30) {
      let minH = Infinity
      let minSun = Infinity
      for (let k = 20; k <= 40; k += 5) {
        const d = under(t + k)
        minH = Math.min(minH, surface.desc.surfaceRadiusAt(d) - surface.desc.radius)
        minSun = Math.min(minSun, starDirectionInBody(frames, planet, t + k).dot(d))
      }
      if (minSun >= 0.3 && minH > best) (best = minH), (site = { t, minHeight: minH, minSun })
    }
    if (!(best >= 5)) throw new Error(`no day-over-land site in 6 h (best ${best.toFixed(1)} m)`)
    clock.t = site.t
  }
  const pilot = new BenchPilot(craft, hull.box.max.z - hull.box.min.z, () => 'full', { ...STATION_PILOT, frame: stationInPlanet(frames, sid, planet, () => clock.t) })
  pilot.ship.vel.set(0, 0, 0) // as the helm's take(): engage adds the station's velocity to hers
  pilot.engage()
  const view = new DescentView(surface, pilot, frames, sid, planet, () => clock.t, hull)
  const g = pilot.ship.ground!
  if (variant === 'no-colliders') g.contact = undefined // the known positive: nothing to touch
  if (variant === 'no-limit') pilot.ship.approach = false // the known positive: the altitude cap alone
  if (variant === 'no-slide') pilot.ship.slide = false // the known positive: the handover's slide takes her braking
  if (variant === 'sun-shadow') view.shadowAlong = 'sun' // the known positive: the sun's shadow misses the point under her
  if (variant === 'sea-readout') {
    // the known positive: the shipped readout with the ground read at sea level (the cap and the limit read it too: the
    // descent itself is the shipped one's until the ground's own heights matter)
    g.radiusUnder = () => desc.radius
    g.contact = undefined
  }
  const desc = surface.desc
  const toBody = (v: Vector3) => v.clone().applyAxisAngle(Y, -planetSpinAngle(planet, clock.t))
  // the hull's lowest point above the ground (analytic heights, every hull point), m
  const pts = hull.points
  const p = new Vector3()
  const clearance = () => {
    let low = Infinity
    for (let i = 0; i < pts.length; i += 3) {
      p.set(pts[i], pts[i + 1], pts[i + 2]).applyQuaternion(pilot.ship.object.quaternion).add(pilot.ship.rel)
      const b = toBody(p)
      low = Math.min(low, b.length() - desc.surfaceRadiusAt(b.normalize()))
    }
    return low
  }
  const cam = new PerspectiveCamera(65, 16 / 9, 0.05, 400)
  const cm: CameraMount = { position: new Vector3(), target: new Vector3(), up: new Vector3() } as CameraMount
  const step = async (input: RigInput = IDLE) => {
    clock.t += DT
    if (variant === 'no-level') pilot.level.identity() // the known positive: V does not level her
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
  let worstInto = 0
  // H4.4 cues while the near pass draws (her height 1–900 m): the readout against her hull's lowest point over the ground
  // (KP: her height over sea level), the shadow's centre against the ground point under her centre
  // H4.4 cues while the near pass draws (her height 1–900 m). The readout (`Ship.altitude`, read at the step's start)
  // against her hull's lowest point over the ground at that same start; the shadow: its centre against the ground point
  // under her, its fill the right way up (front faces to the sky), shown; with the sun's drop, the sun above her horizon
  const cues = { steps: 0, readout: 0, shadow: 0, extent: 0, shown: 0, facingDown: 0, sunHigh: 1 }
  let truthBefore = NaN
  const cueBefore = () => (truthBefore = clearance())
  const cueStep = () => {
    const h = pilot.ship.altitude
    if (!view.near || h < 1 || h > 900) return
    cues.steps++
    cues.readout = Math.max(cues.readout, Math.abs(h - truthBefore))
    const n = toBody(pilot.ship.rel).normalize()
    const under = n.clone().multiplyScalar(desc.surfaceRadiusAt(n))
    const sh = view.shadow!
    cues.shadow = Math.max(cues.shadow, sh.centre.distanceTo(under))
    cues.extent = sh.extent
    cues.facingDown = Math.max(cues.facingDown, sh.facingDown())
    if (sh.group.visible) cues.shown++
    cues.sunHigh = Math.min(cues.sunHigh, starDirectionInBody(frames, planet, clock.t).dot(n))
  }
  let boardsWrong = 0
  let landedStep = -1
  let contactStep = -1
  // keys-down: V (levelled) to 30 m, then V up and C (her down, now the planet's) into the ground: a smash, no handler (as
  // the helm since 2026-12-13); keys-down-reset, the KNOWN POSITIVE: the helm's old reset puts her back at the berth
  const keysDown = variant === 'keys-down' || variant === 'keys-down-reset'
  let smashedAt = -1
  if (variant === 'keys-down-reset') {
    pilot.onSmash = () => {
      smashedAt = i
      pilot.reset(new Vector3(...berth.position), new Quaternion(...berth.quaternion))
    }
  }
  pilot.descend = true
  if (variant === 'pitched') pilot.look(0, -0.5 / FEEL.lookRadPerPx) // the view pitched while V is held: she must still land keel down
  let i = 0
  for (; i < 60 * 120 && !pilot.ship.landed && smashedAt < 0; i++) {
    const smashes = pilot.smashes
    const before = pilot.ship.touchdowns
    cueBefore()
    await step()
    if (keysDown && smashedAt < 0 && pilot.smashes > smashes) smashedAt = i
    if (keysDown && pilot.descend && pilot.ship.altitude < 30) {
      pilot.descend = false
      pilot.vertical = -1
    }
    if (pilot.ship.touchdowns > before && contactStep < 0) contactStep = i
    if (pilot.ship.landed && landedStep < 0) landedStep = i
    cueStep()
    if (pilot.ship.altitude < 200) worstInto = Math.min(worstInto, clearance())
    if (mount.boardsDown !== pilot.ship.landed) boardsWrong++
    if (variant === 'no-colliders' && pilot.ship.altitude <= 0 && worstInto < -1.5) break
  }
  pilot.descend = false
  const vesselTiles = surface.physics.vesselTileKeys().length
  const groundSettled = view.ground?.settled ?? false
  if (keysDown) {
    pilot.vertical = 0
    // 2 s after the contact, keys up: where is she, and does Shift lift her again
    const at = toBody(pilot.ship.rel)
    for (let k = 0; k < 120; k++) await step()
    const back = craft.position.distanceTo(new Vector3(...berth.position))
    const landedAfter = pilot.ship.landed
    const drift = toBody(pilot.ship.rel).distanceTo(at)
    pilot.vertical = 1
    const r0 = pilot.ship.rel.length()
    for (let k = 0; k < 120; k++) await step()
    pilot.vertical = 0
    const lifted = !pilot.ship.landed && pilot.ship.rel.length() > r0 + 1
    view.dispose()
    surface.dispose()
    mount.dispose()
    const length = hull.box.max.z - hull.box.min.z
    return { site, cues, vesselTiles, groundSettled, smashes: pilot.smashes, smashedAt, back, landedAfter, tilt: NaN, seconds: i * DT, landed: false, landedStep: -1, contactStep, touchdownSpeed: pilot.ship.touchdownSpeed, worstInto, rest: NaN, boardsWrong, drift, stayed: landedAfter, lifted, boardsAfterLift: false, tiles: undefined as number | undefined, length }
  }
  // her mast off the local vertical at touchdown, degrees
  const tilt = (new Vector3(0, 1, 0).applyQuaternion(pilot.ship.object.quaternion).angleTo(pilot.ship.rel.clone().normalize()) * 180) / Math.PI
  const rest = clearance()
  const touchdownSpeed = pilot.ship.touchdownSpeed
  // 10 s at rest: her place in the body frame
  const b0 = toBody(pilot.ship.rel)
  for (let k = 0; k < 600 && pilot.ship.landed; k++) {
    await step()
    if (mount.boardsDown !== pilot.ship.landed) boardsWrong++
  }
  const drift = toBody(pilot.ship.rel).distanceTo(b0)
  const stayed = pilot.ship.landed
  // Shift: lift off
  pilot.vertical = 1
  const r0 = pilot.ship.rel.length()
  for (let k = 0; k < 120; k++) await step()
  pilot.vertical = 0
  const lifted = !pilot.ship.landed && pilot.ship.rel.length() > r0 + 1
  const boardsAfterLift = mount.boardsDown
  const tiles: number | undefined = view.ground?.level
  view.dispose()
  surface.dispose()
  mount.dispose()
  return { site, cues, vesselTiles, groundSettled, smashes: pilot.smashes, smashedAt, back: NaN, landedAfter: pilot.ship.landed, tilt, seconds: i * DT, landed: landedStep >= 0, landedStep, contactStep, touchdownSpeed, worstInto, rest, boardsWrong, drift, stayed, lifted, boardsAfterLift, tiles, length: hull.box.max.z - hull.box.min.z }
}

describe('H4.4 touchdown: the Tern lands on her hull', () => {
  beforeAll(loadHeightmaps)

  // the base grades and the pseudo-real default the owner flies (PS: time × 1/10, the station ~700 m/s across the ground;
  // the live check of 2026-12-12 touched down at 22.6 m/s there before the slide rule)
  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL], ['PS', comboProfile(combination('PS'))]] as const) {
    it(`${name}: KNOWN POSITIVE: with no ground colliders the hull goes into the ground`, async () => {
      const r = await land(profile, 'no-colliders')
      console.info(`[touchdown KP colliders] ${name}: landed ${r.landed}; hull lowest point ${r.worstInto.toFixed(1)} m vs the ground`)
      expect(r.landed).toBe(false)
      expect(r.worstInto).toBeLessThan(-1) // her origin is a few m above her keel: the keep holds it at the ground
    }, 300_000)

    it(`${name}: KNOWN POSITIVE: without the approach limit she touches down faster than 2 m/s`, async () => {
      const r = await land(profile, 'no-limit')
      console.info(`[touchdown KP cap] ${name}: touchdown ${r.touchdownSpeed.toFixed(2)} m/s`)
      expect(r.touchdownSpeed).toBeGreaterThan(2.05)
    }, 300_000)

    it(`${name}: KNOWN POSITIVE: without V's levelling she touches down tilted`, async () => {
      const r = await land(profile, 'no-level')
      console.info(`[touchdown KP level] ${name}: tilt ${r.tilt.toFixed(1)}°`)
      expect(r.tilt).toBeGreaterThan(10)
    }, 300_000)

    it(`${name}: the view pitched while V is held, she still lands keel down`, async () => {
      const r = await land(profile, 'pitched')
      console.info(`[touchdown pitched] ${name}: landed ${r.landed} at ${r.touchdownSpeed.toFixed(2)} m/s, tilt ${r.tilt.toFixed(2)}°`)
      expect(r.landed).toBe(true)
      expect(r.tilt).toBeLessThan(2)
    }, 300_000)

    it.runIf(name === 'PS')(`${name}: KNOWN POSITIVE: without braking toward the ground first, the handover's slide takes her braking`, async () => {
      const r = await land(profile, 'no-slide')
      console.info(`[touchdown KP slide] ${name}: touchdown ${r.touchdownSpeed.toFixed(2)} m/s`)
      expect(r.touchdownSpeed).toBeGreaterThan(2.05) // the default the owner flies: ~700 m/s slide at the handover
    }, 300_000)

    it(`${name}: height cues on the way down: the helm's figure is her height over the ground; the shadow lies under her`, async () => {
      const r = await land(profile)
      const c = r.cues
      console.info(`[cues] ${name}: ${c.steps} steps in the near pass (shadow shown ${c.shown}); readout off her hull's lowest point by ≤ ${c.readout.toFixed(2)} m; shadow centre off the ground point under her by ≤ ${c.shadow.toFixed(3)} m, ${c.facingDown} fill triangles facing the ground; footprint ${c.extent.toFixed(1)} m across (hull ${r.length.toFixed(1)} m)`)
      expect(c.steps).toBeGreaterThan(100)
      expect(c.shown).toBe(c.steps)
      expect(c.readout).toBeLessThan(0.5)
      expect(c.facingDown).toBe(0)
      expect(c.shadow).toBeLessThan(0.01)
      expect(c.extent).toBeGreaterThan(0.9 * r.length)
      expect(c.extent).toBeLessThan(1.2 * r.length)
    }, 300_000)

    it(`${name}: height cues by day over land (the known positives' site)`, async () => {
      const r = await land(profile, 'day-land')
      const c = r.cues
      console.info(`[cues day] ${name}: site t ${r.site.t.toFixed(0)} s, ground ≥ ${r.site.minHeight.toFixed(1)} m, sun cos ≥ ${r.site.minSun.toFixed(2)}; ${c.steps} steps; readout ≤ ${c.readout.toFixed(2)} m; shadow ≤ ${c.shadow.toFixed(3)} m, ${c.facingDown} facing down; landed ${r.landed} at ${r.touchdownSpeed.toFixed(2)} m/s`)
      expect(c.steps).toBeGreaterThan(100)
      expect(c.readout).toBeLessThan(0.5)
      expect(c.shadow).toBeLessThan(0.01)
      expect(c.facingDown).toBe(0)
      expect(r.touchdownSpeed).toBeLessThanOrEqual(2.05)
    }, 300_000)

    it(`${name}: KNOWN POSITIVE: the readout over sea level misses her height over the ground`, async () => {
      const r = await land(profile, 'sea-readout')
      console.info(`[cues KP sea] ${name}: readout off by up to ${r.cues.readout.toFixed(1)} m (${r.cues.steps} steps)`)
      expect(r.cues.steps).toBeGreaterThan(100)
      expect(r.cues.readout).toBeGreaterThan(0.5)
    }, 300_000)

    it(`${name}: KNOWN POSITIVE: the sun's shadow (the sun above her) misses the point under her`, async () => {
      const r = await land(profile, 'sun-shadow')
      console.info(`[cues KP sun] ${name}: the sun's shadow off by up to ${r.cues.shadow.toFixed(1)} m; sun height (cos of its zenith angle) ≥ ${r.cues.sunHigh.toFixed(2)}`)
      expect(r.cues.sunHigh).toBeGreaterThan(0) // day: the miss is the sun's slant, not a drop away from the planet
      expect(r.cues.shadow).toBeGreaterThan(5)
    }, 300_000)

    it(`${name}: touching down without V leaves her landed where she touched, Shift lifts her again (owner 2026-12-13: "remove the tp for now")`, async () => {
      const r = await land(profile, 'keys-down')
      console.info(`[touchdown no-V] ${name}: smashes ${r.smashes} at step ${r.smashedAt} (${r.touchdownSpeed.toFixed(2)} m/s); 2 s later landed ${r.landedAfter}, moved ${(r.drift * 1000).toFixed(3)} mm, ${r.back.toFixed(0)} m from the berth; Shift lifted ${r.lifted}`)
      expect(r.smashes).toBe(1)
      expect(r.landedAfter).toBe(true)
      expect(r.drift).toBeLessThan(1e-3)
      expect(r.back).toBeGreaterThan(100)
      expect(r.lifted).toBe(true)
    }, 300_000)

    it(`${name}: KNOWN POSITIVE: the old dock-3 reset puts her back at the berth on that contact`, async () => {
      const r = await land(profile, 'keys-down-reset')
      console.info(`[touchdown KP reset] ${name}: smashes ${r.smashes}; ${r.back.toFixed(3)} m from the berth; landed ${r.landedAfter}`)
      expect(r.smashes).toBe(1)
      expect(r.back).toBeLessThan(0.01)
      expect(r.landedAfter).toBe(false)
    }, 300_000)

    it(`${name}: lands on contact at ≤ 2 m/s, rests on the ground, boards down only when landed, holds, lifts off`, async () => {
      const r = await land(profile)
      console.info(
        `[touchdown] ${name}: hull ${r.length.toFixed(0)} m, her ground ${r.vesselTiles} tiles at level ${r.tiles} (settled ${r.groundSettled}); landed after ${r.seconds.toFixed(1)} s (contact step ${r.contactStep}, landed step ${r.landedStep}) at ${r.touchdownSpeed.toFixed(2)} m/s, tilt ${r.tilt.toFixed(2)}°; ` +
          `hull lowest point ${r.rest.toFixed(2)} m over the ground at rest, worst ${r.worstInto.toFixed(2)} m on the way; boards wrong ${r.boardsWrong}; 10 s at rest moved ${(r.drift * 1000).toFixed(3)} mm; lifted ${r.lifted}`,
      )
      expect(r.landed).toBe(true)
      expect(r.vesselTiles).toBeGreaterThan(4)
      expect(r.groundSettled).toBe(true)
      expect(r.touchdownSpeed).toBeLessThanOrEqual(2.05)
      expect(r.tilt).toBeLessThan(2)
      expect(r.smashes).toBe(0)
      expect(Math.abs(r.rest)).toBeLessThan(1)
      expect(r.worstInto).toBeGreaterThan(-1)
      expect(r.boardsWrong).toBe(0)
      expect(r.stayed).toBe(true)
      expect(r.drift).toBeLessThan(1e-3)
      expect(r.lifted).toBe(true)
      expect(r.boardsAfterLift).toBe(false)
    }, 300_000)
  }
})
