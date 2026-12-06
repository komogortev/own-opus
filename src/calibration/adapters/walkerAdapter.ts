/**
 * Thin adapter: SphereWalker + SurfacePhysics on a smooth owner-scale sphere (R 2 km, g 9.81), so
 * the character rows measure at the target scale before S3c. The ONLY file in the harness that
 * touches the walker's API; phase 2 re-points it if S3c changes that API.
 *
 * Obstacles (ramps, steps) are fixed cuboids placed on the tangent plane at the north pole,
 * ahead of a body facing +X. Curvature over 20 m is 0.1 m: well below the step sizes probed.
 */
import { Quaternion, Vector3 } from 'three'
import type { PlanetDescriptor } from '@/prefabs/planet/types'
import { SphereWalker, WALKER_PROFILE } from '@/layers/surface/SphereWalker'
import { SurfacePhysics } from '@/layers/surface/SurfacePhysics'
import { RAPIER } from '@/vendor/physics'
import type { CharacterMoverProfile } from '@/vendor/physics'
import { REF_PLANET } from '../targets'

export const DT = 1 / 60

/** A perfectly smooth planet: the sea-level ball is the ground. */
export function smoothPlanet(radius: number = REF_PLANET.radius, g: number = REF_PLANET.g): PlanetDescriptor {
  const G = 1
  const mass = (g * radius * radius) / G
  return {
    kind: 'planet',
    seed: 0,
    paletteName: 'custom',
    G,
    mass,
    radius,
    surfaceGravity: g,
    soiRadius: radius * 8,
    maxHeight: 0,
    terrain: { maxHeight: 0, seaLevel: 0.5, frequency: 1, octaves: 1, lacunarity: 2, gain: 0.5, contrast: 1, exponent: 1 },
    palette: [],
    heightAt: () => 0,
    surfaceRadiusAt: () => radius,
    elevationAt: () => 0.5,
    colorAtElevation: () => [1, 1, 1],
    colorAt: () => [1, 1, 1],
    gravityAt: (r: number) => (G * mass) / (r * r),
  }
}

export type Obstacle =
  | { kind: 'ramp'; deg: number; startAhead: number; length?: number }
  | { kind: 'step'; height: number; startAhead: number }

/** Overrides for the known positive / tuning (undefined = the code's own value). */
export interface WalkerOverrides {
  walkSpeed?: number
  jumpSpeed?: number
  profile?: Partial<CharacterMoverProfile>
}

export interface WalkerRig {
  walker: SphereWalker
  desc: PlanetDescriptor
  /** One fixed step with input. */
  step(input: { forward?: number; right?: number; jump?: boolean; boost?: number }): void
  /** Height of the feet above the smooth sphere, m. */
  altitude(): number
  /** Tangential speed over the last step, m/s. */
  speed(): number
  dispose(): void
}

export async function makeWalkerRig(obstacles: Obstacle[] = [], o: WalkerOverrides = {}): Promise<WalkerRig> {
  const desc = smoothPlanet()
  const physics = await SurfacePhysics.create(desc)
  const R = desc.radius
  for (const ob of obstacles) addObstacle(physics, R, ob)
  physics.refreshQueries()
  const walker = new SphereWalker(physics, desc, { ...WALKER_PROFILE, ...o.profile })
  walker.stopOnRelease = true // the rig measures his body, as `SurfaceLayer` builds it
  if (o.walkSpeed !== undefined) walker.walkSpeed = o.walkSpeed
  if (o.jumpSpeed !== undefined) walker.jumpSpeed = o.jumpSpeed
  walker.placeAt({ x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, 0.05)
  let lastDist = walker.distanceWalked
  let lastSpeed = 0
  const step: WalkerRig['step'] = (inp) => {
    walker.step(DT, { forward: inp.forward ?? 0, right: inp.right ?? 0, jump: inp.jump ?? false, boost: inp.boost })
    physics.step(DT)
    lastSpeed = (walker.distanceWalked - lastDist) / DT
    lastDist = walker.distanceWalked
  }
  // Settle onto the ground.
  for (let i = 0; i < 60; i++) step({})
  return {
    walker,
    desc,
    step,
    altitude: () => walker.altitude(),
    speed: () => lastSpeed,
    dispose: () => {
      walker.dispose()
      physics.dispose()
    },
  }
}

function addObstacle(physics: SurfacePhysics, R: number, ob: Obstacle): void {
  const world = physics.world
  if (ob.kind === 'ramp') {
    const hx = (ob.length ?? 30) / 2
    const hy = 0.5
    const th = (ob.deg * Math.PI) / 180
    // Low top edge at (startAhead, R − 0.02): buried 2 cm so the foot meets the ramp, not its lip.
    const edge = new Vector3(ob.startAhead, R - 0.02, 0)
    const local = new Vector3(-hx, hy, 0).applyAxisAngle(new Vector3(0, 0, 1), th)
    const c = edge.sub(local)
    const q = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), th)
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(c.x, c.y, c.z).setRotation(q))
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, 4), body)
  } else {
    const hx = 20
    // Top at R + height; extends 2 m below ground.
    const hy = (ob.height + 2) / 2
    const c = { x: ob.startAhead + hx, y: R + ob.height - hy, z: 0 }
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(c.x, c.y, c.z))
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, 4), body)
  }
}
