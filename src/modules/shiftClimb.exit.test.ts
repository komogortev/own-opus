/**
 * Shift mirrors V (owner 2026-12-14, lifting off Mars: "What's up with the speeds on shift, and how is it controlling the
 * vehicle ascent compared to the descent?"; offered "Shift mirrors V": "Yes, mirror V"). Held, Shift takes the Tern up at
 * the speed her height allows, the altitude cap (0.4 × altitude, 2 m/s floor) on her way up only (`ShipSpec.upCap`),
 * whatever her sails; W/A/S/D keep her sails' cap. Before, her folded sails held Shift to `TERN_SLOW_MS` (10 m/s).
 *
 * The flight: the Tern (her real hull) from dock 3 with her sails folded, V held to the ground, then Shift held until she
 * is back at the dock's height. Toy and pseudo-real Earth.
 *
 * Gates:
 * - Shift brings her back to the dock's height within `MAX_UP_S` (V's way down takes ~28 s on toy); the gauge reads 'vup'.
 * - V's way down unchanged: landed at ≤ 2.05 m/s, no smash.
 * - KNOWN POSITIVE (`BenchPilot.falconUp` off, the build before): she is not back by `MAX_UP_S`; her climb rate puts it
 *   past 5 minutes.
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
import { PlanetViews } from './planetViews'

const DT = 1 / 60
const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }
/** Shift's way back up to the dock's height, s (V's way down: ~28 s on toy) [proposal: twice V's window]. */
const MAX_UP_S = 75

async function downAndUp(profile: ScaleProfile, mirror: boolean, limitS: number) {
  const input = IDLE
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
  pilot.falcon = 'down'
  pilot.falconUp = mirror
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

  // V down to the ground (as `vDescent.exit.test.ts`)
  pilot.autopilot = 'off'
  pilot.descend = true
  await step()
  const dockAlt = pilot.ship.altitude
  let i = 0
  for (; i < 120 / DT && !pilot.ship.landed; i++) await step()
  const downS = i * DT
  const landed = pilot.ship.landed
  pilot.descend = false
  for (let k = 0; k < 30; k++) await step()
  // Shift held, her sails still folded, until she is back at the dock's height
  pilot.vertical = 1
  const track: { t: number; alt: number }[] = []
  let gear = ''
  let maxUp = 0
  const rHat = new Vector3()
  let n = 0
  for (; n < limitS / DT && pilot.ship.altitude < dockAlt; n++) {
    await step()
    if (n === 600) gear = pilot.gaugeGear()
    maxUp = Math.max(maxUp, pilot.ship.vel.clone().sub(pilot.ship.reference ?? new Vector3()).dot(rHat.copy(pilot.ship.rel).normalize()))
    if (n % 60 === 0) track.push({ t: n * DT, alt: pilot.ship.altitude })
  }
  pilot.vertical = 0
  const upS = n * DT
  const endAlt = pilot.ship.altitude
  // Shift let go at the dock's height: how far past it she coasts before her dampers hold her, m
  let peak = endAlt
  let gearAfter = ''
  for (let k = 0; k < 20 / DT && endAlt >= dockAlt; k++) {
    await step()
    if (k === 0) gearAfter = pilot.gaugeGear()
    peak = Math.max(peak, pilot.ship.altitude)
  }
  const last = track[track.length - 1]
  const back = track[track.length - 11]
  const rate = last && back ? (last.alt - back.alt) / (last.t - back.t) : NaN
  const result = { dockAlt, downS, landed, touchdown: pilot.ship.touchdownSpeed, smashes: pilot.smashes, upS, endAlt, reached: endAlt >= dockAlt, rate, projectedS: upS + (dockAlt - endAlt) / rate, gear, gearAfter, maxUp, overshoot: peak - dockAlt }
  views.dispose()
  for (const s of surfaces) s.dispose()
  mount.dispose()
  pilot.dispose()
  return result
}

describe('Shift mirrors V: back up to the dock in about the time V takes down, whatever her sails', () => {
  beforeAll(loadHeightmaps)

  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL]] as const) {
    it(`${name}: KNOWN POSITIVE: with her sails folded and Shift held to manoeuvring speed, she is not back by ${MAX_UP_S} s`, async () => {
      const r = await downAndUp(profile, false, MAX_UP_S)
      console.info(`[Shift KP] ${name}: down in ${r.downS.toFixed(1)} s; Shift ${r.upS.toFixed(0)} s: ${(r.endAlt / 1000).toFixed(2)} of ${(r.dockAlt / 1000).toFixed(2)} km, up at ${r.rate.toFixed(2)} m/s: back in ~${(r.projectedS / 60).toFixed(1)} min`)
      expect(r.landed).toBe(true)
      expect(r.reached).toBe(false)
      expect(r.projectedS).toBeGreaterThan(300)
    }, 600_000)

    it(`${name}: Shift from the ground brings her back to the dock's height within ${MAX_UP_S} s; V's way down unchanged`, async () => {
      const r = await downAndUp(profile, true, MAX_UP_S)
      console.info(`[Shift] ${name}: V down in ${r.downS.toFixed(1)} s at ${r.touchdown.toFixed(2)} m/s (smashes ${r.smashes}); Shift up to ${(r.dockAlt / 1000).toFixed(2)} km in ${r.upS.toFixed(1)} s, up to ${r.maxUp.toFixed(0)} m/s; gauge '${r.gear}'; Shift let go there, she coasts ${r.overshoot.toFixed(0)} m past it`)
      expect(r.landed).toBe(true)
      expect(r.touchdown).toBeLessThanOrEqual(2.05)
      expect(r.smashes).toBe(0)
      expect(r.reached).toBe(true)
      expect(r.upS).toBeLessThanOrEqual(MAX_UP_S)
      expect(r.gear).toBe('vup')
      expect(r.gearAfter).toBe('folded') // Shift let go: her sails' cap again
    }, 600_000)
  }
})
