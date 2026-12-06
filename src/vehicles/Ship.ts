/**
 * The ship: a vessel with mass and thrust that the player possesses in space (PLAN §5 S3a).
 *
 * State lives in a **reference frame**: `null` = the system frame (the star is fixed at the origin),
 * or a planet once the ship is inside its sphere of influence. In a planet frame, `rel` and `vel`
 * are relative to the planet, so the planet's orbit carries the ship (SOI frame lock). The ship
 * reads SOI entry/exit from its own `ProximityTracker` (distance metric, scaled by `soiRadius`,
 * 5 % hysteresis).
 *
 * Frame switches keep the velocity vector as the pilot sees it: entering a planet's SOI does not add
 * the planet's ~7 km/s orbital velocity to the ship's relative velocity, and leaving does not add
 * it back. That is the "soft" lock: the planet's motion is gifted on entry and dropped on exit.
 *
 * Each `update(dt, input)`:
 *   1. SOI bands → lock / release the frame;
 *   2. altitude above the nearest body's surface → speed cap (∝ altitude, see `shipPhysics`);
 *   3. thrust input → steer velocity toward input × cap (accel ≤ thrust / mass);
 *      no input, no frame → dampers (steer toward zero);
 *      no input, frame locked → gravity + orbit assist (or gravity only with `assist = false`);
 *   4. integrate position; keep the hull above the surface.
 */
import { BoxGeometry, ConeGeometry, Group, Mesh, MeshToonMaterial, Quaternion, Vector3 } from 'three'
import { ProximityTracker, type BandSpec, type ProximityBody } from '@/layers/proximity'
import type { Attractor } from '@/layers/system/SystemLayer'
import { SYSTEM_UNITS_PER_METRE } from '@/universe/scale'
import { ORBIT_FLOOR, circularSpeed, orbitStep, speedCap, speedCapFor, steerVelocity, type SpeedCapParams } from './shipPhysics'

/** Ship-side proximity bands. `soi` locks the frame; `low` (altitude ≤ ½ radius) marks low orbit for S4. */
export const SHIP_BANDS: readonly BandSpec[] = [
  { id: 'soi', metric: 'distance', scale: 'soi', enter: 1, exit: 1.05 },
  { id: 'low', metric: 'altitude', scale: 'radius', enter: 0.5, exit: 0.6 },
]

export interface ShipSpec {
  /** Arbitrary mass units; only thrust / mass matters for motion. */
  mass: number
  /** Force in mass·units/s². */
  thrust: number
  /** Seconds to reach the cap from rest when thrust is not the limit (scales accel with the cap). */
  rampS: number
  /** Shift multiplies the cap by this. */
  boostCap: number
  /** Hull length, layer units. */
  length: number
  cap: SpeedCapParams
  /** Acceleration floor, units/s²: the cap-proportional ramp never drops below it (lift-off). */
  minAccel: number
  /** Hull turn rate limit, rad/s. */
  turnRate: number
  /** World-velocity change allowed per second while a frame switch hands over the body's motion, units/s². */
  frameBlendAccel: number
}

/** The ship in METRES (S3c scale source); `shipSpecFor` converts to a layer. */
export const SHIP_M = {
  mass: 2e4,
  /** 25 km/s² (≈ 2,550 g): game scale, so the system crossing fits in 10–30 s. */
  accel: 25_000,
  /** Hull length, m. */
  length: 20,
  /** Lift-off thrust-to-weight ≈ 3 at 9.81 m/s² (calibration target 2–4 g). */
  minAccel: 3 * 9.81,
  /** Hull turn rate, °/s (calibration target 60–120). */
  turnRateDeg: 90,
} as const

