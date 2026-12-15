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
 *   1. SOI bands → lock / release the frame (nested, H4.6b: the innermost SOI she is inside);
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
import { ORBIT_FLOOR, circularSpeed, orbitStep, speedCap, speedCapFor, steerVelocity, steerVelocityAxisFirst, type SpeedCapParams } from './shipPhysics'

/** A sphere she cannot enter (the star, owner 2026-12-14: "Yes, keep her out"), in her flight frame; it holds still there. */
export interface Keep {
  position: Vector3
  radius: number
}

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
  /**
   * The cap for thrust toward the frame body's centre, when it differs (the Tern's V, owner 2026-12-14: "like falcon",
   * then "Downward only"): her inward part obeys it, the rest `cap`. Unset: `cap` for all of it.
   */
  downCap?: SpeedCapParams
  /** The cap for thrust away from the frame body's centre, when it differs (the Tern's Shift, owner 2026-12-14: "Yes, mirror V"). */
  upCap?: SpeedCapParams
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

export type ShipMode = 'thrust' | 'damp' | 'orbit-assist' | 'ballistic' | 'landed'

const NO_INPUT: ShipInput = { thrust: new Vector3() }
const _target = new Vector3()
const _d = new Vector3()

/** The ground's reach: within it her height over the ground, she steers relative to it (H4.3 yank fix), m. */
export const GROUND_REACH_M = 2_000

/** Speed at touchdown under the approach limit, m/s (the calibration row "cap at touchdown 2 m/s"). */
export const TOUCHDOWN_MS = 2
/** The braking the approach limit counts on: this fraction of the ship's least acceleration (`minAccel`) [proposal]. */
export const APPROACH_BRAKE_K = 0.8
/** With a hull, the surface keep lets her box's lowest point this far into the ground before it holds her, m. */
export const KEEP_INTO_M = 2

/**
 * H4.4: the most she may close on the ground at `height` (her keel's) and still stop by contact: `TOUCHDOWN_MS` +
 * √(2·a·h), a = `APPROACH_BRAKE_K` × her least acceleration. Her braking is never below `minAccel` (`controlAccel`),
 * so she can always hold it. The altitude cap (0.4/s) shrinks faster than her speed-proportional braking (1/3.3 s)
 * can follow, so without it she hits at hundreds of m/s.
 */
export function approachLimit(height: number, minAccel: number): number {
  return TOUCHDOWN_MS + Math.sqrt(2 * APPROACH_BRAKE_K * minAccel * Math.max(0, height))
}

/** What the coast moves: her place and velocity relative to the locked body, and the assist's radius. */
export interface CoastState {
  rel: Vector3
  vel: Vector3
  orbitRadius: number
  settled: boolean
}

/**
 * One step of her velocity with no input, locked to a body and steering by no carrier: gravity and the orbit assist
 * (it follows her radius until the radial motion dies out, then holds it). Her place is not moved here (`Ship.update`
 * moves it after, and the orbit line's prediction the same way, readouts R5).
 */
export function coastStep(s: CoastState, f: Pick<Attractor, 'mu' | 'surfaceRadius' | 'soiRadius'>, accel: number, dt: number): void {
  const r = s.rel.length()
  const vc = circularSpeed(f.mu, r)
  const vr = s.vel.dot(_d.copy(s.rel).divideScalar(r))
  // Follow the radius until the radial motion has died out, then hold it.
  if (!s.settled) {
    s.orbitRadius = r
    if (Math.abs(vr) < 0.02 * vc) s.settled = true
  }
  orbitStep(s.rel, s.vel, f.mu, dt, {
    tau: 1,
    radialTau: 4,
    targetRadius: s.orbitRadius,
    minRadius: f.surfaceRadius * 1.15,
    maxRadius: (f.soiRadius ?? Infinity) * 0.85,
    accel,
  })
}

/**
 * Her speed toward the ground while she still slides `side` m/s across it: slow enough that the time to the ground,
 * h / v, covers losing the slide on the braking left beside the approach's, √(1 − K²) × `minAccel` (the station-to-ground
 * handover leaves her the station's orbital speed across the ground: about 700 m/s on the PS default).
 */
export function slideLimit(height: number, side: number, minAccel: number): number {
  const aSide = Math.sqrt(1 - APPROACH_BRAKE_K * APPROACH_BRAKE_K) * minAccel
  return TOUCHDOWN_MS + (Math.max(0, height) * aSide) / Math.max(side, 1e-6)
}
const _from = new Vector3()
const _gv = new Vector3()
const _ka = new Vector3()
const _kb = new Vector3()
const _kc = new Vector3()
const _kd = new Vector3()
const _spin = new Quaternion()
const _Y = new Vector3(0, 1, 0)

