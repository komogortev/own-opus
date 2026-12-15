/**
 * V like a booster (owner 2026-12-14, flying d6fcc88: "V seemed to do nothing for a long time", then "like falcon"): held,
 * V brings the Tern down at the speed her height allows (the ship's altitude cap, 0.4 × altitude, 2 m/s floor), fast
 * while high and easing off near the ground, whatever her sails. Before, her folded sails (the pose she undocks in) held
 * V to manoeuvring speed (`TERN_SLOW_MS`, 10 m/s): 4.3 km from the dock in 7.3 min.
 *
 * The flight: the Tern (her real hull, as the station mounts her) leaves dock 3 with her sails folded (`speedClass`
 * 'slow', as the helm reads them), and he holds V and nothing else until she is down.
 *
 * Gates, toy and pseudo-real Earth:
 * - Landed within `MIN_S`–`MAX_S` (a Falcon 9 landing burn is 30–60 s), touchdown ≤ 2.05 m/s, no smash.
 * - No bare frame: below `ENTER_AT_M`, at most 3 frames without the near pass, none without a tile under the eye.
 * - KNOWN POSITIVE (`BenchPilot.falcon` off): the same flight is not down by `MAX_S`, and her descent rate puts the
 *   landing past 5 minutes (measured: 10 m/s down, 7.3 min from the dock).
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
import { UniverseFrames } from '@/universe/station'
import type { CameraMount, RigInput } from '@/player/CameraRig'
import { TERN_SLOW_MS } from '@/vehicles/tern'
import { ENTER_AT_M, type DescentFrame } from './descentView'
import { PlanetViews } from './planetViews'

const DT = 1 / 60
const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }
/** The landing's time window, s (owner: "like falcon"; a Falcon 9 landing burn is 30–60 s, peer brief "about 30–75 s"). */
const MIN_S = 25
const MAX_S = 75
/** After a reference hand-over her velocity against the new one is steered in within this, s (ramp ≈ 3.3 s). */
const SETTLE_S = 8

/** `releaseAtM`: he lets go of V once she is below this height and touches nothing after (the review's case). */
type Falcon = 'down' | 'all' | 'off'
const W: RigInput = { forward: 1, right: 0, jump: false, run: false }

