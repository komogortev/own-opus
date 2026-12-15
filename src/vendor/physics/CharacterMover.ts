import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import type { CharacterMoverProfile, MoveResult } from './types'

/**
 * [universe-spike change] Interaction groups (Rapier packs memberships << 16 | filter). Every
 * character capsule is a member of group 1 only; movers and world queries pass `WORLD_QUERY_GROUPS`
 * (member of and filtering group 0), so they see walls, floors and the lift (default groups: all)
 * but never another character's capsule. Without it, a capsule indexed by a later
 * `updateSceneQueries()` (the moving lift) is a stale obstacle for every other body (station slice 2).
 * Closed venue gates are members of group 2 only: `WORLD_QUERY_GROUPS` filters it too, so they stop
 * every body and ray, except a mover that `holdsKeys` (`KEYHOLDER_QUERY_GROUPS`, group 0 alone).
 */
export const CHARACTER_GROUPS = (0x0002 << 16) | 0xffff
export const GATE_COLLIDER_GROUPS = (0x0004 << 16) | 0xffff
export const WORLD_QUERY_GROUPS = (0x0001 << 16) | 0x0005
export const KEYHOLDER_QUERY_GROUPS = (0x0001 << 16) | 0x0001

/**
 * Kinematic character mover — wraps a Rapier `KinematicCharacterController` plus
 * its capsule collider and resolves caller-driven motion against the static
 * geometry registered in a {@link PhysicsWorld}.
 *
 * One {@link move} call performs collide-and-slide, autostep, snap-to-ground and
 * slope handling in a single pass and returns ONE corrected delta — collapsing a
 * "two position-writer" architecture into a single authority. The caller still
 * owns *desired* motion + gravity (e.g. a carry-impulse model); the mover only
 * *corrects* it. It never simulates rigid-body dynamics — the controller is
 * purely kinematic resolution.
 *
 * Construct via {@link PhysicsWorld.createCharacterMover}. Static obstacle geometry
 * must be registered on the host world (via `addStaticMesh`, which runs
 * `updateSceneQueries()` — required for the controller to see obstacles in this
 * never-stepped world). Register ALL static geometry BEFORE creating movers: the
 * mover's capsule is a live collider in the shared world, so an `addStaticMesh`
 * call made after mover creation indexes the capsule into the query pipeline and
 * subsequent `spherePenetration`/`castRayDown`/`shapeCastSphere` calls can hit the
 * character's own capsule. (The KCC itself always excludes its own collider.)
 *
 * Behaviour verified against the never-stepped trimesh world in the S0 spike
 * (`three-dbox/docs/PLAN-EX-NAV-RESOLVER-2026-06-19.md` §7): grounding, smooth
 * autostep up, smooth snap-to-ground down, collide-and-slide, and anti-tunnelling
 * of large single-tick displacements (swept by construction).
 */
export class CharacterMover {
  private readonly _world: RAPIER.World
  private readonly _ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
  private readonly _collider: RAPIER.Collider
  private readonly _controller: RAPIER.KinematicCharacterController
  private _disposed = false
  /** [universe-spike change] This body walks through closed venue gates (the station's own people). */
  holdsKeys = false
  /** [universe-spike change] The lift does not leave while this body stands in its car (the player, O74; `Lift.ts`). */
  stopsLift = false

  /** @internal Construct via {@link PhysicsWorld.createCharacterMover}. */
  constructor(world: RAPIER.World, profile: CharacterMoverProfile) {
    this._world = world

    // Parentless capsule collider — the controller moves it kinematically; it is
    // never driven by simulation (this world is never stepped).
    this._collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(profile.capsuleHalfHeight, profile.capsuleRadius).setCollisionGroups(CHARACTER_GROUPS),
    )

