/**
 * The station interior's Rapier world (ENTITIES §2 `InteriorWorld`): station-local metres, static
 * cuboid colliders from the sector layout, plus the character's KCC capsule. World gravity is zero
 * and the world is never stepped (nothing dynamic yet): the KCC applies our own artificial gravity
 * (`StationWalker`). The universe's physics never sees this world.
 */
import { RAPIER, WORLD_QUERY_GROUPS, initRapier } from '@/vendor/physics'
import { boxQuat, type SectorBox } from './sectorLayout'

export interface StationPhysicsOptions {
  /** Leave out every box this returns false for (known positives: floors or stairs removed). */
  include?: (b: SectorBox) => boolean
}

export class StationPhysics {
  readonly world: RAPIER.World
  readonly staticColliders: number
  private disposed = false
  private readonly ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })
  /** Colliders of `glass` and `xray` (the passages' see-through skin) boxes: solid to bodies, transparent to sight casts. */
  private readonly glass = new Set<number>()
  private readonly seeThrough = (c: RAPIER.Collider) => !this.glass.has(c.handle)
  /** Sliding door leaves (O40): transparent to sight casts like glass, and skipped by the camera cast (`passDoors`). */
  private readonly doorLeaves = new Set<number>()
  private readonly seeThroughDoors = (c: RAPIER.Collider) => !this.glass.has(c.handle) && !this.doorLeaves.has(c.handle)
  private readonly passDoors = (c: RAPIER.Collider) => !this.doorLeaves.has(c.handle)

  /** Registers a door leaf: sight casts pass it, and so does a cast with `passDoors` (the chase camera). */
  markDoorLeaf(c: RAPIER.Collider): void {
    this.doorLeaves.add(c.handle)
  }

  private constructor(boxes: readonly SectorBox[], opts: StationPhysicsOptions) {
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 })
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    let n = 0
    for (const b of boxes) {
      if (!b.collide || (opts.include && !opts.include(b))) continue
      const desc = RAPIER.ColliderDesc.cuboid(b.half[0], b.half[1], b.half[2]).setTranslation(b.center[0], b.center[1], b.center[2])
      if (b.rotX || b.rotY || b.quat) desc.setRotation(boxQuat(b))
      const col = this.world.createCollider(desc, body)
      if (b.kind === 'glass' || b.kind === 'xray') this.glass.add(col.handle)
      n++
    }
    this.staticColliders = n
    // The world is never stepped: build the query pipeline now, BEFORE the mover's capsule exists.
    this.world.updateSceneQueries()
  }

  static async create(boxes: readonly SectorBox[], opts: StationPhysicsOptions = {}): Promise<StationPhysics> {
    await initRapier()
    return new StationPhysics(boxes, opts)
  }

  get colliderCount(): number {
    return this.world.colliders.len()
  }

  /**
   * Distance from `from` along unit `dir` to the first static collider, capped at `max`
   * (the chase camera pulls in to it). `exclude` = the character's capsule; no character capsule
   * is ever hit (`WORLD_QUERY_GROUPS`, slice 2: NPC capsules are indexed once the lift refreshes queries). `sight`: glass does not
   * stop the ray (a line of sight, not a body). `passDoors`: sliding door leaves do not stop it (the chase camera: a
   * door shutting between him and a trailing camera must not snap it in).
   */
  castDistance(from: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, max: number, exclude?: RAPIER.Collider, sight = false, passDoors = false): number {
    this.ray.origin = { x: from.x, y: from.y, z: from.z }
    this.ray.dir = { x: dir.x, y: dir.y, z: dir.z }
    const filter = sight ? this.seeThroughDoors : passDoors ? this.passDoors : undefined
    const hit = this.world.castRay(this.ray, max, true, undefined, WORLD_QUERY_GROUPS, exclude, undefined, filter)
    return hit ? hit.timeOfImpact : max
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.world.free()
  }
}
