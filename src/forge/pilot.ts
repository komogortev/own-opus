/**
 * The helm (Forge L77, 2026-12-07; ported from the parked draft `claude/forge-l77-wip` 27cd957): the yacht flies
 * under the game's own ship (`src/vehicles/Ship.ts`, spec `ternShipSpec`), not a bench flight model. While he holds
 * the helm this holds the camera slot (`CameraRig`; the switch eases over `FEEL.boardEaseS`, calibration
 * `tr.boardJump`): W/S/A/D thrust in the hull frame, Shift up, C down (`ShipInput.thrust`, 'thrust' mode); keys
 * released → the ship's dampers ('damp' mode); the mouse sets a turn target the hull turns toward at the ship's own
 * turn rate. The speed cap is the game's (`shipPhysics`: 0.4 × altitude per second, 2 m/s floor) over a flat ground.
 *
 * Speed classes (owner 2026-12-07, `vehicles/tern.ts`): sails folded (or moving) → manoeuvring speeds only
 * (≤ `TERN_SLOW_MS`); sails raised → the high speeds (the game's cap; the top speed waits for the speed reconciliation).
 *
 * Autopilot (owner 2026-12-07; F at the helm toggles it, any thrust key turns it off): engaged above manoeuvring speed
 * it keeps the course taken (the velocity it had: direction and speed, under the cap); engaged at manoeuvring speeds
 * it slows to a stop and hovers there. He may leave the helm at any point, hovering or flying: with the autopilot on
 * it keeps doing its job (`idle`); off, the yacht keeps its velocity and coasts out over `FEEL.leaveCoastS`
 * (calibration `tr.leaveV`: no dead stop).
 *
 * `craft` is the group the yacht flies as (the mounted asset and his walk): it takes the ship's place each step.
 * The hull never sinks below the yard floor (y = 0): the flat ground has no frame, so the ship's own surface keep does
 * not run.
 */
import { Euler, Matrix4, Quaternion, Vector3, type Object3D } from 'three'
import { GROUND_REACH_M, Ship, approachLimit, slideLimit, type ShipInput } from '@/vehicles/Ship'
import { TERN_SLOW_MS, flatGround, ternCap, ternShipSpec, type SpeedClass } from '@/vehicles/tern'
import { shipFill } from '@/vehicles/speedShare'
import { speedCap } from '@/vehicles/shipPhysics'
import type { CameraMount, RigInput, Slottable } from '@/player/CameraRig'
import { FEEL } from '@/universe/feel'
import type { PilotFrame } from '@/vehicles/carrierFrame'

/** Chase distance behind and height above the yacht, × its length [proposal]. */
export const PILOT_BACK = 0.9
export const PILOT_UP = 0.22

/** 'hold': keep the course taken; 'stop': slow to a stop and hover. */
export type Autopilot = 'off' | 'hold' | 'stop'

/**
 * Where the yacht flies. The yard (default): a floor at y 0 it never sinks below, the speed cap's ground there, and
 * the camera mounts in the craft's frame (the walk rides it). The station (owner 2026-12-08, "Yes, build it"): no
 * floor, the cap's ground `groundY` below (space has none; [proposal] 1 km under the station), mounts in the craft's
 * parent frame (the station's rig is not carried by the craft).
 */
export interface PilotWhere {
  floorY: number | null
  groundY: number
  mountsInCraft: boolean
  /**
   * PLAN S4 H4.2: the ship flies in this frame (her planet's), the craft stays drawn in its parent (the station): the
   * planet's altitude caps her, its SOI locks her. Within `CARRIER_REACH_M` of the craft frame's origin she steers
   * relative to the carrier (`Ship.reference`, station-keeping). Without it (`groundY`'s flat ground) as before.
   */
  frame?: PilotFrame
}
/** Within this of the carrier's origin (station metres) she steers relative to it [proposal]. */
export type CarrierKind = 'none' | 'station' | 'ground'
export const CARRIER_REACH_M = 2_000
/**
 * Within this height of the ground under her (`Ship.ground` with a velocity) and outside the carrier's reach, the
 * ground is her carrier: keys released, she stops relative to it (owner 2026-12-12, on releasing V near the ground:
 * "Ground holds her"). Above it she coasts on the orbit assist.
 */
