/**
 * The character in the station interior: the shared KCC walker (`@/player/KccWalker`, the same
 * calibrated numbers as on planet-a) under ARTIFICIAL gravity: up is station +Y everywhere, |g| is
 * the station's `artificialG` (1 g). Coordinates are station-local metres; the station's orbit and
 * attitude never reach this class (they are the frame's business).
 *
 * Fall-through detector: the feet are checked against the sector layout (`probeGround`): inside a
 * walkable box (floor, step, ramp) deeper than `fallThroughTolerance`, or with no floor under them at
 * all (fell out of the sector), counts a step.
 */
import { Vector3 } from 'three'
import type { CharacterMoverProfile } from '@/vendor/physics'
import { KccWalker, WALKER_PROFILE } from '@/player/KccWalker'
import { EARTH_G } from '@/universe/scale'
import { probeGround, type SectorBox } from './sectorLayout'
import type { StationPhysics } from './StationPhysics'

const STATION_UP = new Vector3(0, 1, 0)

export class StationWalker extends KccWalker {
  /** Artificial gravity along −Y, m/s². */
  gravity: number

  constructor(
    physics: StationPhysics,
    private readonly boxes: readonly SectorBox[],
    gravity: number = EARTH_G,
    profile: CharacterMoverProfile = WALKER_PROFILE,
  ) {
    super(physics.world, profile)
    this.gravity = gravity
    this.fallThroughTolerance = 0.1
  }

  protected upAt(_p: Vector3, out: Vector3): Vector3 {
    return out.copy(STATION_UP)
  }

  protected gravityAt(_p: Vector3): number {
    return this.gravity
  }

  /** Feet height, station-local m. */
  get feetY(): number {
    return this.position.y - this.footOffset
  }

  depthBelowGround(): number {
    const g = probeGround(this.boxes, this.position.x, this.feetY, this.position.z)
    if (g.embed > 0) return g.embed
    if (g.ground === null) return 100 // nothing under the feet: out of the sector
    return -(this.feetY - g.ground)
  }

  /** Height of the feet above the floor under them, m (null: no floor). */
  heightAboveFloor(): number | null {
    const g = probeGround(this.boxes, this.position.x, this.feetY, this.position.z)
    return g.ground === null ? null : this.feetY - g.ground
  }

  /** Stands the body with its feet at `feet` (+ clearance), facing `heading` (projected ⟂ up). */
  placeAt(feet: { x: number; y: number; z: number }, heading?: { x: number; y: number; z: number }, clearance = 0.05): void {
    this.up.copy(STATION_UP)
    this.position.set(feet.x, feet.y + this.footOffset + clearance, feet.z)
    if (heading) this.heading.set(heading.x, heading.y, heading.z)
    this.reprojectHeading()
    this.airState = 'none' // a placement ends a jump
    this.fallSpeed = 0
    this.onSkin = false // a placement is not ground he was carried on
    this.velocity.set(0, 0, 0)
    this.syncOrientation()
  }
}
