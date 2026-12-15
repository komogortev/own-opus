/**
 * Walking on a sphere: the shared KCC walker (`@/player/KccWalker`) with up = radial at the capsule
 * centre and g from the descriptor at the current radius. A straight walk follows a great circle
 * (the base class re-projects the heading onto each new tangent plane).
 *
 * The step itself, the velocity smoothing and the slope limit live in `KccWalker` (extracted for the
 * station interior, 2026-12-01); this file keeps only what is spherical.
 */
import type { Vector3 } from 'three'
import type { PlanetDescriptor } from '@/prefabs/planet/types'
import type { CharacterMoverProfile } from '@/vendor/physics'
import { KccWalker, WALKER_PROFILE } from '@/player/KccWalker'
import type { SurfacePhysics } from './SurfacePhysics'

export { WALKER_PROFILE }
export type { WalkInput } from '@/player/KccWalker'

export class SphereWalker extends KccWalker {
  /** Rapier sees him at `position − physics.origin` (H4.1 floating origin); `position` stays planet-centred metres. */
  protected override readonly origin: Vector3

  constructor(
    physics: SurfacePhysics,
    private readonly desc: PlanetDescriptor,
    profile: CharacterMoverProfile = WALKER_PROFILE,
  ) {
    super(physics.world, profile)
    this.origin = physics.origin
  }

  protected upAt(p: Vector3, out: Vector3): Vector3 {
    return out.copy(p).normalize()
  }

  protected gravityAt(p: Vector3): number {
    return this.desc.gravityAt(p.length())
  }

  depthBelowGround(): number {
    return -this.altitude()
  }

  /** Puts the body on the surface above direction `dir`, facing `heading` (projected). */
  placeAt(dir: { x: number; y: number; z: number }, heading?: { x: number; y: number; z: number }, clearance = 0.3): void {
    this.up.set(dir.x, dir.y, dir.z).normalize()
    const r = this.desc.surfaceRadiusAt(this.up) + this.footOffset + clearance
    this.position.copy(this.up).multiplyScalar(r)
    if (heading) this.heading.set(heading.x, heading.y, heading.z)
    this.reprojectHeading()
    this.airState = 'none' // a placement ends a jump
    this.fallSpeed = 0
    this.onSkin = false // a placement is not ground he was carried on
    this.velocity.set(0, 0, 0)
    this.syncOrientation()
  }

  /** Height of the feet above the analytic surface (descriptor), metres. */
  altitude(): number {
    const r = this.position.length()
    this.tmp.copy(this.position).divideScalar(r)
    return r - this.footOffset - this.desc.surfaceRadiusAt(this.tmp)
  }
}