export { GROUND_REACH_M } from '@/vehicles/Ship'
/**
 * While V is held her up turns toward the local vertical at this rate, rad/s (owner 2026-12-12: "option b with
 * prolongated v leveling lands tern keel down"): no levelling of its own, a long V lands her keel down [proposal 15°/s].
 */
export const LEVEL_RATE = (15 * Math.PI) / 180
export const YARD: PilotWhere = { floorY: 0, groundY: 0, mountsInCraft: true }
const _t = new Vector3()
const _f = new Vector3()
const _e = new Euler(0, 0, 0, 'YXZ')
const _inv = new Matrix4()
const _q = new Quaternion()
const _p = new Vector3()
const _g = new Vector3()
const _r = new Vector3()
const _v = new Vector3()
const _q2 = new Quaternion()
const _q3 = new Quaternion()
const _q4 = new Quaternion()
const _u = new Vector3()
const _r2 = new Vector3()
const _gv = new Vector3()
const _gr = new Vector3()
const _gw = new Vector3()
const _cq = new Quaternion()

export class BenchPilot implements Slottable {
  readonly slotId = 'ship'
  readonly ship: Ship
  /** +1 up (Shift), −1 down (C), set by the walk from its keys before each step. */
  vertical = 0
  /**
   * V at the Tern's helm (owner 2026-12-12: "add a descend-to-planet key to the helm"): thrust toward the centre of the
   * body she flies in, added to the keys' own. Only with a frame body (`where.frame`); the yard has none.
   */
  descend = false
  /**
   * V like a booster (owner 2026-12-14, flying d6fcc88: "V seemed to do nothing for a long time", then "like falcon"): while
   * V is live her way down obeys the full cap, the altitude cap (0.4 × altitude, 2 m/s floor), whatever her sails, so she
   * comes down fast while high and eases off near the ground; "Downward only" (owner 2026-12-14): her inward part alone
   * (`ShipSpec.downCap`), W/A/S/D keep her sails' cap. Known positives: 'all' (7904b8e) the full cap on every axis, so
   * V+W carries her across at ~1 km/s; 'off' folded sails hold V to `TERN_SLOW_MS`.
   */
  falcon: 'down' | 'all' | 'off' = 'down'
  /** V is live this step (armed, locked to a body): `step` sets her caps for it (`falcon`). */
  private descending = false
  /**
   * False from `holdUntilLetGo` until every movement key is up (thrust, `vertical`, `descend`): keys held as he took
   * the helm do not fly her (owner 2026-12-13, flying H4.6: "I was using shift as run on ship and it does lift instead";
   * the walk's L77 arming, `forge/walk.ts`).
   */
  private armed = true
  /** Keys the helm holds that the net `vertical` can hide (Shift and C together read 0; review of the arming). */
  private stillHeld: () => boolean = () => false
  /** The turn target (the pilot's view): yaw about +Y, pitch about the view's right, rad. */
  yaw = 0
  pitch = 0
  /** The last step's thrust input (world), for tests and the debug handle. */
  readonly lastThrust = new Vector3()
  /** The autopilot's job, or 'off'. */
  autopilot: Autopilot = 'off'
  /** The course 'hold' keeps: the velocity at the moment it was engaged, m/s. */
  readonly course = new Vector3()
  private readonly input: ShipInput = { thrust: new Vector3() }
  private zoomK = 1
  /** The chase camera and its aim point, as offsets from the yacht (eased). */
  private readonly camPos = new Vector3()
  private readonly camTarget = new Vector3()
  private snap = true
  private readonly view = new Quaternion()

