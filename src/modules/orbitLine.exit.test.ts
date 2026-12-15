/**
 * Readouts R5 exit (`docs/research/flight-readouts.md` §6: "Line passes within a stated distance of where she is after
 * coasting 1/4 lap"). At the helm, sails raised, W until she leaves the station's reach; then the keys let go: the
 * path predicted at that moment against where the full flight model puts her a quarter lap later.
 * Stated: within 0.1 % of her radius. KNOWN POSITIVE: a Kepler conic from the same state (no orbit assist) misses by
 * far more. Held by the station (she lets go at the berth): the line is where the station carries her; KNOWN POSITIVE on
 * pseudo-real, a coast from the station's velocity at her place misses by over 1 %.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadHeightmaps } from '@/universe/heightmaps'
import { Object3D, Vector3 } from 'three'
import { BenchPilot } from '@/forge/pilot'
import { STATION_PILOT } from './ternHelm'
import { ternBerthPose } from '@/station/ternBerth'
import { stationInSystem } from '@/vehicles/carrierFrame'
import { herPath, stationCarry } from './orbitLineMount'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { UniverseFrames } from '@/universe/station'
import type { RigInput } from '@/player/CameraRig'
import { orbitStep } from '@/vehicles/shipPhysics'
import { distanceToPath } from '@/vehicles/orbitPredict'
import { coastStep } from '@/vehicles/Ship'

const DT = 1 / 60
const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }
const W: RigInput = { forward: 1, right: 0, jump: false, run: false }

function coast(profile: ScaleProfile, held = false) {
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
  const pilot = new BenchPilot(craft, 40, () => 'full', { ...STATION_PILOT, frame: stationInSystem(frames, sid, frames.bodies, () => clock.t) }) // the game's flight frame (ternHelm)
  pilot.ship.vel.set(0, 0, 0)
  pilot.engage()
  const step = (input: RigInput) => {
    clock.t += DT
    pilot.applyInput(input, DT)
    node.local.position.copy(craft.position)
  }
  const sh = pilot.ship
  let thrustS = 0
  if (held) for (let i = 0; i < 60; i++) step(IDLE) // she lets go at the berth: the station's reach holds her
  else for (let i = 0; i < 60 * 120 && (i < 60 || pilot.steeredBy !== 'none'); i++) step(W), (thrustS += DT)
  step(IDLE) // the keys let go: the first coasting step (out of reach, her hold is gone)
  const steered0 = pilot.steeredBy
  const t0 = performance.now()
  const carry = { at: (id: string, at?: Vector3) => stationCarry(frames, sid, id, at ?? craft.position), t: clock.t }
  const her = herPath(pilot, carry)!
  for (let i = 0; i < 9; i++) herPath(pilot, carry)
  const uncarried = herPath(pilot)!.path.points // the known positive when held: a coast from the station's velocity
  const costMs = (performance.now() - t0) / 10
  const f = sh.frame!
  const body = { mu: f.mu, radius: f.radius, surfaceRadius: f.surfaceRadius, soiRadius: f.soiRadius }
  const from = { rel: sh.rel.clone(), vel: (held ? sh.reference! : sh.vel).clone(), orbitRadius: held ? NaN : sh.orbitRadius, settled: !held && sh.settled, accel: sh.accel }
  const path = her.path
  expect(her.body).toBe(f.id)
  expect(path.points[0]!.distanceTo(sh.rel)).toBe(0)
  // the known positive: a Kepler conic from the same state (gravity only)
  const kep = [from.rel.clone()]
  {
    const r = from.rel.clone(), v = from.vel.clone(), h = path.lapS / 2048
    for (let i = 0; i < 2048; i++) orbitStep(r, v, f.mu, h, null), r.addScaledVector(v, h), kep.push(r.clone())
  }
  const fine = [from.rel.clone()]
  {
    const st = { rel: from.rel.clone(), vel: from.vel.clone(), orbitRadius: from.orbitRadius, settled: from.settled }
    for (let t = 0; t < path.lapS / 2; t += DT) coastStep(st, body, from.accel, DT), st.rel.addScaledVector(st.vel, DT), fine.push(st.rel.clone())
  }
  const r0 = from.rel.length()
  const mode0 = sh.mode
  for (let t = 0; t < path.lapS / 4; t += DT) step(IDLE)
  const miss = distanceToPath(sh.rel, path.points)
  const kepler = distanceToPath(sh.rel, kep)
  const fineMiss = distanceToPath(sh.rel, fine)
  const steeredQ = pilot.steeredBy
  // settled now (a long coast): predicted again, coarse from the start, against another quarter lap
  const settled1 = sh.settled
  const t1 = performance.now()
  const again = herPath(pilot, { ...carry, t: clock.t })!.path.points
  const costSettledMs = performance.now() - t1
  const againPath = herPath(pilot, { ...carry, t: clock.t })!.path
  // the second leg: a quarter lap, or until a hold catches her (the line's end says where)
  let caughtAt: Vector3 | null = null
  let missSettled = 0
  for (let t = 0; t < path.lapS / 4; t += DT) {
    step(IDLE)
    if (pilot.steeredBy !== 'none') { caughtAt = sh.rel.clone(); break }
    missSettled = Math.max(missSettled, distanceToPath(sh.rel, again))
  }
  const catchMiss = caughtAt ? caughtAt.distanceTo(againPath.points[againPath.points.length - 1]!) : NaN
  return { costMs, steered0, profile: profile.grade, thrustS, mode0, mode: sh.mode, steered: pilot.steeredBy, r0, lapS: path.lapS, end: path.end, alt: sh.altitude, miss, settled1, costSettledMs, missSettled, caught: !!caughtAt, againEnd: againPath.end, catchMiss, kepler, fineMiss, steeredQ, pathEnd: path.end, pathEndAt: path.points[path.points.length - 1]!, uncarried: distanceToPath(sh.rel, uncarried), radius: sh.rel.length() }
}

describe('readouts R5: her orbit line', () => {
  beforeAll(loadHeightmaps)
  for (const profile of [TOY, PSEUDO_REAL]) {
    it(`${profile.grade}: a quarter lap of coasting ends on the line predicted when the keys let go`, () => {
      const r = coast(profile)
      console.info(`[orbit line] ${r.profile}: predicted in ${r.costMs.toFixed(2)} ms; thrust ${r.thrustS.toFixed(1)} s, coasting ${r.mode0} → ${r.mode} (${r.steered}), radius ${r.r0.toFixed(0)} → ${r.radius.toFixed(0)} m, lap ${r.lapS.toFixed(0)} s, path ends ${r.end}; a quarter lap on: off the line ${r.miss.toFixed(2)} m (${((r.miss / r.r0) * 100).toFixed(4)} % of her radius); KP Kepler ${r.kepler.toFixed(0)} m; replay at the sim's step ${r.fineMiss.toFixed(2)} m. Settled ${r.settled1}: predicted in ${r.costSettledMs.toFixed(2)} ms, the next quarter lap at most ${r.missSettled.toFixed(2)} m off; ${r.caught ? `caught by the station ${r.catchMiss.toFixed(0)} m from the line's end (${r.againEnd})` : `not caught (line ends ${r.againEnd})`}; first line ends ${r.pathEnd}`)
      expect(r.mode0).toBe('orbit-assist')
      expect(r.miss / r.r0).toBeLessThan(0.001)
      expect(r.kepler / r.r0).toBeGreaterThan(0.01)
      expect(r.settled1).toBe(true)
      expect(r.steeredQ).toBe('none')
      expect(r.missSettled / r.r0).toBeLessThan(0.001)
      expect(r.caught).toBe(r.againEnd === 'station')
      if (r.caught) expect(r.catchMiss).toBeLessThan(200)
    }, 240_000)
    it(`${profile.grade}: let go inside the station's reach, the line starts from the station's velocity and she stays on it`, () => {
      const r = coast(profile, true)
      console.info(`[orbit line] ${r.profile} held: ${r.steered0} → ${r.steered}, coasting ${r.mode0}, radius ${r.r0.toFixed(0)} → ${r.radius.toFixed(0)} m, lap ${r.lapS.toFixed(0)} s; a quarter lap on: off the line ${r.miss.toFixed(2)} m (${((r.miss / r.r0) * 100).toFixed(4)} %); KP a coast from the station's velocity ${r.uncarried.toFixed(1)} m`)
      expect(r.steered0).toBe('station')
      if (profile === PSEUDO_REAL) expect(r.uncarried / r.r0).toBeGreaterThan(0.01)
      expect(r.miss / r.r0).toBeLessThan(0.001)
    }, 240_000)
  }
})
