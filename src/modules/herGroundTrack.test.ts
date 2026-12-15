/**
 * Her ground track (owner: the Tern's own sinusoid on the planet, behind Z, with R5): the point under her over her
 * predicted lap, painted on the turning ground. Exit: flown with the full flight model for the lap, the point under her
 * stays on the track while she coasts, on toy and pseudo-real (the worst in the first seconds: the prediction's 2 s
 * samples cut the corner of the assist's pull, R5's own line too). KNOWN POSITIVE: a track that forgets the planet turns while she flies
 * (every point turned by the spin now) misses by far more.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Group, Object3D, Vector3 } from 'three'
import { loadHeightmaps } from '@/universe/heightmaps'
import { BenchPilot } from '@/forge/pilot'
import { STATION_PILOT } from './ternHelm'
import { ternBerthPose } from '@/station/ternBerth'
import { stationInSystem } from '@/vehicles/carrierFrame'
import { herPath, stationCarry } from './orbitLineMount'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { UniverseFrames, planetSpinAngle } from '@/universe/station'
import type { RigInput } from '@/player/CameraRig'
import { PATH_SAMPLES } from '@/vehicles/orbitPredict'
import { LIFT, groundTrackPoints } from './herGroundTrack'

beforeAll(loadHeightmaps)
const DT = 1 / 60
const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }
const W: RigInput = { forward: 1, right: 0, jump: false, run: false }

/** The least angle from unit `d` to the great-circle polyline through the unit directions `pts`, rad. */
function angleToTrack(d: Vector3, pts: readonly Vector3[]): number {
  let best = Infinity
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]!, b = pts[i + 1]!
    for (let k = 0; k <= 16; k++) best = Math.min(best, d.angleTo(a.clone().lerp(b, k / 16).normalize()))
  }
  return best
}

function lap(profile: ScaleProfile) {
  const clock = { t: 5_000.25 }
  const frames = new UniverseFrames(profile.planets, profile.station)
  const sid = profile.station.id
  const node = frames.carry('tern', sid)
  const craft = new Object3D()
  const berth = ternBerthPose()
  craft.position.set(...berth.position)
  craft.quaternion.set(...berth.quaternion)
  node.local.position.copy(craft.position)
  const pilot = new BenchPilot(craft, 40, () => 'full', { ...STATION_PILOT, frame: stationInSystem(frames, sid, frames.bodies, () => clock.t) })
  pilot.ship.vel.set(0, 0, 0)
  pilot.engage()
  const step = (input: RigInput) => {
    clock.t += DT
    pilot.applyInput(input, DT)
    node.local.position.copy(craft.position)
  }
  for (let i = 0; i < 60 * 120 && (i < 60 || pilot.steeredBy !== 'none'); i++) step(W)
  step(IDLE)
  const t0 = clock.t
  const her = herPath(pilot, { at: (id: string, at?: Vector3) => stationCarry(frames, sid, id, at ?? craft.position), t: t0 })!
  const planet = profile.planets.find((p) => p.id === her.body)!
  const sea = () => planet.radiusM
  const out = new Float32Array((PATH_SAMPLES + 1) * 3)
  const n = groundTrackPoints(her.path, t0, planet, sea, out)
  const track = Array.from({ length: n }, (_, i) => new Vector3(out[i * 3]!, out[i * 3 + 1]!, out[i * 3 + 2]!).normalize())
  // the known positive: every point turned by the spin now
  const frozen = her.path.points.map((p) => p.clone().normalize().applyAxisAngle(new Vector3(0, 1, 0), -planetSpinAngle(planet, t0)))
  // independently of the formula: the planet's group as the system scene turns it, her place into its local frame
  const g = new Group()
  const span = ((n - 1) * her.path.lapS) / PATH_SAMPLES
  let worst = 0, worstFrozen = 0
  for (let k = 1; clock.t - t0 < span; k++) {
    step(IDLE)
    if (k % 30 || pilot.steeredBy !== 'none') continue // caught by a hold: the line ends there (R5), she is no longer coasting
    g.rotation.y = planetSpinAngle(planet, clock.t)
    g.updateMatrixWorld(true)
    const under = g.worldToLocal(pilot.ship.rel.clone()).normalize()
    worst = Math.max(worst, angleToTrack(under, track))
    worstFrozen = Math.max(worstFrozen, angleToTrack(under, frozen))
  }
  return { worstM: worst * planet.radiusM, frozenM: worstFrozen * planet.radiusM, radius: planet.radiusM, lapS: her.path.lapS, spanS: span, end: her.path.end, n }
}

describe('her ground track over the lap, flown', () => {
  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL]] as const)
    it(`${name}: the point under her stays within 0.5 % of the radius of the track; KNOWN POSITIVE the track turned by today's spin only misses by over 5 %`, () => {
      const r = lap(profile)
      console.info(`[ground track] ${name}: lap ${r.lapS.toFixed(0)} s, flown ${r.spanS.toFixed(0)} s (${r.end}, ${r.n} points); off the track at most ${r.worstM.toFixed(1)} m (${((100 * r.worstM) / r.radius).toFixed(3)} % of the radius); KP spin frozen ${r.frozenM.toFixed(0)} m`)
      expect(r.spanS).toBeGreaterThan(r.lapS / 4)
      expect(r.worstM).toBeLessThan(0.005 * r.radius)
      expect(r.frozenM).toBeGreaterThan(0.05 * r.radius)
    })
})

describe('the track on the ground', () => {
  it('each point at the surface radius under it, lifted a hair that grows with its distance from her (the eye): the lift arithmetic', () => {
    const planet = TOY.planets[0]!
    const pts = [new Vector3(3000, 0, 0), new Vector3(0, 0, 3000), new Vector3(-3000, 0, 0)]
    const out = new Float32Array(9)
    const ground = (d: Vector3) => 2000 + 30 * d.z // a slope: the surface radius is read per point
    expect(groundTrackPoints({ points: pts, end: 'lap', lapS: 1000 }, 0, planet, ground, out)).toBe(3)
    const r = (i: number) => Math.hypot(out[i * 3]!, out[i * 3 + 1]!, out[i * 3 + 2]!)
    const dir = (i: number) => new Vector3(out[i * 3]!, out[i * 3 + 1]!, out[i * 3 + 2]!).normalize()
    for (let i = 0; i < 3; i++) {
      const lift = r(i) - ground(dir(i))
      expect(lift).toBeGreaterThanOrEqual(LIFT.minM)
      expect(lift).toBeLessThan(LIFT.minM + LIFT.perM * 6000)
    }
    expect(r(0) - ground(dir(0))).toBeCloseTo(Math.max(LIFT.minM, LIFT.perM * 1000), 6) // under her, 1 km up: the least lift
    expect(r(2) - ground(dir(2))).toBeGreaterThan(r(0) - ground(dir(0))) // across the planet: more
  })
})
