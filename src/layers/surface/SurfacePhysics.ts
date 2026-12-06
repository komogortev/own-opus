/**
 * S3b physics: one Rapier 0.14 world per surface layer, planet-centred, 1 unit = 1 m.
 *
 *  - World gravity is ZERO. Each fixed step every dynamic body gets `resetForces` and then one force
 *    G·M·m / r² toward the planet centre (PLAN §4 "Gravity with Rapier"). `worldGravity` exists only
 *    for the known positive (−Y world gravity, the flat-world habit) and must stay zero otherwise.
 *  - Static colliders: a ball at sea level (the floor of last resort), plus a trimesh per terrain
 *    tile near the player, built from the tile's grid buffers (the same heights the mesh shows).
 *  - Dynamic bodies: dropped balls (CCD on).
 */
import type { PlanetDescriptor } from '@/prefabs/planet/types'
import type { TileBuffers } from '@/prefabs/planet/tiles/tileBuffers'
import { RAPIER, initRapier } from '@/vendor/physics'

export interface SurfacePhysicsOptions {
  /** Known positive only. Default zero. */
  worldGravity?: { x: number; y: number; z: number }
  /** Apply the per-body point force each step. Default true. */
  pointGravity?: boolean
}

export interface BallState {
  id: number
  position: [number, number, number]
  velocity: [number, number, number]
}

export class SurfacePhysics {
  readonly world: RAPIER.World
  private tileColliders = new Map<string, { body: RAPIER.RigidBody; collider: RAPIER.Collider }>()
  private balls = new Map<number, RAPIER.RigidBody>()
  private nextBall = 1
  private disposed = false
  private readonly pointGravity: boolean
  /** Sea-level ball collider. */
  readonly seaBall: RAPIER.Collider
  /** Main-thread time spent creating trimesh colliders, last call and max (ms). */
  colliderBuildMs = { last: 0, max: 0 }

  private constructor(readonly desc: PlanetDescriptor, opts: SurfacePhysicsOptions) {
    const g = opts.worldGravity ?? { x: 0, y: 0, z: 0 }
    this.world = new RAPIER.World(g)
    this.pointGravity = opts.pointGravity ?? true
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    this.seaBall = this.world.createCollider(RAPIER.ColliderDesc.ball(desc.radius), body)
  }

  static async create(desc: PlanetDescriptor, opts: SurfacePhysicsOptions = {}): Promise<SurfacePhysics> {
    await initRapier()
    return new SurfacePhysics(desc, opts)
  }

  get tileColliderCount(): number {
    return this.tileColliders.size
  }

  /** All colliders in the world (sea ball + tiles + balls + anything else, e.g. the walker capsule). */
  get colliderCount(): number {
    return this.world.colliders.len()
  }

  get ballCount(): number {
    return this.balls.size
  }

  hasTileCollider(key: string): boolean {
    return this.tileColliders.has(key)
  }

  tileColliderKeys(): string[] {
    return [...this.tileColliders.keys()]
  }

  /** Trimesh from the tile's grid (no skirts), body at the tile centre (local vertices keep precision). */
  addTileCollider(b: TileBuffers): void {
    if (this.tileColliders.has(b.key)) return
    const t0 = performance.now()
    const verts = b.positions.slice(0, b.gridVertexCount * 3)
    const idx = b.indices.slice(0, b.gridIndexCount)
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(b.centre[0], b.centre[1], b.centre[2]))
    const collider = this.world.createCollider(RAPIER.ColliderDesc.trimesh(verts, idx), body)
    this.tileColliders.set(b.key, { body, collider })
    const ms = performance.now() - t0
    this.colliderBuildMs.last = ms
    this.colliderBuildMs.max = Math.max(this.colliderBuildMs.max, ms)
  }

  removeTileCollider(key: string): void {
    const c = this.tileColliders.get(key)
    if (!c) return
    this.tileColliders.delete(key)
    this.world.removeRigidBody(c.body) // removes its collider too
  }

  /** Makes newly added/removed colliders visible to queries (KCC) before the next step. */
  refreshQueries(): void {
    this.world.updateSceneQueries()
  }

  dropBall(at: { x: number; y: number; z: number }, radius = 0.3, velocity = { x: 0, y: 0, z: 0 }): number {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinvel(velocity.x, velocity.y, velocity.z).setCcdEnabled(true),
    )
    this.world.createCollider(RAPIER.ColliderDesc.ball(radius).setDensity(500).setRestitution(0.3).setFriction(0.8), body)
    const id = this.nextBall++
    this.balls.set(id, body)
    return id
  }

  removeBall(id: number): void {
    const b = this.balls.get(id)
    if (!b) return
    this.balls.delete(id)
    this.world.removeRigidBody(b)
  }

  ballIds(): number[] {
    return [...this.balls.keys()]
  }

  ball(id: number): BallState | null {
    const b = this.balls.get(id)
    if (!b) return null
    const p = b.translation()
    const v = b.linvel()
    return { id, position: [p.x, p.y, p.z], velocity: [v.x, v.y, v.z] }
  }

  /** Point gravity on every dynamic body, then one world step of `dt`. */
  step(dt: number): void {
    if (this.pointGravity) {
      const GM = this.desc.G * this.desc.mass
      for (const b of this.balls.values()) {
        b.resetForces(true)
        const p = b.translation()
        const r2 = p.x * p.x + p.y * p.y + p.z * p.z
        const r = Math.sqrt(r2)
        if (!(r > 0)) continue
        const f = (GM * b.mass()) / r2 / r // divided by r: the force is f · (−p)
        b.addForce({ x: -p.x * f, y: -p.y * f, z: -p.z * f }, true)
      }
    }
    this.world.timestep = dt
    this.world.step()
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.tileColliders.clear()
    this.balls.clear()
    this.world.free()
  }
}
