/**
 * The character's mover on every level (owner, 2026-11-30: the same base mechanics everywhere):
 * Rapier's kinematic character controller (KCC) plus our own gravity, velocity smoothing and slope
 * limit. Extracted from `SphereWalker` (S3b/S3c, calibration phases 1–2) so the station interior
 * (artificial gravity, flat up) runs the SAME step with the SAME calibrated numbers.
 *
 * A subclass says only what differs per place:
 *  - `upAt(p)`        the local up (radial on a planet; station +Y under artificial gravity);
 *  - `gravityAt(p)`   |g| along −up, m/s²;
 *  - `depthBelowGround()` how far the feet are below the ground they should stand on (the
 *                     fall-through detector; positive = below).
 *
 * Each fixed step: up → `setUp(up)` and the capsule rotated so its axis is `up`. The KCC applies no
 * gravity; we keep our own fall speed along −up and add it to the desired translation before
 * `computeColliderMovement`. Grounded → fall speed resets. The heading is re-projected onto the
 * plane ⟂ up (parallel transport on a sphere; a no-op on a flat floor).
 *
 * Calibration (2026-11-30, `docs/CALIBRATION.md`): the tangential velocity steers toward the input
 * at `accel` (input held) or `decel` (released). The slope limit is ours: Rapier 0.14's
 * `setMaxSlopeClimbAngle` had no measurable effect. Every obstacle normal steeper than
 * `profile.slopeClimbDeg` (and not a wall, < 85°) removes the uphill part of the move.
 */
import { Matrix4, Quaternion, Vector3 } from 'three'
import { CharacterMover, type CharacterMoverProfile, type RAPIER } from '@/vendor/physics'

export const WALKER_PROFILE: CharacterMoverProfile = {
  capsuleRadius: 0.35,
  capsuleHalfHeight: 0.55,
  offset: 0.02,
  maxStepUp: 0.35,
  minStepWidth: 0.15,
  snapToGroundDistance: 0.4,
  slopeClimbDeg: 45,
  slopeSlideDeg: 50,
}

export interface WalkInput {
  /** −1..1 along the heading. */
  forward: number
  /** −1..1 to the right of the heading. */
  right: number
  jump: boolean
  /** Speed multiplier (run). */
  boost?: number
}

/**
 * Ground within this below his feet, as he leaves the ground, keeps him steering until he lands (a riser, a tread's
 * lip, a flight run down), m [proposal]: above the station's step rise; off a ledge the ground under him is farther.
 */
export const AIR_REACH_M = 0.5
/** How far below the feet a walkable surface still counts as the tread he stands on (slope limit), m [proposal]. */
export const TREAD_REACH = 0.1

/**
 * The skin settle's reach, m (PLAN S4 H4.1, owner 2026-12-12: "Gate on walker too"). Rapier's controller keeps the
 * capsule `offset` (2 cm) off the ground only to within a few mm per step (measured 19.8–28.8 mm on a flat patch),
 * which shows as single-step pops of 1–12 mm in his path. After the move, a grounded walker whose gap differs from the
 * skin by no more than this is set to the skin exactly; a larger difference (a stair edge, a lip: the ray under him hit
 * another face than the one he stands on) is left to the controller.
 */
export const SKIN_SETTLE_M = 0.015
/** Where the settle holds him: this far beyond the controller's `offset`, so moving parallel he is never in contact, m. */
export const SKIN_CLEAR_M = 0.002

const ZERO_ORIGIN = Object.freeze({ x: 0, y: 0, z: 0 })

