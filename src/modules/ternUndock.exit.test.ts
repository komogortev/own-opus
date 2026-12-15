/**
 * PLAN S4 slice H4.2 exit test (`docs/plans/s4-handover.md` §3): the Tern undocks from dock 3 into her planet's frame.
 *
 * - Across the switch her world position stays within 1 mm and her world velocity within 1 mm/s (toy, pseudo-real).
 *   "Before" is her node on the frame tree (carried by the station at the berth); "after" is the ship in the planet's
 *   frame plus the planet's own world pose. KNOWN POSITIVE: the station-local pose copied into the planet frame
 *   unconverted is off by the station's orbit radius (km).
 * - The cap at the station reads the planet's altitude (≈ 0.4 × 4 km on both grades). KNOWN POSITIVE: the station's
 *   old flat ground (1 km under the station) reads ≈ 1 km.
 * - Station-keeping: no input, she stays at the berth as drawn in the station. KNOWN POSITIVE: steering against the
 *   end-of-step carrier velocity (not mid-step) sinks her off it.
 * - Flown out and back: re-dock in the capture, and the world pose she flies (planet frame) and the one she is drawn
 *   at (through the station's node) agree within 1 mm at every step.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Object3D, Vector3 } from 'three'
import { BenchPilot, CARRIER_REACH_M } from '@/forge/pilot'
import { STATION_PILOT, backAtBerth } from '@/modules/ternHelm'
import { ternBerthPose } from '@/station/ternBerth'
import { speedCap, speedCapFor } from '@/vehicles/shipPhysics'
import { stationInPlanet, type PilotFrame } from '@/vehicles/carrierFrame'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { UniverseFrames } from '@/universe/station'
import { makePose } from '@/universe/frames'
import type { RigInput } from '@/player/CameraRig'
import { loadHeightmaps } from '@/universe/heightmaps'
import type { SpeedClass } from '@/vehicles/tern'

const DT = 1 / 60
const T0 = 5_000.25 // an arbitrary time: the station is not at its orbit's phase 0
const H = 1e-3
const MM = 1e-3
const LENGTH = 40

function rig(forward = 0, right = 0): RigInput {
  return { forward, right, jump: false, run: false }
}

function setup(profile: ScaleProfile, mutate?: (f: PilotFrame) => PilotFrame) {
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
  const real = stationInPlanet(frames, sid, planet, () => clock.t)
  const frame = mutate ? mutate(real) : real
  const pose = makePose()
  const worldOf = (id: string, t: number) => frames.pose(id, t, pose).position.clone()
  const velOf = (id: string, t: number) => worldOf(id, t + H).sub(worldOf(id, t - H)).divideScalar(2 * H)
  return { clock, frames, sid, planet, node, craft, frame, worldOf, velOf, berth: new Vector3(...berth.position) }
}

type S = ReturnType<typeof setup>

/** Undock: the berthed craft's world pose (her node) before, the ship's (planet frame + planet) after. */
function undock(s: S, cls: SpeedClass = 'full') {
  const before = s.worldOf('tern', s.clock.t)
  const vBefore = s.velOf('tern', s.clock.t)
  const pilot = new BenchPilot(s.craft, LENGTH, () => cls, { ...STATION_PILOT, frame: s.frame })
  pilot.ship.vel.set(0, 0, 0) // as `TernHelm.take`
  pilot.engage()
  const after = pilot.ship.worldPosition.clone().add(s.worldOf(s.planet.id, s.clock.t))
  const vAfter = pilot.ship.vel.clone().add(s.velOf(s.planet.id, s.clock.t))
  return { pilot, dp: after.distanceTo(before), dv: vAfter.distanceTo(vBefore), speed: vBefore.length(), orbitR: s.worldOf(s.sid, s.clock.t).distanceTo(s.worldOf(s.planet.id, s.clock.t)) }
}

/** One fixed step as the station layer runs it: the clock first, then the pilot; the node follows the craft. */
function step(s: S, pilot: BenchPilot, input: RigInput) {
  s.clock.t += DT
  pilot.applyInput(input, DT)
  s.node.local.position.copy(s.craft.position)
  s.node.local.quaternion.copy(s.craft.quaternion)
}

