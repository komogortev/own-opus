/**
 * S3b physics: one Rapier 0.14 world per surface layer, planet-centred, 1 unit = 1 m.
 *
 *  - World gravity is ZERO. Each fixed step every dynamic body gets `resetForces` and then one force
 *    G·M·m / r² toward the planet centre (PLAN §4 "Gravity with Rapier"). `worldGravity` exists only
 *    for the known positive (−Y world gravity, the flat-world habit) and must stay zero otherwise.
 *  - Static colliders: a ball at sea level (the floor of last resort), plus a trimesh per terrain
 *    tile near the player, built from the tile's grid buffers (the same heights the mesh shows).
 *  - Dynamic bodies: dropped balls (CCD on).
 *  - Floating origin (PLAN S4 slice H4.1, `docs/plans/s4-handover.md` §2): Rapier is float32, so at pseudo-real Earth
 *    (R 63.78 km) a planet-centred coordinate is spaced 7.8 mm. Rapier therefore holds `p − origin`, where `origin` is
 *    a planet-centred point in doubles that `rebase` moves to the subject. Everything this class takes or gives back
 *    (tile centres, balls, gravity) stays planet-centred metres; only the Rapier world sees the shifted frame.
 */
import type { PlanetDescriptor } from '@/prefabs/planet/types'
import type { TileBuffers } from '@/prefabs/planet/tiles/tileBuffers'
import { Vector3 } from 'three'
import { RAPIER, initRapier } from '@/vendor/physics'

export interface SurfacePhysicsOptions {
  /** Known positive only. Default zero. */
  worldGravity?: { x: number; y: number; z: number }
  /** Apply the per-body point force each step. Default true. */
  pointGravity?: boolean
}

/**
 * The vessel's ground (PLAN S4 H4.4): coarser tile colliders under a landing ship, in their own collision group. The
 * walker's queries (`WORLD_QUERY_GROUPS`, groups 1 and 4) never see them; the hull's sweep (`VESSEL_QUERY_GROUPS`)
 * sees them, the fine tiles and the sea ball.
 */
export const VESSEL_GROUND_GROUPS = (0x0008 << 16) | 0x0008
export const VESSEL_QUERY_GROUPS = (0x0008 << 16) | 0x0008

/**
 * A landed vessel's decks and boards (PLAN S4 H4.5): the walker's group (1), seen by every query but the hull's sweep
 * (her own sweep must not touch her own decks).
 */
export const VESSEL_DECK_GROUPS = (0x0001 << 16) | 0xfff7

/** A hull sweep's first contact: `toi` ∈ [0, 1] of the move. */
export interface VesselHit {
  toi: number
}

/** How far the subject may get from the origin before `followOrigin` moves it, m [proposal]: float32 spacing 15 µm there. */
export const REBASE_M = 256

/**
 * Who the origin follows (PLAN shared-frame A1, `docs/plans/shared-frame.md`: one origin owner per surface world), in
 * rank: him ashore (`TernAshore`), else her (the descent view's hull sweep), else the surface scene's walker.
 */
export type OriginRole = 'ashore' | 'vessel' | 'walker'
export const ORIGIN_RANK: readonly OriginRole[] = ['ashore', 'vessel', 'walker']
/** A claim's subject: planet-centred metres, or null while it has none yet (the claim below it then rules). */
export type OriginSubject = () => { x: number; y: number; z: number } | null

export interface BallState {
  id: number
  position: [number, number, number]
  velocity: [number, number, number]
}

export class SurfacePhysics {
  readonly world: RAPIER.World
  private tileColliders = new Map<string, { body: RAPIER.RigidBody; collider: RAPIER.Collider; centre: readonly [number, number, number] }>()
  private vesselTiles = new Map<string, { body: RAPIER.RigidBody; centre: readonly [number, number, number] }>()
  private balls = new Map<number, RAPIER.RigidBody>()
  private boxSets = new Map<string, RAPIER.RigidBody>()
  private nextBall = 1
  private disposed = false
  private readonly pointGravity: boolean
  private readonly seaBody: RAPIER.RigidBody
  /** Sea-level ball collider. */
  readonly seaBall: RAPIER.Collider
  /**
   * The Rapier world's origin in planet-centred metres (doubles). Rapier position = planet position − origin. Read it
   * by reference (the walker does); only `rebase` writes it.
   */
  readonly origin = new Vector3()
  /** Times the origin moved. */
  rebases = 0
  private readonly originClaims = new Map<OriginRole, OriginSubject>()
  /** Main-thread time spent creating trimesh colliders, last call and max (ms). */
  colliderBuildMs = { last: 0, max: 0 }