async function dockDescent(profile: ScaleProfile, falcon: Falcon, limitS = 600, releaseAtM = -Infinity, input: RigInput = IDLE) {
  const clock = { t: 5_000.25 }
  const frames = new UniverseFrames(profile.planets, profile.station)
  const a = frames.planets[0]!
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
  let loading = 0
  const source = async (i: number) => {
    loading++
    try {
      const service = new ManualTileBuildService()
      services.push(service)
      const s = await SurfaceLayer.create({ service, spec: frames.bodies[i]!, haze: false })
      surfaces.push(s)
      return s
    } finally {
      loading--
    }
  }
  // her sails folded, as she undocks: the helm's `speedClass` reads 'slow'
  const pilot = new BenchPilot(craft, hull.box.max.z - hull.box.min.z, () => 'slow', { ...STATION_PILOT, frame: stationInSystem(frames, sid, frames.bodies, () => clock.t) })
  pilot.falcon = falcon
  pilot.ship.vel.set(0, 0, 0) // as the helm's take()
  pilot.engage()
  const views = new PlanetViews(pilot, frames, sid, source, () => clock.t, hull)
  await views.load(a.id)

  const cam = new PerspectiveCamera(65, 16 / 9, 0.05, 400)
  const cm: CameraMount = { position: new Vector3(), target: new Vector3(), up: new Vector3() } as CameraMount
  const step = async () => {
    clock.t += DT
    pilot.applyInput(input, DT)
    node.local.position.copy(craft.position)
    node.local.quaternion.copy(craft.quaternion)
    mount.setGrounded(pilot.ship.landed)
    pilot.cameraMount(cm, DT)
    cam.position.copy(cm.position)
    cam.up.copy(cm.up)
    cam.lookAt(cm.target)
    cam.updateMatrixWorld()
    const f = views.active?.update(cam)
    for (const s of services) if (s.pending > 0) await s.flush()
    if (loading > 0) await new Promise((r) => setTimeout(r, 0))
    return f
  }

  // V held (with `input`'s keys)
  pilot.autopilot = 'off'
  pilot.descend = true
  await step()
  const startAlt = pilot.ship.altitude
  const below = { frames: 0, bare: 0, uncovered: 0 }
  const track: { t: number; alt: number }[] = []
  let i = 1
  let releasedAt = NaN
  const rHat = new Vector3()
  const rv = new Vector3()
  /**
   * Against her reference: across (horizontal) from the dock while the station's rules, its peak in the `SETTLE_S` after
   * each hand-over, its peak once a hand-over has settled, at the last step; the fastest down, m/s.
   */
  const against = { station: 0, handover: 0, endSide: NaN, settled: 0, settledSteps: 0, maxDown: 0, steps: 0, switches: 0 }
  let lastKind = ''
  let sinceSwitch = 0
  for (; i < limitS / DT && !pilot.ship.landed; i++) {
    if (pilot.descend && pilot.ship.altitude < releaseAtM) (pilot.descend = false), (releasedAt = pilot.ship.altitude)
    const f = await step()
    // her speed against the velocity she steers by (the station's, then the ground's), split along the local up
    const ref = pilot.ship.reference
    if (ref) {
      const up = rHat.copy(pilot.ship.rel).normalize()
      rv.subVectors(pilot.ship.vel, ref)
      const radial = rv.dot(up)
      rv.addScaledVector(up, -radial)
      const side = rv.length()
      // by reference: the station's (from the dock), then the ground's (its reach); at the hand-over her velocity against
      // the new one jumps by the difference of the two (her world velocity does not), and the steering takes it out
      const kind = (pilot as unknown as { carrierKind(): string }).carrierKind() // the reference is one vector, refilled
      if (kind !== lastKind) {
        if (lastKind) against.switches++
        sinceSwitch = 0
        lastKind = kind
      }
      sinceSwitch += DT
      if (against.switches === 0) against.station = Math.max(against.station, side)
      if (against.switches > 0 && sinceSwitch < SETTLE_S) against.handover = Math.max(against.handover, side)
      against.endSide = side
      if (against.switches > 0 && sinceSwitch >= SETTLE_S) (against.settled = Math.max(against.settled, side)), against.settledSteps++
      against.maxDown = Math.max(against.maxDown, -radial)
      against.steps++
    }
    if (i % 60 === 0) track.push({ t: i * DT, alt: pilot.ship.altitude })
    if (pilot.ship.altitude >= ENTER_AT_M) continue
    below.frames++
    if (!f?.near) below.bare++
    if (f && !(f as DescentFrame).covered) below.uncovered++
  }
  const seconds = i * DT
  const endAlt = pilot.ship.altitude
  // the descent rate over the last 10 s, m/s, and the landing it projects
  const last = track[track.length - 1]
  const back = track[track.length - 11]
  const rate = last && back ? (back.alt - last.alt) / (last.t - back.t) : NaN
  const result = { against, releasedAt, landed: pilot.ship.landed, frame: pilot.ship.frame?.id ?? null, seconds, startAlt, endAlt, rate, projectedS: seconds + endAlt / rate, touchdown: pilot.ship.touchdownSpeed, smashes: pilot.smashes, below, track, planetId: a.id }
  views.dispose()
  for (const s of surfaces) s.dispose()
  mount.dispose()
  pilot.dispose()
  return result
}