  constructor(
    readonly craft: Object3D,
    /** The yacht's length, m: the ship's hull and the chase distance. */
    readonly length: number,
    /** The speed class now (sails raised → 'full'). */
    readonly speedClass: () => SpeedClass = () => 'slow',
    readonly where: PilotWhere = YARD,
  ) {
    const f = where.frame
    const ground = [flatGround(where.groundY)]
    this.ship = new Ship(f ? () => f.attractors() : () => ground, ternShipSpec(length))
    this.placeShip(new Vector3())
  }

  /** The ship at the craft's place and heading, moving at `v` relative to the craft's frame (carried over, H4.2). */
  private placeShip(v: Vector3): void {
    const f = this.where.frame
    const p = this.craft.position.clone()
    const q = this.craft.quaternion.clone()
    if (f) {
      v.add(f.carrierVelocity(p, _r))
      f.toFlight(p, q)
    }
    this.ship.place(p, v)
    // H4.6: in the star's frame her velocity is kept relative to the planet she is locked to (`Ship.place`)
    if (f && this.ship.frame) this.ship.vel.sub(this.ship.frame.velocity)
    this.ship.snapOrientation(q)
    this.lastDt = 0
  }

  /** Her speed relative to the craft's frame (the station's, when she flies in her planet's), m/s. */
  get relSpeed(): number {
    return this.relVelocity(_v).length()
  }

  /**
   * Her velocity relative to the carrier at her place, in the flight frame's axes. The ship's velocity is the last
   * step's mean (over [now − dt, now]), so the carrier's is taken at the same mid-step time.
   */
  relVelocity(out: Vector3): Vector3 {
    out.copy(this.ship.vel)
    return this.where.frame ? out.sub(this.where.frame.carrierVelocity(this.craft.position, _r, this.lastDt / 2, this.ship.frame?.id)) : out
  }

  /** The last step's dt (0 before the first, after a placement), s. */
  private lastDt = 0

  /**
   * Take the yacht where it stands and how it moves now: the ship at the craft's place and heading. In a flight frame
   * (H4.2, the undock) her place and heading are carried over into it, and her velocity is the carrier's there plus
   * the ship's (taken at the berth: 0), so her world pose and world velocity are continuous.
   */
  engage(): void {
    this.level.identity() // a fresh hold of the helm starts unlevelled (review of H4.4: docked mid ease-back)
    this.placeShip(this.ship.vel.clone())
    _e.setFromQuaternion(this.craft.quaternion, 'YXZ')
    this.yaw = _e.y
    this.pitch = _e.x
    this.aim()
    this.vertical = 0
    this.snap = true
  }

  /**
   * Smashes (owner 2026-12-12: "contact without v smashes her"): touchdowns made with V up, counted. A host may act on
   * one (`onSmash`); with none she stays landed where she hit. The helm sets none since 2026-12-13 (owner: "remove the
   * tp for now"; it was "Wreck, back to dock").
   */
  smashes = 0
  onSmash?: () => void
  /** H4.4: her landed state changed (each step, whether or not a view renders: the boards follow it). */
  onLanded?: (landed: boolean) => void
  private wasLanded = false

  /** Puts her at `position` / `quaternion` in the craft's frame, at rest relative to it, unlevelled (a smash's reset). */
  reset(position: Vector3, quaternion: Quaternion): void {
    this.craft.position.copy(position)
    this.craft.quaternion.copy(quaternion)
    this.level.identity()
    this.descend = false
    this.autopilot = 'off'
    this.ship.landed = false
    this.engage()
    this.placeShip(new Vector3())
  }

  /** Let go: no more input; the ship keeps its velocity for `drift` to coast out (no dead stop, `tr.leaveV`). */
  release(): void {
    this.vertical = 0
    this.descend = false
  }

  /** Ignore the movement keys still down until he lets every one go (a fresh hold of the helm). */
  holdUntilLetGo(held: () => boolean = () => false): void {
    this.armed = false
    this.stillHeld = held
  }