export function shipSpecFor(unitsPerMetre: number): ShipSpec {
  return {
    mass: SHIP_M.mass,
    thrust: SHIP_M.mass * SHIP_M.accel * unitsPerMetre,
    // ≈ 3 s from rest to 90 % of the cap (calibration ship.cruiseT); the cap-proportional ramp,
    // not thrust, sets the pace except where minAccel takes over (lift-off).
    rampS: 3.3,
    boostCap: 3,
    length: SHIP_M.length * unitsPerMetre,
    cap: speedCapFor(unitsPerMetre),
    minAccel: SHIP_M.minAccel * unitsPerMetre,
    turnRate: (SHIP_M.turnRateDeg * Math.PI) / 180,
    // 40 % of full thrust: the gifted orbital velocity blends in without a visible kick.
    frameBlendAccel: 0.4 * SHIP_M.accel * unitsPerMetre,
  }
}

/** System layer (1 unit = 250 m): accel 100 units/s², hull 0.08 units, cap 0.2–250 units/s. */
export const DEFAULT_SHIP: ShipSpec = shipSpecFor(SYSTEM_UNITS_PER_METRE)

export interface ShipInput {
  /** World-space direction, length 0..1. */
  thrust: Vector3
  boost?: boolean
}

export type ShipMode = 'thrust' | 'damp' | 'orbit-assist' | 'ballistic'

const NO_INPUT: ShipInput = { thrust: new Vector3() }
const _target = new Vector3()
const _d = new Vector3()

export class Ship {
  readonly spec: ShipSpec
  readonly object = new Group()
  /** Position in the current frame (world position when `frame` is null). */
  readonly rel = new Vector3()
  /** Velocity in the current frame. */
  readonly vel = new Vector3()
  readonly worldPosition = new Vector3()
  frame: Attractor | null = null
  /** Orbit assist on (default). Off = a locked ship with no input falls ballistically (test control). */
  assist = true
  mode: ShipMode = 'damp'
  /** Altitude above the nearest body's sea-level radius. */
  altitude = Infinity
  nearest: Attractor | null = null
  /** Current speed cap, units/s (boost included): the altitude cap, which radial motion obeys. */
  cap = 0
  /** Cap for motion along the orbit (tangential), units/s: ≥ ORBIT_FLOOR × circular speed in an SOI. */
  capTangential = 0
  /** Velocity still to hand over after a frame switch (the body's motion), units/s. */
  readonly frameBlend = new Vector3()
  /** Orientation the hull turns toward (the pilot's view), at most `spec.turnRate`. */
  readonly targetOrientation = new Quaternion()
  /** Radius the assist is holding, or NaN when the assist is not engaged. */
  orbitRadius = NaN
  /** Steps in which the hull was pushed back out of a body. */
  surfaceContacts = 0
  /** Called on every frame lock (body) or release (null). */
  onFrameChange?: (frame: Attractor | null, from: Attractor | null) => void
  private _tracker = new ProximityTracker(SHIP_BANDS)
  private bodies: ProximityBody[] = []
  private bodySource: readonly Attractor[] = []
  private settled = false

  constructor(
    private attractors: () => readonly Attractor[],
    spec: Partial<ShipSpec> = {},
  ) {
    this.spec = { ...DEFAULT_SHIP, ...spec }
    const L = this.spec.length
    const mat = new MeshToonMaterial({ color: 0xd8dde6, emissive: 0x30343c })
    const hull = new Mesh(new ConeGeometry(L * 0.16, L, 8).rotateX(-Math.PI / 2), mat) // tip toward −Z
    hull.name = 'ship-hull'
    const wings = new Mesh(new BoxGeometry(L * 0.9, L * 0.03, L * 0.3), new MeshToonMaterial({ color: 0x8fa3bf }))
    wings.position.set(0, 0, L * 0.25)
    wings.name = 'ship-wings'
    this.object.add(hull, wings)
    this.object.name = 'ship'
  }

  /** The ship's own proximity signal (SOI and low-orbit bands per body). */
  get tracker(): ProximityTracker {
    return this._tracker
  }

  get speed(): number {
    return this.vel.length()
  }

  get accel(): number {
    return this.spec.thrust / this.spec.mass
  }

