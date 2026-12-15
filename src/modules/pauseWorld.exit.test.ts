/**
 * Pause world exit test (owner 2026-12-14: "start pause world, forks first", forks as recommended): a Tern paused
 * mid-descent hangs where she is while paused and, resumed, flies on the identical trajectory, on toy and pseudo-real.
 * The flight runs as the station runs it: frames through the fixed-step loop (`FixedStepper`), each step advancing the
 * world clock and then the ship.
 *
 * KNOWN POSITIVE: a pause that holds only her (the world clock running on through the paused frames, as if the ship
 * alone were stopped) puts her off the unpaused trajectory once she goes on.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadHeightmaps } from '@/universe/heightmaps'
import { Object3D, Vector3 } from 'three'
import { BenchPilot } from '@/forge/pilot'
import { STATION_PILOT } from '@/modules/ternHelm'
import { ternBerthPose } from '@/station/ternBerth'
import { stationInSystem } from '@/vehicles/carrierFrame'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { UniverseFrames } from '@/universe/station'
import { FixedStepper } from '@/universe/time'
import { WorldPause } from '@/universe/pause'
import type { RigInput } from '@/player/CameraRig'

const FIXED_DT = 1 / 60 // the station's step (StationModule)
const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }
const BEFORE = 300
const PAUSED = 180
const AFTER = 300

type Pause = 'none' | 'world' | 'ship-only'

/** V held from dock 3; `pause` from frame BEFORE for PAUSED frames. Her place (star frame) after every step. */
function fly(profile: ScaleProfile, pause: Pause) {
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
  const pilot = new BenchPilot(craft, 30, () => 'slow', { ...STATION_PILOT, frame: stationInSystem(frames, sid, frames.bodies, () => clock.t) })
  pilot.ship.vel.set(0, 0, 0)
  pilot.engage()
  pilot.descend = true
  const p = new WorldPause()
  const stepper = new FixedStepper(FIXED_DT, 5, p)
  const path: Vector3[] = []
  const held = { moved: 0, clock: 0 }
  for (let f = 0; f < BEFORE + (pause === 'none' ? 0 : PAUSED) + AFTER; f++) {
    const pausedNow = pause !== 'none' && f >= BEFORE && f < BEFORE + PAUSED
    p.set(pause === 'world' && pausedNow)
    const at = pilot.ship.worldPosition.clone()
    const t = clock.t
    const n = stepper.frame(1 / 60)
    if (pause === 'ship-only' && pausedNow) clock.t += 1 / 60 // the KP: the world runs on, she alone is held
    for (let k = 0; k < n && !(pause === 'ship-only' && pausedNow); k++) {
      clock.t += FIXED_DT
      pilot.applyInput(IDLE, FIXED_DT)
      path.push(pilot.ship.worldPosition.clone())
    }
    if (pausedNow) (held.moved = Math.max(held.moved, pilot.ship.worldPosition.distanceTo(at))), (held.clock = Math.max(held.clock, Math.abs(clock.t - t)))
  }
  const altitude = pilot.ship.altitude
  pilot.dispose()
  return { path, held, altitude }
}

describe('pause world: a Tern paused mid-descent goes on as if never paused', () => {
  beforeAll(loadHeightmaps)

  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL]] as const) {
    it(`${name}: paused ${PAUSED} frames she and the clock stand; resumed, the identical trajectory (KP: the clock running on puts her off it)`, () => {
      const a = fly(profile, 'none')
      const b = fly(profile, 'world')
      const k = fly(profile, 'ship-only')
      const worst = (x: Vector3[]) => x.reduce((m, v, i) => Math.max(m, v.distanceTo(a.path[i]!)), 0)
      const offB = worst(b.path)
      const offK = worst(k.path)
      console.info(
        `[pause] ${name}: ${a.path.length} steps, ${(a.altitude / 1000).toFixed(2)} km up at the end; paused: she moved ${b.held.moved} m, the clock ${b.held.clock} s; ` +
          `off the unpaused path ${offB} m (KP world running on: ${offK.toFixed(1)} m)`,
      )
      expect(b.path.length).toBe(a.path.length)
      expect(b.held.moved).toBe(0)
      expect(b.held.clock).toBe(0)
      expect(offB).toBe(0)
      expect(k.path.length).toBe(a.path.length)
      expect(offK).toBeGreaterThan(1)
    })
  }
})