  applyInput(input: RigInput, dt: number): void {
    if (!this.armed) this.armed = !input.forward && !input.right && !this.vertical && !this.descend && !this.stillHeld()
    const live = this.armed
    const thrust = this.input.thrust.set(live ? input.right : 0, live ? this.vertical : 0, live ? -input.forward : 0)
    // V pulls toward her planet's centre: locked to one (between planets, H4.6, there is none to descend to)
    const down = live && this.descend && this.where.frame !== undefined && this.ship.frame !== null && this.ship.rel.lengthSq() > 0
    this.descending = down
    if (thrust.lengthSq() > 1e-12 || down) this.autopilot = 'off' // his hands on the keys take it back
    else if (this.autopilot !== 'off') return void this.flyAutopilot(dt)
    if (thrust.lengthSq() > 1) thrust.normalize()
    thrust.applyQuaternion(this.ship.object.quaternion)
    if (down) {
      thrust.addScaledVector(this.ship.rel, -1 / this.ship.rel.length())
      if (thrust.lengthSq() > 1) thrust.normalize()
    }
    this.lastThrust.copy(this.input.thrust)
    this.step(dt, this.input)
  }

  /** F: off → on (hold the course when above manoeuvring speed, else stop); on → off. Returns the new state. */
  toggleAutopilot(): Autopilot {
    if (this.autopilot !== 'off') return (this.autopilot = 'off')
    // within the ground's reach the speed (and the course) is over the ground (review of 3c6f9aa: against the station,
    // 4 km up, she read 26 / 69 m/s at rest on the ground and G could never stop her); elsewhere against the station
    const ground = this.carrierKind() === 'ground'
    if (ground) this.course.copy(this.ship.vel).sub(this.carrierRef('ground', this.lastDt, _r))
    else this.relVelocity(this.course)
    if (this.course.length() > TERN_SLOW_MS * 1.05) {
      this.courseKind = ground ? 'ground' : this.where.frame ? 'station' : 'none' // `relVelocity` is relative to the station
      return (this.autopilot = 'hold')
    }
    return (this.autopilot = 'stop')
  }

  /** Not held: the autopilot keeps flying, or (off) the yacht coasts out. Returns whether it still moves. */
  idle(dt: number): boolean {
    if (this.autopilot === 'off') return this.drift(dt)
    this.flyAutopilot(dt)
    return this.ship.speed > 0
  }

  /**
   * Not held, autopilot off: the yacht coasts on, its speed decaying over `FEEL.leaveCoastS` (the game's leave coast, `Player.leave`,
   * calibration `tr.leaveV`); the ship's dampers would stop it in a few frames at yard speeds (3 g floor). Returns
   * whether it still moves.
   */
  drift(dt: number): boolean {
    const ship = this.ship
    const rel = this.relVelocity(_v) // in a flight frame she coasts out relative to the carrier
    if (rel.lengthSq() === 0) return false
    const carrier = _r.subVectors(ship.vel, rel)
    this.lastThrust.set(0, 0, 0)
    ship.mode = 'damp' // no input: what the ship reports while it coasts out
    ship.rel.addScaledVector(ship.vel, dt)
    rel.multiplyScalar(Math.exp(-dt / FEEL.leaveCoastS))
    if (rel.lengthSq() < 1e-6) rel.set(0, 0, 0)
    ship.vel.copy(carrier).add(rel)
    ship.worldPosition.copy(ship.rel)
    if (ship.frame) ship.worldPosition.add(ship.frame.position)
    ship.object.position.copy(ship.worldPosition)
    this.settle()
    return true
  }