  /** Places the ship (world position + velocity in that frame's sense) and resolves its frame now. */
  place(worldPos: Vector3, vel: Vector3 = new Vector3()): void {
    const from = this.frame
    this.frame = null
    this.rel.copy(worldPos)
    this.vel.copy(vel)
    // Re-evaluate bands from scratch at the new place: a fresh tracker has no old membership.
    this._tracker = new ProximityTracker(SHIP_BANDS)
    this.syncWorld()
    this.applyBands(0)
    if (from && !this.frame) this.onFrameChange?.(null, from)
    // `vel` is already in the resolved frame's sense: no motion hand-over for a placement.
    this.vel.copy(vel)
    this.frameBlend.set(0, 0, 0)
    this.orbitRadius = NaN
    this.settled = false
    this.syncWorld()
  }

  update(dt: number, input: ShipInput = NO_INPUT): void {
    if (!(dt > 0)) return
    this.syncWorld()
    this.applyBands(dt)

    // Speed cap from altitude above the nearest body.
    this.nearest = null
    this.altitude = Infinity
    for (const a of this.attractors()) {
      const alt = this.worldPosition.distanceTo(a.position) - a.radius
      if (alt < this.altitude) {
        this.altitude = alt
        this.nearest = a
      }
    }
    const f = this.frame
    let cap = speedCap(this.altitude, this.spec.cap)
    let capT = f ? Math.max(cap, ORBIT_FLOOR * circularSpeed(f.mu, this.rel.length())) : cap
    if (input.boost) {
      cap *= this.spec.boostCap
      capT *= this.spec.boostCap
    }
    this.cap = cap
    this.capTangential = capT

    // Hand over the body's motion gradually after a frame switch (no one-step kick).
    if (this.frameBlend.lengthSq() > 0) {
      const max = this.spec.frameBlendAccel * dt
      const len = this.frameBlend.length()
      const k = Math.min(1, max / len)
      this.vel.addScaledVector(this.frameBlend, k)
      this.frameBlend.multiplyScalar(1 - k)
    }

    // The hull turns toward the pilot's view at a bounded rate.
    this.object.quaternion.rotateTowards(this.targetOrientation, this.spec.turnRate * dt)

    const thrusting = input.thrust.lengthSq() > 1e-12
    if (thrusting) {
      this.mode = 'thrust'
      this.orbitRadius = NaN
      this.settled = false
      // Radial part obeys the altitude cap; the tangential part may run up to orbital speed.
      if (f) {
        const rHat = _d.copy(this.rel).normalize()
        const ir = input.thrust.dot(rHat)
        _target.copy(input.thrust).addScaledVector(rHat, -ir).multiplyScalar(capT).addScaledVector(rHat, ir * cap)
      } else _target.copy(input.thrust).multiplyScalar(cap)
      steerVelocity(this.vel, _target, this.controlAccel(_target.length()), dt)
    } else if (!f) {
      this.mode = 'damp'
      steerVelocity(this.vel, _target.set(0, 0, 0), this.controlAccel(0), dt)
    } else if (!this.assist) {
      this.mode = 'ballistic'
      orbitStep(this.rel, this.vel, f.mu, dt, null)
    } else {
      this.mode = 'orbit-assist'
      const r = this.rel.length()
      const vc = circularSpeed(f.mu, r)
      const vr = this.vel.dot(_d.copy(this.rel).divideScalar(r))
      // Follow the radius until the radial motion has died out, then hold it.
      if (!this.settled) {
        this.orbitRadius = r
        if (Math.abs(vr) < 0.02 * vc) this.settled = true
      }
      orbitStep(this.rel, this.vel, f.mu, dt, {
        tau: 1,
        radialTau: 4,
        targetRadius: this.orbitRadius,
        minRadius: f.surfaceRadius * 1.15,
        maxRadius: (f.soiRadius ?? Infinity) * 0.85,
        accel: this.accel,
      })
    }

    this.rel.addScaledVector(this.vel, dt)
    this.keepAboveSurface()
    this.syncWorld()
  }