export class Ship {
  readonly spec: ShipSpec
  readonly object = new Group()
  /** Position in the current frame (world position when `frame` is null). */
  readonly rel = new Vector3()
  /** Velocity in the current frame. */
  readonly vel = new Vector3()
  readonly worldPosition = new Vector3()
  /**
   * Spheres she cannot enter (`Keep`): a step that would take her in ends on the sphere where it met it; her velocity
   * into it is taken off and the rest kept, so she slides along it. No pull.
   */
  keeps?: () => readonly Keep[]
  /** Times a keep held her out. */
  keepHits = 0
  frame: Attractor | null = null
  /** Orbit assist on (default). Off = a locked ship with no input falls ballistically (test control). */
  assist = true
  /** The approach limit over a ground on (default, H4.4). Off = the known positive: the altitude cap alone. */
  approach = true
  /** Over a ground, braking toward it served first and the slide limit on (default). Off = the known positive. */
  slide = true
  /**
   * H4.6b: SOI bands nest (default): her frame is the innermost body whose SOI she is inside, so leaving a moon hands her
   * back to its planet. Off = the known positive: flat bands, a moon's exit releases her into the star's frame.
   */
  nest = true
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
  /**
   * The velocity (this frame's sense) steering is relative to, or null (PLAN S4 H4.2, the Tern near her station): set,
   * the thrust target is `reference` + input × cap with no radial / tangential split, and with no input the dampers
   * bring her to it (station-keeping) in place of the orbit assist. The cap still reads the nearest body's altitude.
   */
  reference: Vector3 | null = null
  /**
   * The ground under her, or null (PLAN S4 H4.3, the Tern's descent): set, the surface keep holds her `clear` above
   * `radiusUnder(rel)` (the terrain's radius under her, this frame's sense) in place of the frame body's tallest point
   * plus her length, so she can come down to the ground she is over.
   */
  ground: {
    radiusUnder: (rel: Vector3) => number
    clear: number
    /** The ground's velocity at `rel` (the planet's spin), in the frame body's frame: what holds her near it. */
    velocity?: (rel: Vector3, out: Vector3) => Vector3
    /** The ground's spin about the frame's +Y, rad/s (a landed ship turns with it). */
    spinRate?: () => number
    /** How far her lowest point reaches below her origin along the up at `rel`, m (H4.4: the cap reads her keel). */
    keel?: (rel: Vector3, q: Quaternion) => number
    /** Her hull's deepest point inside the ground at `rel` / `q`, m (negative: clear of it); every hull vertex. */
    depth?: (rel: Vector3, q: Quaternion) => number
    /**
     * H4.4: sweeps her hull from `from` to `to` (frame-body metres, this step's move) at orientation `q`; her place at
     * first contact (frame-body metres, the sweep's own path: it runs in the turning ground's frame), or null.
     * Contact lands her.
     */
    contact?: (from: Vector3, to: Vector3, q: Quaternion, dt: number) => Vector3 | null
  } | null = null
  /** H4.4: sitting on the ground (any hull contact); she turns with it until thrust with an upward part lifts her. */
  landed = false
  /** Her speed relative to the ground at the last touchdown, m/s. */
  touchdownSpeed = NaN
  /** Touchdowns since made. */
  touchdowns = 0
  /** Called on every frame lock (body) or release (null). */
  onFrameChange?: (frame: Attractor | null, from: Attractor | null) => void
  private _tracker = new ProximityTracker(SHIP_BANDS)
  private bodies: ProximityBody[] = []
  private bodySource: readonly Attractor[] = []
  /** The assist has found the radius it holds (`coastStep`). */
  settled = false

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
    this.landed = false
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
    // H4.4: over a ground, the cap reads her keel's height above the ground under her (not the body's sea level)
    const g = this.ground
    if (g && f) this.altitude = Math.max(0, this.rel.length() - g.radiusUnder(this.rel) - (g.keel?.(this.rel, this.object.quaternion) ?? 0))
    let cap = speedCap(this.altitude, this.spec.cap)
    let capT = f ? Math.max(cap, ORBIT_FLOOR * circularSpeed(f.mu, this.rel.length())) : cap
    let capDown = this.spec.downCap && f ? speedCap(this.altitude, this.spec.downCap) : cap
    let capUp = this.spec.upCap && f ? speedCap(this.altitude, this.spec.upCap) : cap
    if (input.boost) {
      cap *= this.spec.boostCap
      capT *= this.spec.boostCap
      capDown *= this.spec.boostCap
      capUp *= this.spec.boostCap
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

    // Landed (H4.4): she sits where she touched, turning with the ground, until thrust with an upward part lifts her.
    if (this.landed && g && f) {
      const up = _d.copy(this.rel).normalize()
      if (input.thrust.dot(up) > 0.05) this.landed = false
      else {
        this.mode = 'landed'
        const w = g.spinRate?.() ?? 0
        this.object.quaternion.premultiply(_spin.setFromAxisAngle(_Y, w * dt))
        this.targetOrientation.copy(this.object.quaternion)
        // rigidly with the ground: the turn about +Y (stepping along ω × r and rescaling drifted her to the equator,
        // review of H4.4)
        this.rel.applyAxisAngle(_Y, w * dt)
        if (g.velocity) g.velocity(this.rel, this.vel)
        else this.vel.set(0, 0, 0)
        this.syncWorld()
        return
      }
    }

    // The hull turns toward the pilot's view at a bounded rate.
    this.object.quaternion.rotateTowards(this.targetOrientation, this.spec.turnRate * dt)

    const thrusting = input.thrust.lengthSq() > 1e-12
    const ref = this.reference
    if (thrusting) {
      this.mode = 'thrust'
      this.orbitRadius = NaN
      this.settled = false
      // Radial part obeys the altitude cap; the tangential part may run up to orbital speed.
      // Its inward part obeys `downCap` when one is set (the Tern's V: only her way down is fast).
      // Its outward part obeys `upCap` when one is set (the Tern's Shift, mirroring V).
      if (f && (!ref || capDown !== cap || capUp !== cap)) {
        const rHat = _d.copy(this.rel).normalize()
        const ir = input.thrust.dot(rHat)
        _target.copy(input.thrust).addScaledVector(rHat, -ir).multiplyScalar(ref ? cap : capT).addScaledVector(rHat, ir * (ir < 0 ? capDown : capUp))
      } else _target.copy(input.thrust).multiplyScalar(cap)
      // H4.4: over a ground, her speed toward it is held to what she can stop from (2 m/s at contact)
      // (and to what lets her lose her slide across it first), her braking toward it served first
      const over = g && f && this.approach
      // the slide rule only within the ground's reach (review of H4.4: higher up the slide is not hers to lose, and the
      // rule slowed her whole descent from the station)
      const slide = over && this.slide && this.altitude <= GROUND_REACH_M
      if (over) {
        const rHat = _d.copy(this.rel).normalize()
        const inward = -_target.dot(rHat)
        // her slide across the ground (its own velocity, whatever reference she steers by)
        if (g.velocity) g.velocity(this.rel, _gv)
        else _gv.set(0, 0, 0)
        _gv.subVectors(this.vel, _gv)
        const side = _gv.addScaledVector(rHat, -_gv.dot(rHat)).length()
        const vMax = Math.min(approachLimit(this.altitude, this.spec.minAccel), slide ? slideLimit(this.altitude, side, this.spec.minAccel) : Infinity)
        if (inward > vMax) _target.addScaledVector(rHat, inward - vMax)
      }
      const aim = _target.length()
      if (ref) _target.add(ref)
      const a = this.controlAccel(aim, ref)
      if (slide) steerVelocityAxisFirst(this.vel, _target, a, dt, _d.copy(this.rel).normalize())
      else steerVelocity(this.vel, _target, a, dt)
    } else if (!f || ref) {
      this.mode = 'damp'
      if (ref) {
        this.orbitRadius = NaN // station-keeping: an orbit the assist held before is not hers any more
        this.settled = false
      }
      if (ref) _target.copy(ref)
      else _target.set(0, 0, 0)
      steerVelocity(this.vel, _target, this.controlAccel(0, ref), dt)
    } else if (!this.assist) {
      this.mode = 'ballistic'
      orbitStep(this.rel, this.vel, f.mu, dt, null)
    } else {
      this.mode = 'orbit-assist'
      coastStep(this, f, this.accel, dt)
    }

    _from.copy(this.rel)
    this.rel.addScaledVector(this.vel, dt)
    const at = g?.contact && f ? g.contact(_from, this.rel, this.object.quaternion, dt) : null
    if (at && g) {
      this.rel.copy(at)
      if (g.velocity) g.velocity(this.rel, _gv)
      else _gv.set(0, 0, 0)
      this.touchdownSpeed = this.vel.distanceTo(_gv)
      this.touchdowns++
      this.vel.copy(_gv)
      this.landed = true
      this.mode = 'landed'
      this.orbitRadius = NaN
      this.settled = false
    }
    this.keepAboveSurface()
    this.keepOut(_from)
    this.syncWorld()
  }