/** World position she flies (ship + planet) vs where she is drawn (station node), m. */
const drawnVsFlown = (s: S, pilot: BenchPilot) => pilot.ship.worldPosition.clone().add(s.worldOf(s.planet.id, s.clock.t)).distanceTo(s.worldOf('tern', s.clock.t))

const GRADES: [string, ScaleProfile][] = [
  ['toy', TOY],
  ['pseudo-real', PSEUDO_REAL],
]

describe('H4.2 undock: the Tern into her planet’s frame', () => {
  beforeAll(loadHeightmaps)

  it('KNOWN POSITIVE: the station-local pose copied into the planet frame unconverted is off by the orbit radius', () => {
    for (const [name, profile] of GRADES) {
      const s = setup(profile, (f) => ({ ...f, toFlight: () => {}, carrierVelocity: (_p, o) => o.set(0, 0, 0) }))
      const r = undock(s)
      console.info(`[undock KP] ${name}: Δposition ${(r.dp / 1000).toFixed(3)} km (orbit radius ${(r.orbitR / 1000).toFixed(3)} km), Δvelocity ${r.dv.toFixed(1)} m/s`)
      expect(r.dp).toBeGreaterThan(1000)
      expect(r.dv).toBeGreaterThan(1)
    }
  })

  it('autopilot hold carried past the carrier’s reach keeps her world velocity (review of H4.2: the relative course read as absolute braked her orbit)', () => {
    const s = setup(TOY)
    const { pilot } = undock(s, 'full')
    for (let i = 0; i < 60 * 8 && pilot.relSpeed < 60; i++) step(s, pilot, rig(1))
    expect(pilot.toggleAutopilot()).toBe('hold')
    let crossed = -1
    let gap = Infinity
    for (let i = 0; i < 60 * 120 && crossed < 0; i++) {
      step(s, pilot, rig())
      if (s.craft.position.length() > CARRIER_REACH_M) {
        crossed = i
        const v = pilot.ship.vel.clone()
        step(s, pilot, rig()) // the first step flown beyond the reach re-expresses the course
        gap = pilot.course.distanceTo(v)
      }
    }
    console.info(`[autopilot] crossed the reach after ${(crossed / 60).toFixed(1)} s at ${pilot.relSpeed.toFixed(1)} m/s rel; |course − velocity| ${gap.toFixed(3)} m/s (her world speed in the planet frame ${pilot.ship.speed.toFixed(0)} m/s)`)
    expect(crossed).toBeGreaterThan(0)
    expect(gap).toBeLessThan(1) // the relative course left unconverted is off by the carrier's speed (km/s)
  })

  for (const [name, profile] of GRADES) {
    it(`${name}: across the switch, world position within 1 mm and world velocity within 1 mm/s`, () => {
      const s = setup(profile)
      const r = undock(s)
      console.info(`[undock] ${name}: Δposition ${(r.dp / MM).toExponential(2)} mm, Δvelocity ${(r.dv / MM).toExponential(2)} mm/s (she moves at ${r.speed.toFixed(1)} m/s in the star frame, orbit radius ${(r.orbitR / 1000).toFixed(3)} km)`)
      expect(r.dp).toBeLessThan(MM)
      expect(r.dv).toBeLessThan(MM)
    })

    it(`${name}: the cap at the station reads the planet’s altitude (KNOWN POSITIVE: the old flat ground reads 1 km)`, () => {
      const s = setup(profile)
      const { pilot } = undock(s)
      step(s, pilot, rig())
      const alt = pilot.ship.altitude
      const capWas = (() => {
        const old = new BenchPilot(new Object3D().copy(s.craft), LENGTH, () => 'full', STATION_PILOT)
        old.applyInput(rig(), DT)
        return { alt: old.ship.altitude, cap: old.ship.cap }
      })()
      console.info(`[cap] ${name}: altitude ${alt.toFixed(1)} m (station centre ${profile.station.altitudeM} m), cap ${pilot.ship.cap.toFixed(1)} m/s = ${(pilot.ship.cap / alt).toFixed(3)} × altitude; frame ${pilot.ship.frame?.id}; old flat ground: altitude ${capWas.alt.toFixed(1)} m, cap ${capWas.cap.toFixed(1)} m/s`)
      expect(pilot.ship.frame?.id).toBe(profile.station.parent.id)
      const berthAlt = s.worldOf('tern', s.clock.t).distanceTo(s.worldOf(s.planet.id, s.clock.t)) - s.planet.radiusM
      expect(Math.abs(alt - berthAlt)).toBeLessThan(1) // the berth's own altitude (it sits off the station's centre); one step moved her
      expect(pilot.ship.cap).toBe(speedCap(alt, speedCapFor(1)))
      expect(pilot.ship.cap / alt).toBeCloseTo(0.4, 3)
      expect(capWas.alt).toBeLessThan(1100) // the known positive: the flat ground 1 km under the station
    })

    it(`${name}: no input, she keeps station at the berth (KNOWN POSITIVE: the end-of-step carrier velocity sinks her)`, () => {
      const hold = (back: 'mid' | 'end') => {
        const s = setup(profile, (f) => (back === 'mid' ? f : { ...f, carrierVelocity: (p, o) => f.carrierVelocity(p, o, 0) }))
        const { pilot } = undock(s)
        let worst = 0
        let worstSeam = 0
        for (let i = 0; i < 600; i++) {
          step(s, pilot, rig())
          worst = Math.max(worst, s.craft.position.distanceTo(s.berth))
          worstSeam = Math.max(worstSeam, drawnVsFlown(s, pilot))
        }
        return { worst, worstSeam, rel: pilot.relSpeed }
      }
      const mid = hold('mid')
      const end = hold('end')
      console.info(`[keep] ${name}: 10 s at the berth, drift ${(mid.worst / MM).toFixed(3)} mm, drawn vs flown ${(mid.worstSeam / MM).toExponential(2)} mm, rel speed ${mid.rel.toExponential(2)} m/s; KP end-of-step: drift ${(end.worst / MM).toFixed(1)} mm`)
      expect(mid.worst).toBeLessThan(MM)
      expect(mid.worstSeam).toBeLessThan(MM)
      expect(end.worst).toBeGreaterThan(MM) // the known positive fails the same 1 mm gate
    })

    it(`${name}: flown 200 m out and back (sails folded), she is back in the capture; drawn and flown agree within 1 mm all the way`, () => {
      const s = setup(profile)
      const { pilot } = undock(s, 'slow')
      let worstSeam = 0
      let far = 0
      const fly = (secs: number, input: RigInput) => {
        for (let t = 0; t < secs; t += DT) {
          step(s, pilot, input)
          worstSeam = Math.max(worstSeam, drawnVsFlown(s, pilot))
          far = Math.max(far, s.craft.position.distanceTo(s.berth))
        }
      }
      fly(50, rig(1)) // ahead at manoeuvring speed (5 m/s)
      fly(10, rig(0)) // dampers: to rest relative to the station
      const restRel = pilot.relSpeed
      // and back: point her at the berth and fly in, stopping in the capture
      const home = () => s.berth.clone().sub(s.craft.position)
      for (let i = 0; i < 60 * 120 && !backAtBerth(s.craft.position, pilot.relSpeed, s.berth); i++) {
        const d = home()
        const dist = d.length()
        const fwd = new Vector3(0, 0, -1).applyQuaternion(s.craft.quaternion)
        const want = Math.min(1, dist / 40)
        // a crude pilot: thrust along the craft's forward toward home, scaled down near it
        const k = fwd.dot(d.normalize()) * want
        step(s, pilot, rig(k))
        worstSeam = Math.max(worstSeam, drawnVsFlown(s, pilot))
      }
      const docked = backAtBerth(s.craft.position, pilot.relSpeed, s.berth)
      console.info(`[round trip] ${name}: out to ${far.toFixed(1)} m, rest rel speed ${restRel.toExponential(2)} m/s, back: ${docked ? 'in the capture' : 'NOT docked'} at ${s.craft.position.distanceTo(s.berth).toFixed(2)} m, ${pilot.relSpeed.toFixed(2)} m/s rel; drawn vs flown worst ${(worstSeam / MM).toExponential(2)} mm; in reach of the carrier: ${far < CARRIER_REACH_M}`)
      expect(far).toBeGreaterThan(200)
      expect(restRel).toBeLessThan(0.05)
      expect(worstSeam).toBeLessThan(MM)
      expect(docked).toBe(true)
    })
  }
})