  private constructor(readonly desc: PlanetDescriptor, opts: SurfacePhysicsOptions) {
    const g = opts.worldGravity ?? { x: 0, y: 0, z: 0 }
    this.world = new RAPIER.World(g)
    this.pointGravity = opts.pointGravity ?? true
    const body = (this.seaBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()))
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
    const o = this.origin
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(b.centre[0] - o.x, b.centre[1] - o.y, b.centre[2] - o.z))
    const collider = this.world.createCollider(RAPIER.ColliderDesc.trimesh(verts, idx), body)
    this.tileColliders.set(b.key, { body, collider, centre: [b.centre[0], b.centre[1], b.centre[2]] })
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

  /**
   * Fixed oriented boxes the walker stands on (PLAN S4 H4.5: a landed vessel's decks and boards), planet-centred metres,
   * one body at their first box (local offsets keep float32 precision); replaces a set of the same key.
   */
  addBoxes(key: string, boxes: readonly { center: readonly number[]; half: readonly number[]; quat?: readonly number[] }[]): void {
    this.removeBoxes(key)
    if (!boxes.length) return
    const c0 = boxes[0]!.center
    const o = this.origin
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(c0[0]! - o.x, c0[1]! - o.y, c0[2]! - o.z))
    for (const b of boxes) {
      const q = b.quat ?? [0, 0, 0, 1]
      const d = RAPIER.ColliderDesc.cuboid(b.half[0]!, b.half[1]!, b.half[2]!)
        .setTranslation(b.center[0]! - c0[0]!, b.center[1]! - c0[1]!, b.center[2]! - c0[2]!)
        .setRotation({ x: q[0]!, y: q[1]!, z: q[2]!, w: q[3]! })
        .setCollisionGroups(VESSEL_DECK_GROUPS)
      this.world.createCollider(d, body)
    }
    this.boxSets.set(key, body)
    this.world.updateSceneQueries()
  }

  removeBoxes(key: string): void {
    const b = this.boxSets.get(key)
    if (!b) return
    this.boxSets.delete(key)
    this.world.removeRigidBody(b)
    this.world.updateSceneQueries()
  }

  hasBoxes(key: string): boolean {
    return this.boxSets.has(key)
  }

  /** The vessel's ground tiles (H4.4): a trimesh like `addTileCollider`, in `VESSEL_GROUND_GROUPS`. */
  addVesselTile(b: TileBuffers): void {
    if (this.vesselTiles.has(b.key)) return
    const verts = b.positions.slice(0, b.gridVertexCount * 3)
    const idx = b.indices.slice(0, b.gridIndexCount)
    const o = this.origin
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(b.centre[0] - o.x, b.centre[1] - o.y, b.centre[2] - o.z))
    this.world.createCollider(RAPIER.ColliderDesc.trimesh(verts, idx).setCollisionGroups(VESSEL_GROUND_GROUPS), body)
    this.vesselTiles.set(b.key, { body, centre: [b.centre[0], b.centre[1], b.centre[2]] })
  }

  removeVesselTile(key: string): void {
    const c = this.vesselTiles.get(key)
    if (!c) return
    this.vesselTiles.delete(key)
    this.world.removeRigidBody(c.body)
  }

  vesselTileKeys(): string[] {
    return [...this.vesselTiles.keys()]
  }

  /**
   * Sweeps `shape` at `rotation` from `from` to `to` (planet-centred metres; Rapier sees them minus the origin) against
   * the ground; the first contact, or null. A shape already touching at `from` hits at toi 0 only if it moves further in.
   */
  sweep(shape: RAPIER.Shape, rotation: { x: number; y: number; z: number; w: number }, from: Vector3, to: Vector3): VesselHit | null {
    const o = this.origin
    const hit = this.world.castShape(
      { x: from.x - o.x, y: from.y - o.y, z: from.z - o.z },
      rotation,
      { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z },
      shape,
      0,
      1,
      false, // touching at `from` and moving away (a lift-off) is no contact
      undefined,
      VESSEL_QUERY_GROUPS,
    )
    return hit ? { toi: hit.time_of_impact } : null
  }

  dropBall(at: { x: number; y: number; z: number }, radius = 0.3, velocity = { x: 0, y: 0, z: 0 }): number {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x - this.origin.x, at.y - this.origin.y, at.z - this.origin.z).setLinvel(velocity.x, velocity.y, velocity.z).setCcdEnabled(true),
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
    const o = this.origin
    return { id, position: [p.x + o.x, p.y + o.y, p.z + o.z], velocity: [v.x, v.y, v.z] }
  }

  /**
   * Moves the origin to `to` (planet-centred metres). Every rigid body in the world (tiles, the sea ball, balls, anything
   * a caller added straight to `world`) shifts by the difference, so no planet-centred pose changes. A collider with no
   * body (the walker's capsule) is not moved: its owner writes it from `origin` on its next move.
   */
  rebase(to: { x: number; y: number; z: number }): void {
    const dx = to.x - this.origin.x
    const dy = to.y - this.origin.y
    const dz = to.z - this.origin.z
    if (dx === 0 && dy === 0 && dz === 0) return
    // Tiles and the sea ball are placed from their planet-centred centres (doubles), so no rounding of an earlier frame
    // is carried over; any other body (balls, a caller's own) from its Rapier position + the old origin.
    const o = this.origin
    const placed = new Set<number>([this.seaBody.handle])
    for (const c of this.tileColliders.values()) {
      c.body.setTranslation({ x: c.centre[0] - to.x, y: c.centre[1] - to.y, z: c.centre[2] - to.z }, false)
      placed.add(c.body.handle)
    }
    for (const c of this.vesselTiles.values()) {
      c.body.setTranslation({ x: c.centre[0] - to.x, y: c.centre[1] - to.y, z: c.centre[2] - to.z }, false)
      placed.add(c.body.handle)
    }
    this.seaBody.setTranslation({ x: -to.x, y: -to.y, z: -to.z }, false)
    this.world.bodies.forEach((b) => {
      if (placed.has(b.handle)) return
      const t = b.translation()
      b.setTranslation({ x: t.x + o.x - to.x, y: t.y + o.y - to.y, z: t.z + o.z - to.z }, false)
    })
    this.origin.set(to.x, to.y, to.z)
    this.rebases++
    this.world.updateSceneQueries()
  }

  /**
   * PLAN shared-frame A1: `role` claims the origin for `subject`; the returned release drops only this claim (a later
   * claim of the same role is left alone).
   */
  claimOrigin(role: OriginRole, subject: OriginSubject): () => void {
    this.originClaims.set(role, subject)
    return () => {
      if (this.originClaims.get(role) === subject) this.originClaims.delete(role)
    }
  }

  /** The ruling claim: the highest-ranked role whose subject has a place now (null: none; the origin stays). */
  originOwner(): { role: OriginRole; at: { x: number; y: number; z: number } } | null {
    for (const role of ORIGIN_RANK) {
      const at = this.originClaims.get(role)?.()
      if (at) return { role, at }
    }
    return null
  }

  /**
   * PLAN shared-frame A1: the one place the game moves the origin. On the ruling claim's subject once it is more than
   * `limit` from the origin; every caller in a step asks the same subject, so a step rebases at most once (before A1 two
   * callers rebased on her and on him, back and forth, once he was 256 m from her). Returns whether it moved.
   */
  settleOrigin(limit = REBASE_M): boolean {
    const o = this.originOwner()
    return o ? this.followOrigin(o.at, limit) : false
  }

  /** Rebase on `subject` (planet-centred) once it is more than `limit` metres from the origin. Returns whether it moved. */
  followOrigin(subject: { x: number; y: number; z: number }, limit = REBASE_M): boolean {
    const o = this.origin
    const d2 = (subject.x - o.x) ** 2 + (subject.y - o.y) ** 2 + (subject.z - o.z) ** 2
    if (d2 <= limit * limit) return false
    this.rebase(subject)
    return true
  }

  /** Point gravity on every dynamic body, then one world step of `dt`. */
  step(dt: number): void {
    if (this.pointGravity) {
      const GM = this.desc.G * this.desc.mass
      for (const b of this.balls.values()) {
        b.resetForces(true)
        const t = b.translation()
        const p = { x: t.x + this.origin.x, y: t.y + this.origin.y, z: t.z + this.origin.z } // planet-centred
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
    this.vesselTiles.clear()
    this.boxSets.clear()
    this.balls.clear()
    this.world.free()
  }
}