    try {
      const cc = world.createCharacterController(profile.offset ?? 0.01)
      cc.setUp({ x: 0, y: 1, z: 0 })
      // Kinematic resolution only — never transfer momentum into dynamic bodies.
      cc.setApplyImpulsesToDynamicBodies(false)

      const maxStepUp = profile.maxStepUp ?? 0
      if (maxStepUp > 0) cc.enableAutostep(maxStepUp, profile.minStepWidth ?? 0.1, false)

      const snap = profile.snapToGroundDistance ?? 0
      if (snap > 0) cc.enableSnapToGround(snap)

      cc.setMaxSlopeClimbAngle(((profile.slopeClimbDeg ?? 45) * Math.PI) / 180)
      cc.setMinSlopeSlideAngle(((profile.slopeSlideDeg ?? 30) * Math.PI) / 180)
      this._controller = cc
    } catch (e) {
      // Don't leave an orphan capsule registered in the world if controller setup
      // fails — remount-heavy consumers would accumulate them until world.free().
      world.removeCollider(this._collider, false)
      throw e
    }
  }

  /**
   * [universe-spike change] Set the controller's up axis and align the capsule to it. On a sphere
   * "up" is radial and changes every step, so the caller sets it before each {@link move}.
   * `rotation` must rotate local +Y onto `up` (the capsule's axis is local Y).
   */
  setUp(up: { x: number; y: number; z: number }, rotation: { x: number; y: number; z: number; w: number }): void {
    this._controller.setUp(up)
    this._collider.setRotation(rotation)
  }

  /** [universe-spike change] The capsule collider (to exclude it from queries, count it). */
  get collider(): RAPIER.Collider {
    return this._collider
  }

  /**
   * Resolve one tick. `currentPos` is the capsule CENTRE in world space; `desired`
   * is this tick's desired translation delta — typically `(carry + input + gravity) · dt`.
   * Apply the returned `applied` delta to the character's position and write once.
   *
   * @returns a fresh {@link MoveResult} (safe to retain across frames).
   */
  move(currentPos: THREE.Vector3, desired: THREE.Vector3): MoveResult {
    this._collider.setTranslation({ x: currentPos.x, y: currentPos.y, z: currentPos.z })
    this._controller.computeColliderMovement(
      this._collider,
      { x: desired.x, y: desired.y, z: desired.z },
      undefined,
      // [universe-spike change] never another character's capsule; closed gates unless it holds keys
      this.holdsKeys ? KEYHOLDER_QUERY_GROUPS : WORLD_QUERY_GROUPS,
    )
    const m = this._controller.computedMovement()
    const n = this._controller.numComputedCollisions()
    const normals: THREE.Vector3[] = []
    for (let i = 0; i < n; i++) {
      const c = this._controller.computedCollision(i)
      if (c) normals.push(new THREE.Vector3(c.normal1.x, c.normal1.y, c.normal1.z))
    }
    return {
      applied: new THREE.Vector3(m.x, m.y, m.z),
      grounded: this._controller.computedGrounded(),
      collisions: n,
      normals,
    }
  }

  /**
   * [universe-spike change, 2026-12-07] The surface straight below `pos` (the capsule centre) along −`up`, within `max`
   * metres: its normal written into `out`, or null when nothing is in reach. Same query groups as {@link move}; the
   * capsule itself is excluded. The walker's slope limit reads it to tell a stair tread from a slope.
   */
  groundNormal(pos: THREE.Vector3, up: THREE.Vector3, max: number, out: THREE.Vector3): THREE.Vector3 | null {
    return this.groundHit(pos, up, max, out) === null ? null : out
  }

  /**
   * [universe-spike change, 2026-12-12, PLAN S4 H4.1] As {@link groundNormal}, and the distance from `pos` along −`up`
   * to that surface (the ray's time of impact, metres); null when nothing is in reach.
   */
  groundHit(pos: THREE.Vector3, up: THREE.Vector3, max: number, normalOut: THREE.Vector3): number | null {
    this._ray.origin = { x: pos.x, y: pos.y, z: pos.z }
    this._ray.dir = { x: -up.x, y: -up.y, z: -up.z }
    const hit = this._world.castRayAndGetNormal(this._ray, max, true, undefined, this.holdsKeys ? KEYHOLDER_QUERY_GROUPS : WORLD_QUERY_GROUPS, this._collider)
    if (!hit) return null
    normalOut.set(hit.normal.x, hit.normal.y, hit.normal.z)
    return hit.timeOfImpact
  }

  /** Release the controller + capsule collider. Call before disposing the host PhysicsWorld. Idempotent. */
  dispose(): void {
    if (this._disposed) return
    this._disposed = true
    this._world.removeCharacterController(this._controller)
    this._world.removeCollider(this._collider, false)
  }
}
