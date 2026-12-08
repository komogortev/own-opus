/**
 * Writes tunables into a scene's live objects. Each scene calls the applier for what it owns, on
 * every panel change. Ship and spectator values are metres → layer units through `unitsPerMetre`.
 */
import type { KccWalker } from '@/player/KccWalker'
import type { PerspectiveCamera } from 'three'
import type { FreeFlyCamera } from '@/layers/system/FreeFlyCamera'
import type { Player } from '@/player/Player'
import type { Ship } from '@/vehicles/Ship'
import type { Tunables } from './tunables'
import { baseFov, setBaseFov } from '@/render/fovByAspect'

export interface FootTargets {
  walker: KccWalker
  /** Holds `runBoost` and `lookPerPx` (SurfaceModule, StationModule). */
  input: { runBoost: number; lookPerPx: number }
  /** Holds `cameraDistance` (SurfaceLayer, CharacterPawn). */
  rig: { cameraDistance: number }
  camera: PerspectiveCamera
}

export function applyFoot(t: Tunables, f: FootTargets): void {
  const w = f.walker
  w.walkSpeed = t.walker.walkSpeed
  w.jumpSpeed = t.walker.jumpSpeed
  w.accel = t.walker.accel
  w.profile.slopeClimbDeg = t.walker.slopeClimbDeg
  f.input.runBoost = t.walker.runBoost
  f.input.lookPerPx = t.footCamera.lookPerPx
  f.rig.cameraDistance = t.footCamera.distance
  if (baseFov(f.camera) !== t.footCamera.fovDeg) setBaseFov(f.camera, t.footCamera.fovDeg) // portrait refits it
}

export interface FlightTargets {
  ship: Ship
  player: Player
  unitsPerMetre: number
}

export function applyFlight(t: Tunables, f: FlightTargets): void {
  const u = f.unitsPerMetre
  const s = f.ship.spec
  s.thrust = s.mass * t.ship.accel * u
  s.minAccel = t.ship.minAccel * u
  s.rampS = t.ship.rampS
  s.turnRate = (t.ship.turnRateDeg * Math.PI) / 180
  s.boostCap = t.ship.boostCap
  s.cap = { perSecond: t.ship.capPerSecond, min: t.ship.capMin * u, max: t.ship.capMax * u }
  const c: FreeFlyCamera = f.player.controller
  c.lookPerPx = t.fly.lookPerPx
  c.boostFactor = t.fly.boost
  c.wheelStep = t.fly.wheelStep
  f.player.boardEaseS = t.transition.boardEaseS
  f.player.leaveCoastS = t.transition.leaveCoastS
}