describe('V like a booster: down from dock 3 in about a minute, whatever her sails', () => {
  beforeAll(loadHeightmaps)

  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL]] as const) {
    it(`${name}: KNOWN POSITIVE: with her sails folded and V held to manoeuvring speed, she is not down by ${MAX_S} s`, async () => {
      const r = await dockDescent(profile, 'off', MAX_S)
      console.info(`[V KP slow] ${name}: from ${(r.startAlt / 1000).toFixed(2)} km, after ${r.seconds.toFixed(0)} s still ${(r.endAlt / 1000).toFixed(2)} km up, down at ${r.rate.toFixed(2)} m/s: landing in ~${(r.projectedS / 60).toFixed(0)} min`)
      expect(r.landed).toBe(false)
      expect(r.projectedS).toBeGreaterThan(300)
      expect(r.rate).toBeGreaterThan(8) // she does come down: at the folded cap (review: a V that did nothing passed too)
      expect(r.rate).toBeLessThanOrEqual(10.5)
    }, 600_000)

    it(`${name}: V from dock 3 lands her in ${MIN_S}–${MAX_S} s at ≤ 2.05 m/s, no smash, no bare frame`, async () => {
      const r = await dockDescent(profile, 'down')
      const at = (s: number) => r.track.find((p) => p.t >= s)?.alt
      console.info(
        `[V] ${name}: from ${(r.startAlt / 1000).toFixed(2)} km, landed ${r.landed} on ${r.frame} in ${r.seconds.toFixed(1)} s at ${r.touchdown.toFixed(2)} m/s; ` +
          `height at 5 / 10 / 20 s ${[5, 10, 20].map((s) => (at(s) ?? NaN).toFixed(0)).join(' / ')} m; below ${ENTER_AT_M} m ${r.below.frames} frames, ${r.below.bare} with no near pass, ${r.below.uncovered} with no tile under the eye; smashes ${r.smashes}`,
      )
      expect(r.landed).toBe(true)
      expect(r.frame).toBe(r.planetId)
      expect(r.seconds).toBeGreaterThanOrEqual(MIN_S)
      expect(r.seconds).toBeLessThanOrEqual(MAX_S)
      expect(r.touchdown).toBeLessThanOrEqual(2.05)
      expect(r.smashes).toBe(0)
      expect(r.below.frames).toBeGreaterThan(60)
      expect(r.below.bare).toBeLessThanOrEqual(3)
      expect(r.below.uncovered).toBe(0)
    }, 600_000)

    it(`${name}: KNOWN POSITIVE: with the full cap on every axis (7904b8e), V+W carries her across far past the folded cap`, async () => {
      const r = await dockDescent(profile, 'all', 20, -Infinity, W)
      console.info(`[V+W KP all] ${name}: against the station across up to ${r.against.station.toFixed(1)} m/s, down up to ${r.against.maxDown.toFixed(1)} m/s; at the end ${r.against.endSide.toFixed(1)} m/s across`)
      expect(r.against.steps).toBeGreaterThan(60)
      expect(r.against.station).toBeGreaterThan(TERN_SLOW_MS * 2)
    }, 600_000)

    it(`${name}: V+W from dock 3: across within the folded cap (${TERN_SLOW_MS} m/s), down at the altitude cap`, async () => {
      const r = await dockDescent(profile, 'down', 20, -Infinity, W)
      const v = await dockDescent(profile, 'down', 20)
      console.info(
        `[V+W] ${name}: across against the station up to ${r.against.station.toFixed(2)} m/s, against the ground once settled up to ${r.against.settled.toFixed(2)} m/s over ${r.against.settledSteps} steps ` +
          `(the hand-over at the ground's reach peaks ${r.against.handover.toFixed(1)} m/s, V alone ${v.against.handover.toFixed(1)}); down up to ${r.against.maxDown.toFixed(1)} m/s; ` +
          `${(r.startAlt / 1000).toFixed(2)} → ${(r.endAlt / 1000).toFixed(2)} km in ${r.seconds.toFixed(0)} s; ${r.against.switches} hand-over(s); smashes ${r.smashes}`,
      )
      expect(r.against.steps).toBeGreaterThan(60)
      expect(r.against.switches).toBeGreaterThanOrEqual(1) // the station's, then the ground's
      expect(r.against.station).toBeLessThanOrEqual(TERN_SLOW_MS * 1.05)
      expect(r.against.settledSteps).toBeGreaterThan(60)
      expect(r.against.settled).toBeLessThanOrEqual(TERN_SLOW_MS * 1.05)
      expect(r.against.handover).toBeLessThanOrEqual(v.against.handover + TERN_SLOW_MS) // W adds no more than its own cap to it
      expect(r.against.maxDown).toBeGreaterThan(TERN_SLOW_MS * 10) // the altitude cap, not the folded one
      expect(r.smashes).toBe(0)
    }, 600_000)

    it(`${name}: let go of V at 2.2 km (fast, between the station's reach and the ground's), she comes to rest without a smash`, async () => {
      const r = await dockDescent(profile, 'down', 120, 2200)
      console.info(`[V release] ${name}: let go at ${r.releasedAt.toFixed(0)} m; after ${r.seconds.toFixed(0)} s ${r.endAlt.toFixed(0)} m up, landed ${r.landed}, smashes ${r.smashes}`)
      expect(r.releasedAt).toBeLessThan(2200)
      expect(r.smashes).toBe(0)
    }, 600_000)
  }
})
