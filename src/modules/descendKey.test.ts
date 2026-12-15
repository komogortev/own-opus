/**
 * The helm's V key (owner 2026-12-12: "add a descend-to-planet key to the helm"): held, the Tern thrusts toward the
 * centre of the planet she flies in, whatever her attitude. Toy and pseudo-real, from dock 3 with the sails raised.
 *
 * Gates: with V held for 10 s she loses over 1 km of height (KNOWN POSITIVE: V up, under 100 m: the station's own
 * height drifts 6.8 m in those 10 s on toy), and the thrust V adds points at the planet's centre (1e-6 rad on the
 * first step). In the yard (no frame body) V does nothing.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Object3D, Vector3 } from 'three'
import { BenchPilot } from '@/forge/pilot'
import { STATION_PILOT } from '@/modules/ternHelm'
import { ternBerthPose } from '@/station/ternBerth'
import { stationInPlanet } from '@/vehicles/carrierFrame'
import { loadHeightmaps } from '@/universe/heightmaps'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { UniverseFrames } from '@/universe/station'
import type { RigInput } from '@/player/CameraRig'

const DT = 1 / 60
const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }

function fly(profile: ScaleProfile, descend: boolean) {
  const clock = { t: 5_000.25 }
  const frames = new UniverseFrames(profile.planets, profile.station)
  const sid = profile.station.id
  const node = frames.carry('tern', sid)
  const craft = new Object3D()
  const berth = ternBerthPose()
  craft.position.set(...berth.position)
  craft.quaternion.set(...berth.quaternion)
  node.local.position.copy(craft.position)
  node.local.quaternion.copy(craft.quaternion)
  const pilot = new BenchPilot(craft, 40, () => 'full', { ...STATION_PILOT, frame: stationInPlanet(frames, sid, profile.station.parent, () => clock.t) })
  pilot.ship.vel.set(0, 0, 0) // as `TernHelm.take`: engage adds the station's velocity to hers
  pilot.engage()
  const r0 = pilot.ship.rel.length()
  pilot.descend = descend
  let towardCentre = NaN
  for (let i = 0; i < 600; i++) {
    clock.t += DT
    const centre = pilot.ship.rel.clone().negate()
    pilot.applyInput(IDLE, DT)
    if (i === 0) towardCentre = (pilot as unknown as { input: { thrust: Vector3 } }).input.thrust.angleTo(centre)
    node.local.position.copy(craft.position)
  }
  return { lost: r0 - pilot.ship.rel.length(), towardCentre, autopilot: pilot.autopilot, pilot }
}

describe('helm V: descend to the planet', () => {
  beforeAll(loadHeightmaps)

  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL]] as const) {
    it(`${name}: KNOWN POSITIVE: V up, she holds station`, () => {
      const r = fly(profile, false)
      console.info(`[V KP] ${name}: height change ${r.lost.toFixed(3)} m in 10 s`)
      expect(Math.abs(r.lost)).toBeLessThan(100)
    })

    it(`${name}: V held, she goes down toward the planet's centre`, () => {
      const r = fly(profile, true)
      console.info(`[V] ${name}: lost ${r.lost.toFixed(0)} m in 10 s, thrust ${r.towardCentre.toExponential(2)} rad off the centre`)
      expect(r.lost).toBeGreaterThan(1000)
      expect(r.towardCentre).toBeLessThan(1e-6)
      expect(r.autopilot).toBe('off')
    })
  }

  it('in the yard (no frame body) V does nothing', () => {
    const craft = new Object3D()
    craft.position.set(0, 5, 0)
    const pilot = new BenchPilot(craft, 40, () => 'full')
    pilot.engage()
    const p0 = pilot.ship.worldPosition.clone()
    pilot.descend = true
    for (let i = 0; i < 120; i++) pilot.applyInput(IDLE, DT)
    expect(pilot.ship.worldPosition.distanceTo(p0)).toBeLessThan(0.01)
  })
})