export abstract class KccWalker {
  readonly mover: CharacterMover
  /** Capsule centre, in the walker's frame, metres. */
  readonly position = new Vector3()
  readonly up = new Vector3(0, 1, 0)
  /** Unit vector ⟂ up the body faces. */
  readonly heading = new Vector3(1, 0, 0)
  readonly orientation = new Quaternion()
  /** Speed along −up, m/s (negative = moving up, after a jump). */
  fallSpeed = 0
  grounded = false
  /** Jog speed, m/s (calibration target 5). */
  walkSpeed = 5
  /**
   * Take-off speed, m/s (h = v²/2g: 5 → 1.27 m). OWNER QUESTION (calibration char.jumpH): game
   * ≈ 0.75 m (3.84 m/s, recommended) or real ≈ 0.5 m (3.13 m/s). Left at the pre-calibration value.
   */
  jumpSpeed = 5
  /** Acceleration toward the input velocity while input is held, m/s². */
  accel = 25
  /** Deceleration toward rest when input is released, m/s² (the NPCs' walk; the player's body skips it, `stopOnRelease`). */
  decel = 35
  /**
   * The player's body (owner 2026-12-05: "Character should not abide by the movement patterns of NPC and only read
   * the user input"): with no input it stands still at once, no glide on `decel` (at a run that glide was 2.2 m).
   * Set by `CharacterPawn`; NPC walkers keep it false.
   */
  stopOnRelease = false
  /**
   * Steering in the air (the build before). Off (default; owner 2026-12-14: "Once I jump and it is long until I land, and
   * I can keep walking during the flight, which should not affect my speed"; asked whether to freeze it: "Yes, freeze
   * it"): airborne (the last step left him neither grounded nor on the skin: a jump, or off a ledge) his velocity across
   * the ground keeps its take-off value; W/A/S/D and run act again once he lands. His heading (the camera) still turns.
   */
  airControl = false
  /** Velocity ⟂ up, m/s. */
  readonly velocity = new Vector3()
  /** Settle the controller's skin on grounded steps (`SKIN_SETTLE_M`). Off = the H4.1 known positive (the pops). */
  settleSkin = true
  /** Steps on which the skin settle moved him, and its largest move, m (tests, HUD). */
  skinSettles = 0
  /** The skin settle held him this step: next step adds no gravity (the ground carries him). */
  protected onSkin = false
  /** The ground's normal under him at the last settle. */
  private readonly skinNormal = new Vector3(0, 1, 0)
  skinSettleMaxM = 0
  /** Distance actually moved ⟂ up, metres. */
  distanceWalked = 0
  /** Steps whose feet ended more than `fallThroughTolerance` below the ground. */
  fallThroughSteps = 0
  fallThroughTolerance = 0.5
  /** Worst feet depth below the ground seen, metres (positive = below). */
  worstBelow = -Infinity

  /**
   * The physics world's origin in this walker's frame (PLAN S4 H4.1 floating origin): Rapier sees `position − origin`.
   * Zero by default (the station); `SphereWalker` shares `SurfacePhysics.origin` by reference, so a rebase is seen at once.
   */
  protected readonly origin: { readonly x: number; readonly y: number; readonly z: number } = ZERO_ORIGIN
  private readonly physPos = new Vector3()
  private desired = new Vector3()
  private target = new Vector3()
  private uphill = new Vector3()
  private steer = new Vector3()
  /** Rise gained against steep contacts since the last move without one, m. */
  private steepRise = 0
  private readonly groundN = new Vector3()
  protected tmp = new Vector3()
  private basisX = new Vector3()
  private basis = new Matrix4()

  /** This walker's own copy (the slope limit reads it live; tuning must not touch WALKER_PROFILE). */
  readonly profile: CharacterMoverProfile

  constructor(world: RAPIER.World, profile: CharacterMoverProfile = WALKER_PROFILE) {
    this.profile = { ...profile }
    this.mover = new CharacterMover(world, this.profile)
  }

  /** Writes the local up at `p` into `out` (unit) and returns it. */
  protected abstract upAt(p: Vector3, out: Vector3): Vector3
  /** Magnitude of gravity along −up at `p`, m/s². */
  protected abstract gravityAt(p: Vector3): number
  /** Feet depth below the ground they should stand on, metres (positive = below). */
  abstract depthBelowGround(): number

  /**
   * Grounded on walkable ground straight below: put the capsule exactly `offset` off it, along up. For a plane with
   * normal n under him the ray from his centre meets it at half-height + (radius + offset) / (n·up), slopes included.
   */
  private settleOnSkin(): boolean {
    const p = this.profile
    const offset = p.offset ?? 0.01
    this.upAt(this.position, this.up)
    const reach = this.footOffset + offset + SKIN_SETTLE_M * 2
    const toi = this.mover.groundHit(this.physPosition(), this.up, reach, this.groundN)
    if (toi === null) return false
    const c = this.groundN.dot(this.up)
    if (c < Math.cos(((p.slopeClimbDeg ?? 45) * Math.PI) / 180)) return false
    const correction = toi - (p.capsuleHalfHeight + (p.capsuleRadius + offset + SKIN_CLEAR_M) / c) // > 0: too high
    if (Math.abs(correction) > SKIN_SETTLE_M) return false
    this.position.addScaledVector(this.up, -correction)
    this.skinNormal.copy(this.groundN)
    this.skinSettles++
    this.skinSettleMaxM = Math.max(this.skinSettleMaxM, Math.abs(correction))
    return true
  }