  /** Where the hull should point (host passes the camera's orientation while possessed); turns at ≤ `spec.turnRate`. */
  setOrientation(q: { x: number; y: number; z: number; w: number }): void {
    this.targetOrientation.set(q.x, q.y, q.z, q.w)
  }

  /** Points the hull now, no turn limit (placement, tests). */
  snapOrientation(q: { x: number; y: number; z: number; w: number }): void {
    this.targetOrientation.set(q.x, q.y, q.z, q.w)
    this.object.quaternion.copy(this.targetOrientation)
  }

  dispose(): void {
    this.object.removeFromParent()
    this.object.traverse((o) => {
      const m = o as Partial<Mesh>
      m.geometry?.dispose()
      ;(m.material as MeshToonMaterial | undefined)?.dispose()
    })
  }

  /**
   * Scales with the speed being steered to (or from, when braking above it), so the ramp takes
   * ≈ `rampS` at any cap; brakes harder when already above the cap, so a falling cap cannot be
   * overrun. Never below `minAccel` (lift-off, where the cap is a few m/s), never above thrust / mass.
   */
  private controlAccel(targetSpeed: number): number {
    return Math.min(this.accel, Math.max(this.spec.minAccel, Math.max(targetSpeed, this.speed) / this.spec.rampS))
  }

  private syncWorld(): void {
    this.worldPosition.copy(this.rel)
    if (this.frame) this.worldPosition.add(this.frame.position)
    this.object.position.copy(this.worldPosition)
  }

  private applyBands(dt: number): void {
    const src = this.attractors()
    if (src !== this.bodySource) {
      this.bodySource = src
      this.bodies = src.map((a) => ({ id: a.id, position: a.position, radius: a.radius, soiRadius: a.soiRadius }))
    }
    const events = this._tracker.update({ position: this.worldPosition, fovDeg: 60 }, this.bodies, dt)
    for (const e of events) {
      if (e.band !== 'soi') continue
      const body = src.find((a) => a.id === e.bodyId)
      if (!body) continue
      if (e.inside && this.frame !== body) this.setFrame(body, dt)
      else if (!e.inside && this.frame === body) this.setFrame(null, dt)
    }
  }

  /** `dt` = this step: the bodies have already moved by it (the layer ticks before the ship). */
  private setFrame(next: Attractor | null, dt = 0): void {
    const from = this.frame
    // World position AND world velocity are continuous at the switch; the relative velocity the
    // pilot had ("soft lock": the body's motion is gifted on entry and dropped on exit) is reached
    // over the next steps at ≤ spec.frameBlendAccel through `frameBlend` (calibration tr.soiKick).
    this.syncWorld()
    this.rel.copy(this.worldPosition)
    if (next) this.rel.sub(next.position)
    if (next) {
      this.vel.sub(next.velocity) // relative to the body, same world velocity
      this.frameBlend.add(next.velocity)
      // Re-base on the body's position BEFORE this step's move: the integration below must not
      // lose the body's motion in this step (else the world velocity dips by v_body for a step).
      this.rel.addScaledVector(next.velocity, dt)
    }
    if (from) {
      this.vel.add(from.velocity) // back to world, same world velocity
      this.frameBlend.sub(from.velocity)
      // The world position already holds the body's move this step; `vel` now carries it too.
      this.rel.addScaledVector(from.velocity, -dt)
    }
    this.frame = next
    this.orbitRadius = NaN
    this.settled = false
    this.onFrameChange?.(next, from)
  }

  private keepAboveSurface(): void {
    const f = this.frame
    if (!f) return
    const r = this.rel.length()
    const min = f.surfaceRadius + this.spec.length
    if (r >= min || !(r > 0)) return
    this.rel.multiplyScalar(min / r)
    const n = _d.copy(this.rel).normalize()
    const vn = this.vel.dot(n)
    if (vn < 0) this.vel.addScaledVector(n, -vn)
    this.surfaceContacts++
  }
}