  /** Holds her outside every `keeps` sphere over the step from `from` (frame-relative) to `rel` (swept: no tunnelling). */
  private keepOut(from: Vector3): void {
    const keeps = this.keeps?.()
    if (!keeps?.length) return
    const fp = this.frame?.position
    for (const k of keeps) {
      // the step in the flight frame, against the sphere's centre
      const a = _ka.copy(from).sub(k.position)
      const b = _kb.copy(this.rel).sub(k.position)
      if (fp) (a.add(fp), b.add(fp))
      const r = k.radius
      // on the sphere counts as outside (a hit leaves her on it give or take rounding: never caught there again)
      const rIn = r * (1 - 1e-9)
      const aIn = a.lengthSq() < rIn * rIn
      if (!aIn && b.lengthSq() >= r * r) {
        // ends outside: did the step pass through? (closest point of the segment)
        const d = _kd.subVectors(b, a)
        const u = d.lengthSq() > 0 ? Math.min(1, Math.max(0, -a.dot(d) / d.lengthSq())) : 0
        if (_kc.copy(a).addScaledVector(d, u).lengthSq() >= rIn * rIn) continue
      }
      let hit: Vector3
      if (aIn) {
        // inside already (placed there): out along where the step ends
        if (b.lengthSq() >= r * r) continue
        hit = _kc.copy(b.lengthSq() > 0 ? b : _kc.set(0, 1, 0))
      } else {
        // where the step met the sphere: the first root of |a + t·d| = r
        const d = _kd.subVectors(b, a)
        const A = d.lengthSq()
        const B = 2 * a.dot(d)
        const C = a.lengthSq() - r * r
        const t = A > 0 ? (-B - Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A) : 0
        hit = _kc.copy(a).addScaledVector(d, Math.max(0, Math.min(1, t)))
      }
      hit.setLength(r * (1 + 1e-9))
      const n = _kd.copy(hit).normalize()
      this.rel.copy(hit).add(k.position)
      if (fp) this.rel.sub(fp)
      // her velocity into the sphere off (against the flight frame, where it holds still), the rest kept
      const fv = this.frame?.velocity
      const into = this.vel.dot(n) + (fv ? fv.dot(n) : 0)
      if (into < 0) this.vel.addScaledVector(n, -into)
      this.keepHits++
    }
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
  private controlAccel(targetSpeed: number, ref: Vector3 | null = null): number {
    const speed = ref ? _d.copy(this.vel).sub(ref).length() : this.speed // relative to the reference, when one is set
    return Math.min(this.accel, Math.max(this.spec.minAccel, Math.max(targetSpeed, speed) / this.spec.rampS))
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
    if (this.nest) {
      // H4.6b: her frame is the innermost SOI she is inside (a moon's lies within its planet's), so leaving a moon hands
      // her back to its planet and entering one takes her from it; re-read only when an SOI band changed
      if (!events.some((e) => e.band === 'soi')) return
      let next: Attractor | null = null
      for (const a of src) {
        if (a.soiRadius === undefined || !this._tracker.has(a.id, 'soi')) continue
        if (!next || a.soiRadius < next.soiRadius!) next = a
      }
      if (next !== this.frame) this.setFrame(next, dt)
      return
    }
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
    const g = this.ground
    // with a keel (H4.4) the keep is a last resort below contact: her box's lowest point `KEEP_INTO_M` into the ground
    const clear = g?.keel ? g.keel(this.rel, this.object.quaternion) - KEEP_INTO_M : g?.clear
    const min = g ? g.radiusUnder(this.rel) + clear! : f.surfaceRadius + this.spec.length
    if (r >= min || !(r > 0)) return
    this.rel.multiplyScalar(min / r)
    const n = _d.copy(this.rel).normalize()
    const vn = this.vel.dot(n)
    if (vn < 0) this.vel.addScaledVector(n, -vn)
    this.surfaceContacts++
  }
}