  /** The capsule centre as the physics world holds it (`position − origin`). */
  protected physPosition(): Vector3 {
    const o = this.origin
    return this.physPos.set(this.position.x - o.x, this.position.y - o.y, this.position.z - o.z)
  }

  /** Capsule centre to feet, metres. */
  get footOffset(): number {
    return this.profile.capsuleHalfHeight + this.profile.capsuleRadius
  }

  /** Rotates the heading about `up` by `angle` radians (turning). */
  turn(angle: number): void {
    this.heading.applyAxisAngle(this.up, angle)
    this.reprojectHeading()
  }

  step(dt: number, input: WalkInput): void {
    this.upAt(this.position, this.up)
    this.syncOrientation()
    this.mover.setUp(this.up, this.orientation)

    if (input.jump && this.grounded) this.fallSpeed = -this.jumpSpeed
    // Held on the skin last step (and not jumping): the ground carries him, so no gravity goes into the controller,
    // which would otherwise meet the ground every step and nudge him (H4.1). The first step the settle fails, it resumes.
    if (this.onSkin && this.fallSpeed >= 0) this.fallSpeed = 0
    else this.fallSpeed += this.gravityAt(this.position) * dt

    const speed = this.walkSpeed * (input.boost ?? 1)
    const right = this.tmp.crossVectors(this.heading, this.up).normalize()
    this.target.copy(this.heading).multiplyScalar(input.forward).addScaledVector(right, input.right)
    if (this.target.lengthSq() > 1) this.target.normalize()
    this.target.multiplyScalar(speed)
    // Parallel transport: keep the velocity on the current plane ⟂ up.
    this.velocity.addScaledVector(this.up, -this.velocity.dot(this.up))
    // airborne (`airControl` off): no steering; the velocity keeps its take-off value
    if (!this.airborne()) {
      const rate = this.target.lengthSq() > 0 ? this.accel : this.stopOnRelease ? Infinity : this.decel
      this.steer.subVectors(this.target, this.velocity)
      const dv = this.steer.length()
      const maxDv = rate * dt
      if (dv > maxDv) this.steer.multiplyScalar(maxDv / dv)
      this.velocity.add(this.steer)
    }

    this.desired.copy(this.velocity).multiplyScalar(dt).addScaledVector(this.up, -this.fallSpeed * dt)
    // On the skin: lay the move along the ground he stands on (its normal from last step's settle), so the controller
    // slides parallel to it and never meets it; a level move into a slope made it collide and nudge him every step.
    if (this.onSkin && this.fallSpeed >= 0) this.desired.addScaledVector(this.skinNormal, -this.desired.dot(this.skinNormal))

    const res = this.mover.move(this.physPosition(), this.desired)
    this.limitSlope(res.applied, res.normals)
    this.position.add(res.applied)
    this.grounded = res.grounded
    if (this.grounded && this.fallSpeed > 0) this.fallSpeed = 0
    // Held on the skin he no longer touches the ground, so the controller stops calling him grounded: while he was
    // held, the settle's own ray (walkable ground within SKIN_SETTLE_M) is what grounds him.
    // A steep contact (a riser, a wall, a lip) hands the next step back to the controller with gravity, which its
    // autostep and snap need (the station's stairs: with no fall in the move, it never stepped up a riser).
    const cosWalk = Math.cos(((this.profile.slopeClimbDeg ?? 45) * Math.PI) / 180)
    const steepContact = res.normals.some((n) => n.dot(this.up) < cosWalk)
    this.onSkin = this.settleSkin && !steepContact && (this.grounded || this.onSkin) && this.fallSpeed >= 0 && this.settleOnSkin()
    if (this.onSkin) this.grounded = true

    const along = res.applied.dot(this.up)
    this.distanceWalked += Math.sqrt(Math.max(0, res.applied.lengthSq() - along * along))

    this.upAt(this.position, this.up)
    this.reprojectHeading()
    this.syncOrientation()

    const below = this.depthBelowGround()
    if (below > this.worstBelow) this.worstBelow = below
    if (below > this.fallThroughTolerance) this.fallThroughSteps++
  }

