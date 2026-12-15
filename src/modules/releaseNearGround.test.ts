/**
 * Owner 2026-12-12: "why releasnin v yanks planet from under me when I land?" Hold V from dock 3 to under 100 m above
 * the ground, release it, and log her velocity relative to the ground under her (the planet's spin at her place)
 * before and after, toy and pseudo-real. His rule ("Ground holds her"): within 2 km of the ground the ground is her
 * carrier, so released keys stop her relative to it.
 *
 * The ground's velocity comes from `DescentView` (the shipped spin formula), as at the helm.
 *
 * Gates: no jump in the step after the release (under 1 m/s), no climb (under 0.5 m in 1 s), and 1 s after it she is
 * at rest over the ground (under 0.1 m/s); G there picks 'stop'. (Since H4.4's approach limit she may still be closing
 * on the ground when V is let go: she brakes to rest.) KNOWN POSITIVES: no ground velocity at all (before the fix) gives her to the orbit
 * assist: 98.7 / 1,464 m/s and +33.5 / +882 m in 1 s (toy / pseudo-real); a ground velocity of zero (the planet's spin
 * left out) leaves her moving over the ground at the spin's speed (review of 3c6f9aa: the old gate passed it); G
 * measured against the station, 4 km up, reads 26 / 69 m/s at rest and picks 'hold'.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Object3D, Vector3 } from 'three'
import { BenchPilot } from '@/forge/pilot'
import { SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import { STATION_PILOT } from '@/modules/ternHelm'
import { ternBerthPose } from '@/station/ternBerth'
import { stationInPlanet } from '@/vehicles/carrierFrame'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { loadHeightmaps } from '@/universe/heightmaps'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { UniverseFrames, planetSpinAngle } from '@/universe/station'
import type { RigInput } from '@/player/CameraRig'
import { DescentView } from './descentView'

const DT = 1 / 60
const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }
const Y = new Vector3(0, 1, 0)

type Ground = 'spin' | 'none' | 'zero'

export async function releaseNearGround(profile: ScaleProfile, ground: Ground = 'spin') {
  const clock = { t: 5_000.25 }
  const planet = profile.station.parent
  const frames = new UniverseFrames(profile.planets, profile.station)
  const sid = profile.station.id
  const node = frames.carry('tern', sid)
  const craft = new Object3D()
  const berth = ternBerthPose()
  craft.position.set(...berth.position)
  craft.quaternion.set(...berth.quaternion)
  node.local.position.copy(craft.position)
  node.local.quaternion.copy(craft.quaternion)
  const pilot = new BenchPilot(craft, 40, () => 'full', { ...STATION_PILOT, frame: stationInPlanet(frames, sid, planet, () => clock.t) })
  pilot.ship.vel.set(0, 0, 0) // as `TernHelm.take`: engage adds the station's velocity to hers
  pilot.engage()
  const surface = await SurfaceLayer.create({ service: new ManualTileBuildService(), spec: planet, haze: false })
  const desc = surface.desc
  const toBody = (v: Vector3) => v.clone().applyAxisAngle(Y, -planetSpinAngle(planet, clock.t))
  const omega = planetSpinAngle(planet, clock.t + 1) - planetSpinAngle(planet, clock.t) // rad/s about +Y
  const view = new DescentView(surface, pilot, frames, sid, planet, () => clock.t)
  if (ground === 'none') delete pilot.ship.ground!.velocity // the known positive: today's orbit assist
  if (ground === 'zero') pilot.ship.ground!.velocity = (_rel, out) => out.set(0, 0, 0) // the known positive: no spin
  const altitude = () => pilot.ship.rel.length() - desc.surfaceRadiusAt(toBody(pilot.ship.rel).normalize())
  // her velocity relative to the ground under her: inertial minus the spin's ω × r
  const vGround = () => pilot.ship.vel.clone().sub(Y.clone().multiplyScalar(omega).cross(pilot.ship.rel))
  const step = () => {
    clock.t += DT
    pilot.applyInput(IDLE, DT)
    node.local.position.copy(craft.position)
  }
  pilot.descend = true
  for (let i = 0; i < 60 * 60 && altitude() > 100; i++) step()
  // V still held: settle a second at the keep so 'before' is her resting state there
  for (let i = 0; i < 60; i++) step()
  const before = vGround()
  const alt0 = altitude()
  pilot.descend = false
  step()
  const oneStep = vGround().sub(before).length()
  for (let i = 1; i < 60; i++) step()
  const oneSecond = vGround().sub(before).length()
  const climb = altitude() - alt0
  const after = vGround().length()
  const mode = pilot.ship.mode
  const g = pilot.toggleAutopilot()
  view.dispose()
  surface.dispose()
  return { alt0, before: before.length(), oneStep, oneSecond, climb, after, mode, g }
}

describe('release V near the ground', () => {
  beforeAll(loadHeightmaps)
  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL]] as const) {
    it(`${name}: KNOWN POSITIVE: without the ground's velocity the orbit assist yanks her`, async () => {
      const r = await releaseNearGround(profile, 'none')
      console.info(`[release KP none] ${name}: Δv ${r.oneSecond.toFixed(1)} m/s, height ${r.climb.toFixed(1)} m in 1 s; mode ${r.mode}; G ${r.g}`)
      expect(r.oneSecond).toBeGreaterThan(10)
      expect(r.climb).toBeGreaterThan(0.5) // fails the no-climb gate
      expect(r.g).toBe('hold')
    }, 120_000)

    it(`${name}: KNOWN POSITIVE: a ground velocity of zero leaves her moving over the ground`, async () => {
      const r = await releaseNearGround(profile, 'zero')
      console.info(`[release KP zero] ${name}: ${r.after.toFixed(2)} m/s over the ground 1 s after release`)
      expect(r.after).toBeGreaterThan(0.1)
    }, 120_000)

    it(`${name}: her velocity relative to the ground does not jump when V is released`, async () => {
      const r = await releaseNearGround(profile)
      console.info(
        `[release] ${name}: at ${r.alt0.toFixed(1)} m, ${r.before.toFixed(2)} m/s over the ground before; after release Δv ${r.oneStep.toFixed(2)} m/s in one step, ` +
          `${r.oneSecond.toFixed(1)} m/s in 1 s, height ${r.climb >= 0 ? '+' : ''}${r.climb.toFixed(1)} m in 1 s, ${r.after.toFixed(3)} m/s over the ground then; mode ${r.mode}; G ${r.g}`,
      )
      // V up while she still closes on the ground: she brakes to rest over it (no jump in a step, no climb)
      expect(r.oneStep).toBeLessThan(1)
      expect(r.climb).toBeLessThan(0.5)
      expect(r.mode).toBe('damp')
      expect(r.after).toBeLessThan(0.1)
      expect(r.g).toBe('stop')
    }, 120_000)
  }
})