  look(dx: number, dy: number): void {
    this.yaw -= dx * FEEL.lookRadPerPx
    this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch - dy * FEEL.lookRadPerPx))
    this.aim()
  }

  zoom(deltaY: number): void {
    this.zoomK = Math.max(0.4, Math.min(4, this.zoomK * Math.exp(deltaY * 0.001)))
  }

  cameraMount(out: CameraMount, dtFrame: number): CameraMount {
    // the chase looks along the turn target, so the hull visibly swings after the mouse; levelled with her (H4.4: the
    // levelling in the craft's frame, toFlight⁻¹ · level · toFlight), so its horizon and her thrust agree
    const f = this.where.frame
    const lv = f ? _q3.copy(f.craftToFlightRotation(_q2)).invert().multiply(this.level).multiply(_q2) : _q3.identity()
    const fwd = _f.set(0, 0, -1).applyQuaternion(this.view).applyQuaternion(lv)
    const up = _u.set(0, 1, 0).applyQuaternion(lv)
    const L = this.length * this.zoomK
    // the craft's place: the ship's own without a flight frame (`settle`), else hers in the craft's parent (H4.2)
    const target = _t.copy(this.craft.position).addScaledVector(fwd, L * 0.3)
    const desired = out.position.copy(this.craft.position).addScaledVector(fwd, -L * PILOT_BACK)
    desired.addScaledVector(up, L * PILOT_UP)
    // eased as offsets from the yacht, not as points in space (owner 2026-12-08: "i was able to detach cam from
    // model"): a point eased after a hull at 400 m/s trailed ~45 m and, after a turn, swung her off the screen
    const at = this.craft.position
    desired.sub(at)
    target.sub(at)
    const k = this.snap ? 1 : 1 - Math.exp(-dtFrame * 8)
    this.snap = false
    this.camPos.lerp(desired, k)
    this.camTarget.lerp(target, k)
    const camPos = _p.copy(this.camPos).add(at)
    const camTarget = _g.copy(this.camTarget).add(at)
    if (!this.where.mountsInCraft) {
      out.position.copy(camPos)
      out.target.copy(camTarget)
      out.up.copy(up)
      return out
    }
    // the walk puts every mount in the yacht's frame (its camera rides the craft), so this one is handed over there
    this.craft.updateWorldMatrix(true, false)
    _inv.copy(this.craft.matrixWorld).invert()
    out.position.copy(camPos).applyMatrix4(_inv)
    out.target.copy(camTarget).applyMatrix4(_inv)
    out.up.copy(up).applyQuaternion(_q.copy(this.craft.quaternion).invert())
    return out
  }

  dispose(): void {
    this.ship.dispose()
  }

  /** In a flight frame: the course is relative to the carrier (within its reach) or the flight frame's (beyond). */
  private courseKind: CarrierKind = 'none'
  /** What she steered relative to on the last step (readouts R1: the speed gauge's "against"). */
  steeredBy: CarrierKind = 'none'

  /**
   * The speed gauge's fill (readouts R1, F1 a): her velocity relative to what she steered by on the last step, against
   * the limit that step's steering used (`shipFill`). 1 = as fast as she may go here; 0 at rest on her carrier.
   * Over a ground her speed toward it has its own, tighter limit (`Ship.update`: the approach limit, and within the
   * ground's reach the slide limit), so closing on it the fill is the larger of the two shares (review of R1: on V at
   * 1,500 m she may close at ≈ 268 m/s under a 600 m/s cap; the cap alone read her limit as 45 %).
   */
  gaugeFill(): number {
    const s = this.ship
    _gv.copy(s.vel)
    if (s.reference) _gv.sub(s.reference)
    // as `Ship.update`: locked to a body, across her way down runs to the along-orbit cap with no carrier, else the cap;
    // inward, to her V cap while one is set (main 8f86d64, `ShipSpec.downCap`)
    const rHat = s.frame && s.rel.lengthSq() > 0 ? _gr.copy(s.rel).normalize() : null
    const capDown = s.spec.downCap && s.frame ? speedCap(s.altitude, s.spec.downCap) : s.cap
    const fill = shipFill(_gv, s.cap, s.reference ? s.cap : s.capTangential, rHat, capDown)
    const g = s.ground
    if (!g || !s.frame || !s.approach || s.rel.lengthSq() === 0) return fill
    const up = _gr.copy(s.rel).normalize()
    const inward = -_gv.dot(up)
    if (inward <= 0) return fill
    let vMax = approachLimit(s.altitude, s.spec.minAccel)
    if (s.slide && s.altitude <= GROUND_REACH_M) {
      if (g.velocity) g.velocity(s.rel, _gw)
      else _gw.set(0, 0, 0)
      _gw.subVectors(s.vel, _gw)
      vMax = Math.min(vMax, slideLimit(s.altitude, _gw.addScaledVector(up, -_gw.dot(up)).length(), s.spec.minAccel))
    }
    return Math.max(fill, inward / vMax)
  }

  /**
   * Her velocity relative to what she steered by on the last step, in the craft's parent frame's axes (the station's:
   * the axes the scene draws in), m/s (readouts R2, the motion cue: F4 a). Null with no flight frame (the yard).
   */
  motionInCraft(out: Vector3): Vector3 | null {
    const f = this.where.frame
    if (!f) return null
    out.copy(this.ship.vel)
    if (this.ship.reference) out.sub(this.ship.reference)
    return out.applyQuaternion(f.craftToFlightRotation(_cq).invert())
  }

  /** The local vertical at her place in the craft's parent frame's axes, or null (no body locked, no flight frame). */
  upInCraft(out: Vector3): Vector3 | null {
    const f = this.where.frame
    if (!f || !this.ship.frame || this.ship.rel.lengthSq() === 0) return null
    return out.copy(this.ship.rel).normalize().applyQuaternion(f.craftToFlightRotation(_cq).invert())
  }

  /**
   * The gauge's gear word for the cap in force on the last step (merge of 8f86d64: folded on V her way down runs to the
   * full cap, so "Folded" there would name the wrong limit): 'vdown' while V's fast inward cap differs from her own,
   * else 'folded' under the manoeuvring cap, 'sails' under the full one.
   */
  gaugeGear(): 'folded' | 'sails' | 'vdown' {
    const s = this.ship
    if (s.spec.downCap && s.spec.downCap.max !== s.spec.cap.max) return 'vdown'
    return s.spec.cap.max <= TERN_SLOW_MS ? 'folded' : 'sails'
  }

  /** What she steers relative to now: the station within its reach, else the ground within its reach, else nothing. */
  private carrierKind(): CarrierKind {
    if (!this.where.frame) return 'none'
    if (this.craft.position.length() <= CARRIER_REACH_M) return 'station'
    const g = this.ship.ground
    if (g?.velocity && this.ship.rel.length() - g.radiusUnder(this.ship.rel) <= GROUND_REACH_M) return 'ground'
    return 'none'
  }

  /** That carrier's velocity in the flight frame (zero for none), into `out`; the step's mean at dt/2 back. */
  private carrierRef(kind: CarrierKind, dt: number, out: Vector3): Vector3 {
    if (kind === 'station') return this.where.frame!.carrierVelocity(this.craft.position, out, dt / 2, this.ship.frame?.id)
    if (kind === 'ground') return this.ship.ground!.velocity!(this.ship.rel, out)
    return out.set(0, 0, 0)
  }

  /** 'hold': thrust toward the course's velocity (under the cap); 'stop': no thrust, the dampers bring it to rest. */
  private flyAutopilot(dt: number): void {
    const t = this.input.thrust.set(0, 0, 0)
    const f = this.where.frame
    if (f && this.autopilot === 'hold') {
      // crossing a reach (none / station / ground): the course keeps its world velocity, re-expressed (review of H4.2)
      const kind = this.carrierKind()
      if (kind !== this.courseKind) {
        this.course.add(this.carrierRef(this.courseKind, dt, _r)).sub(this.carrierRef(kind, dt, _r))
        this.courseKind = kind
      }
    }
    if (this.autopilot === 'hold') {
      const cap = this.ship.cap > 0 ? this.ship.cap : 1
      t.copy(this.course).divideScalar(cap)
      if (t.lengthSq() > 1) t.normalize()
    }
    this.lastThrust.copy(t)
    this.step(dt, this.input)
  }

  private step(dt: number, input: ShipInput): void {
    const v = this.descending ? this.falcon : 'off'
    this.ship.spec.cap = ternCap(v === 'all' ? 'full' : this.speedClass())
    this.ship.spec.downCap = v === 'down' ? ternCap('full') : undefined
    this.descending = false // set again by the next `applyInput` that has V live (the autopilot and `idle` do not)
    const f = this.where.frame
    if (f) {
      this.aim(dt) // the carrier turns: her heading in the flight frame follows the view held in the craft's frame
      // the step moves her over [now − dt, now] (the clock steps first): the carrier's mean velocity is at dt/2 back
      const kind = this.carrierKind()
      this.ship.reference = kind === 'none' ? null : this.carrierRef(kind, dt, this.reference)
      this.steeredBy = kind
    }
    // the flight frame's bodies at this step's time before the ship reads her world place (review of H4.6: locked, she
    // read the planet's place from the step before: its orbital speed × dt off, ~100 m on toy)
    f?.attractors()
    const touchdowns = this.ship.touchdowns
    this.ship.update(dt, input)
    this.lastDt = dt
    if (this.ship.touchdowns > touchdowns && !this.descend) {
      this.smashes++
      this.onSmash?.()
    }
    if (this.ship.landed !== this.wasLanded) {
      this.wasLanded = this.ship.landed
      this.onLanded?.(this.ship.landed)
    }
    this.settle()
  }

  /** The carrier's velocity the ship steers relative to (H4.2). */
  private readonly reference = new Vector3()

  private settle(): void {
    const f = this.where.frame
    if (f) {
      // H4.2: she flies in the flight frame; the craft is drawn in its parent (the station), converted at the clock
      this.craft.position.copy(this.ship.object.position)
      this.craft.quaternion.copy(this.ship.object.quaternion)
      f.toCraft(this.craft.position, this.craft.quaternion)
      this.craft.updateWorldMatrix(true, false)
      return
    }
    // the yard floor: the flat ground has no frame, so the ship's own surface keep does not run
    const floor = this.where.floorY
    if (floor !== null && this.ship.rel.y < floor) {
      this.ship.rel.y = floor
      if (this.ship.vel.y < 0) this.ship.vel.y = 0
      this.ship.object.position.y = floor
      this.ship.worldPosition.y = floor
    }
    this.craft.position.copy(this.ship.object.position)
    this.craft.quaternion.copy(this.ship.object.quaternion)
    this.craft.updateWorldMatrix(true, false)
  }

  /**
   * The levelling on top of the view, in the flight frame (H4.4): V turns the craft frame's up toward her local vertical
   * (`LEVEL_RATE`); it holds when V is let go, and eases back to none within the station's reach (she docks square).
   */
  readonly level = new Quaternion()

  private aim(dt = 0): void {
    this.view.setFromEuler(_e.set(this.pitch, this.yaw, 0, 'YXZ'))
    const f = this.where.frame
    if (f && dt > 0) {
      const toFlight = f.craftToFlightRotation(_q2)
      if (this.carrierKind() === 'station') this.level.rotateTowards(_q3.identity(), LEVEL_RATE * dt)
      else if (this.descend && this.ship.frame && this.ship.rel.lengthSq() > 0) {
        // the turn that takes her up as the view holds it (pitch included: a long V lands her keel down whatever the
        // view's pitch, review of H4.4) onto the radial out
        const up = _u.set(0, 1, 0).applyQuaternion(_q4.copy(toFlight).multiply(this.view))
        const goal = _q3.setFromUnitVectors(up, _r2.copy(this.ship.rel).normalize())
        this.level.rotateTowards(goal, LEVEL_RATE * dt)
      }
    }
    // the view is held in the craft's frame; the hull turns in the flight frame (H4.2), levelled on top (H4.4)
    this.ship.setOrientation(f ? _q4.copy(this.level).multiply(f.craftToFlightRotation(_q2)).multiply(this.view) : this.view)
  }
}