  /**
   * In the air for steering (`airControl` off). Decided once, on the first step he is neither grounded nor on the skin,
   * and held until he lands: rising (a jump), or no ground within `AIR_REACH_M` straight below his feet (off a ledge),
   * is the air; a tread within it is the stairs (a riser, a tread's lip, a sprint down a flight that leaves the treads):
   * he steers there as on the ground.
   */
  private airborne(): boolean {
    if (this.airControl || this.grounded || this.onSkin) {
      this.airState = 'none'
      return false
    }
    if (this.airState === 'none') {
      const below = this.mover.groundNormal(this.physPosition(), this.up, this.footOffset + AIR_REACH_M, this.groundN)
      this.airState = this.fallSpeed < 0 || !below ? 'air' : 'stairs'
    }
    return this.airState === 'air'
  }
  /** Since he left the ground: 'air' (no steering), 'stairs' (steering), 'none' (on the ground; reset by a placement). */
  protected airState: 'none' | 'air' | 'stairs' = 'none'
  /** True while he is in the air for steering (`airborne`). */
  get inAir(): boolean {
    return this.airState === 'air'
  }

  /**
   * Removes the uphill part of `applied` against any obstacle steeper than the climb limit.
   * A step's edge also reports a steep normal (≈ 60° on a box edge), so a climb against steep
   * contacts is allowed up to `maxStepUp` of rise (a step); beyond that it is a slope and is blocked.
   * The allowance resets on the first move with no steep contact, and on any move whose ground straight below the
   * capsule is walkable and at his feet (≤ `TREAD_REACH` below: a tread, he is on stairs, not a slope). Without that second reset, sliding up a flight along
   * its balustrade (every move touching the rail or a step edge) stalled him after ≈ 0.35 m of rise (owner 2026-12-07:
   * "stuck at times, especially sprinting"; `station/stairSlide.test.ts`). On a slope the ray hits the slope itself.
   */
  private limitSlope(applied: Vector3, normals: readonly Vector3[]): void {
    const cosMax = Math.cos(((this.profile.slopeClimbDeg ?? 45) * Math.PI) / 180)
    const cosWall = Math.cos((85 * Math.PI) / 180)
    const steep = normals.filter((n) => {
      const c = n.dot(this.up)
      return c < cosMax && c > cosWall
    })
    if (steep.length === 0) {
      this.steepRise = 0
      return
    }
    // the tread must be at his feet: reaching a step's depth below would also find the floor at the foot of a slope
    const ground = this.mover.groundNormal(this.physPosition(), this.up, this.footOffset + TREAD_REACH, this.groundN)
    if (ground && ground.dot(this.up) >= cosMax) this.steepRise = 0
    const rise0 = Math.max(0, applied.dot(this.up))
    if (this.steepRise + rise0 <= (this.profile.maxStepUp ?? 0)) {
      this.steepRise += rise0
      return
    }
    for (const n of steep) {
      // Uphill = against the normal's tangential part.
      this.uphill.copy(n).addScaledVector(this.up, -n.dot(this.up)).normalize().negate()
      const a = applied.dot(this.uphill)
      if (a > 0) applied.addScaledVector(this.uphill, -a)
      const v = this.velocity.dot(this.uphill)
      if (v > 0) this.velocity.addScaledVector(this.uphill, -v)
    }
    const rise = applied.dot(this.up)
    if (rise > 0) applied.addScaledVector(this.up, -rise)
  }

  protected reprojectHeading(): void {
    this.heading.addScaledVector(this.up, -this.heading.dot(this.up))
    if (this.heading.lengthSq() < 1e-10) {
      // Heading parallel to up (degenerate): pick any tangent.
      this.heading.set(1, 0, 0).addScaledVector(this.up, -this.up.x)
      if (this.heading.lengthSq() < 1e-10) this.heading.set(0, 0, 1).addScaledVector(this.up, -this.up.z)
    }
    this.heading.normalize()
  }

  /** Orientation: local +Y → up, local −Z → heading (three's forward). */
  protected syncOrientation(): void {
    const back = this.tmp.copy(this.heading).negate()
    this.basisX.crossVectors(this.up, back).normalize()
    this.basis.makeBasis(this.basisX, this.up, back)
    this.orientation.setFromRotationMatrix(this.basis)
  }

  dispose(): void {
    this.mover.dispose()
  }
}
