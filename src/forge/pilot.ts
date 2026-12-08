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
import { Ship, type ShipInput } from '@/vehicles/Ship'
import { TERN_SLOW_MS, flatGround, ternCap, ternShipSpec, type SpeedClass } from '@/vehicles/tern'
import type { CameraMount, RigInput, Slottable } from '@/player/CameraRig'
import { FEEL } from '@/universe/feel'

/** Chase distance behind and height above the yacht, × its length [proposal]. */
export const PILOT_BACK = 0.9
export const PILOT_UP = 0.22

/** 'hold': keep the course taken; 'stop': slow to a stop and hover. */
export type Autopilot = 'off' | 'hold' | 'stop'

const GROUND = [flatGround(0)]
const _t = new Vector3()
const _f = new Vector3()
const _e = new Euler(0, 0, 0, 'YXZ')
const _inv = new Matrix4()
const _q = new Quaternion()

export class BenchPilot implements Slottable {
  readonly slotId = 'ship'
  readonly ship: Ship
  /** +1 up (Shift), −1 down (C), set by the walk from its keys before each step. */
  vertical = 0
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
  ) {
    this.ship = new Ship(() => GROUND, ternShipSpec(length))
    this.ship.place(craft.position.clone())
    this.ship.snapOrientation(craft.quaternion)
  }

  /** Take the yacht where it stands and how it moves now: the ship at the craft's place and heading. */
  engage(): void {
    const v = this.ship.vel.clone()
    this.ship.place(this.craft.position.clone(), v)
    this.ship.snapOrientation(this.craft.quaternion)
    _e.setFromQuaternion(this.craft.quaternion, 'YXZ')
    this.yaw = _e.y
    this.pitch = _e.x
    this.aim()
    this.vertical = 0
    this.snap = true
  }

  /** Let go: no more input; the ship keeps its velocity for `drift` to coast out (no dead stop, `tr.leaveV`). */
  release(): void {
    this.vertical = 0
  }

  applyInput(input: RigInput, dt: number): void {
    const thrust = this.input.thrust.set(input.right, this.vertical, -input.forward)
    if (thrust.lengthSq() > 1e-12) this.autopilot = 'off' // his hands on the keys take it back
    else if (this.autopilot !== 'off') return void this.flyAutopilot(dt)
    if (thrust.lengthSq() > 1) thrust.normalize()
    thrust.applyQuaternion(this.ship.object.quaternion)
    this.lastThrust.copy(this.input.thrust)
    this.step(dt, this.input)
  }

  /** F: off → on (hold the course when above manoeuvring speed, else stop); on → off. Returns the new state. */
  toggleAutopilot(): Autopilot {
    if (this.autopilot !== 'off') return (this.autopilot = 'off')
    if (this.ship.speed > TERN_SLOW_MS * 1.05) {
      this.course.copy(this.ship.vel)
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
    if (ship.vel.lengthSq() === 0) return false
    this.lastThrust.set(0, 0, 0)
    ship.mode = 'damp' // no input: what the ship reports while it coasts out
    ship.rel.addScaledVector(ship.vel, dt)
    ship.vel.multiplyScalar(Math.exp(-dt / FEEL.leaveCoastS))
    if (ship.vel.lengthSq() < 1e-6) ship.vel.set(0, 0, 0)
    ship.worldPosition.copy(ship.rel)
    ship.object.position.copy(ship.rel)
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
    // the chase looks along the turn target, so the hull visibly swings after the mouse
    const fwd = _f.set(0, 0, -1).applyQuaternion(this.view)
    const L = this.length * this.zoomK
    const target = _t.copy(this.ship.object.position).addScaledVector(fwd, L * 0.3)
    const desired = out.position.copy(this.ship.object.position).addScaledVector(fwd, -L * PILOT_BACK)
    desired.y += L * PILOT_UP
    const k = this.snap ? 1 : 1 - Math.exp(-dtFrame * 8)
    this.snap = false
    this.camPos.lerp(desired, k)
    this.camTarget.lerp(target, k)
    // the walk puts every mount in the yacht's frame (its camera rides the craft), so this one is handed over there
    this.craft.updateWorldMatrix(true, false)
    _inv.copy(this.craft.matrixWorld).invert()
    out.position.copy(this.camPos).applyMatrix4(_inv)
    out.target.copy(this.camTarget).applyMatrix4(_inv)
    out.up.set(0, 1, 0).applyQuaternion(_q.copy(this.craft.quaternion).invert())
    return out
  }

  dispose(): void {
    this.ship.dispose()
  }

  /** 'hold': thrust toward the course's velocity (under the cap); 'stop': no thrust, the dampers bring it to rest. */
  private flyAutopilot(dt: number): void {
    const t = this.input.thrust.set(0, 0, 0)
    if (this.autopilot === 'hold') {
      const cap = this.ship.cap > 0 ? this.ship.cap : 1
      t.copy(this.course).divideScalar(cap)
      if (t.lengthSq() > 1) t.normalize()
    }
    this.lastThrust.copy(t)
    this.step(dt, this.input)
  }

  private step(dt: number, input: ShipInput): void {
    this.ship.spec.cap = ternCap(this.speedClass())
    this.ship.update(dt, input)
    this.settle()
  }

  private settle(): void {
    // the yard floor: the flat ground has no frame, so the ship's own surface keep does not run
    if (this.ship.rel.y < 0) {
      this.ship.rel.y = 0
      if (this.ship.vel.y < 0) this.ship.vel.y = 0
      this.ship.object.position.y = 0
      this.ship.worldPosition.y = 0
    }
    this.craft.position.copy(this.ship.object.position)
    this.craft.quaternion.copy(this.ship.object.quaternion)
    this.craft.updateWorldMatrix(true, false)
  }

  private aim(): void {
    this.view.setFromEuler(_e.set(this.pitch, this.yaw, 0, 'YXZ'))
    this.ship.setOrientation(this.view)
  }
}
