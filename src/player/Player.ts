/**
 * The player entity: the eye every proximity signal is measured from.
 *
 * It owns the camera's controller (level / free profiles), keeps a measured velocity, and runs an
 * autopilot ("fly to body"). The signal consumers do not change between modes, because they only
 * read the camera position the player drives.
 *
 * **Possession (S3a):** `board(ship)` makes the player the ship's pawn. While aboard, the
 * controller only turns the view (`translate = false`); its movement intent becomes the ship's
 * thrust input, the hull points where the camera looks, and the camera rides a chase offset behind
 * the hull. `leave()` hands the camera back to free flight (a spectator: the ship stays where it is
 * and keeps flying on its own; see the Playbox). B toggles when `ship` is set.
 *
 * Calibration (2026-11-30, `docs/CALIBRATION.md`):
 *  - boarding eases the camera from where it is to the chase seat over `boardEaseS` (no cut);
 *  - leaving keeps the ship's velocity as a coast that decays over `leaveCoastS` (no dead stop;
 *    any movement key ends it);
 *  - aboard, the view sets where the hull should point; the hull turns at the ship's turn rate and
 *    the thrust input is taken in the HULL's frame, so a turn-limited ship flies where it points;
 *  - `useAltitudeSpeed` scales spectator speed with altitude (`spectatorSpeedM`), the wheel multiplies it.
 */
import { Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { FEEL, SPECTATOR_M, spectatorSpeedM } from '@/universe/feel'
import { FreeFlyCamera } from '@/layers/system/FreeFlyCamera'
import type { Ship, ShipInput } from '@/vehicles/Ship'
import { ShipPilot } from '@/vehicles/ShipPilot'
import type { Attractor } from '@/layers/system/SystemLayer'

export interface AutopilotTarget {
  /** Live position of the body (it moves on its orbit). */
  position(): Vector3
  /** Stop this far from the centre. */
  standoff: number
}

const _desired = new Vector3()
const _away = new Vector3()
const _offset = new Vector3()
const _q = new Quaternion()
const smoothstep = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

export class Player {
  readonly controller: FreeFlyCamera
  /** Layer units per second, measured from position deltas each step. */
  readonly velocity = new Vector3()
  /** Called after a discontinuous move, so proximity consumers can drop their motion history. */
  onTeleport?: () => void
  private prev = new Vector3()
  private autopilot?: { target: AutopilotTarget; rate: number; last: Vector3 }
  /** The ship B boards; set by the host. */
  ship?: Ship
  private vehicle?: Ship
  private shipPilot?: ShipPilot
  private readonly shipInput: ShipInput = { thrust: new Vector3() }
  /** Boarding ease: camera offset from the hull at board time, and progress 0..1. */
  private boardEase?: { from: Vector3; t: number }
  /** Velocity kept after leaving, layer units/s. */
  readonly coast = new Vector3()
  boardEaseS: number = FEEL.boardEaseS
  leaveCoastS: number = FEEL.leaveCoastS
  private readonly dom: HTMLElement

  constructor(
    readonly camera: PerspectiveCamera,
    dom: HTMLElement,
    speed = 60,
  ) {
    this.controller = new FreeFlyCamera(camera, dom, speed)
    this.prev.copy(camera.position)
    this.dom = dom
    dom.addEventListener('keydown', this.onKeyDown)
  }

  get aboard(): Ship | undefined {
    return this.vehicle
  }

  /** The ship autopilot's target while it is flying, else undefined. */
  get shipPilotTarget(): Attractor | undefined {
    return this.shipPilot && !this.shipPilot.done ? this.shipPilot.target : undefined
  }

  /** Possess `ship`: input drives it, the camera rides it. */
  board(ship: Ship): void {
    this.autopilot = undefined
    this.vehicle = ship
    this.controller.translate = false
    this.coast.set(0, 0, 0)
    this.boardEase = { from: this.camera.position.clone().sub(ship.worldPosition), t: 0 }
    this.placeChaseCamera(0)
    this.prev.copy(this.camera.position)
  }

  /** Back to free flight; the camera stays where it is. */
  leave(): void {
    const ship = this.vehicle
    this.vehicle = undefined
    this.shipPilot = undefined
    this.boardEase = undefined
    this.controller.translate = true
    // Keep the ship's world velocity as a coast (frame velocity included).
    if (ship) this.coast.copy(ship.vel).add(ship.frame?.velocity ?? _offset.set(0, 0, 0))
  }

  /**
   * Spectator speed ∝ altitude above the nearest of `attractors` (`spectatorSpeedM`, in metres,
   * converted with `unitsPerMetre`); the controller's `speed` becomes the wheel multiplier.
   */
  useAltitudeSpeed(attractors: () => readonly Attractor[], unitsPerMetre: number): void {
    const c = this.controller
    c.speed = 1
    c.minSpeed = SPECTATOR_M.wheelMin
    c.maxSpeed = SPECTATOR_M.wheelMax
    c.speedScale = () => {
      let alt = Infinity
      for (const a of attractors()) alt = Math.min(alt, this.camera.position.distanceTo(a.position) - a.radius)
      return spectatorSpeedM(alt / unitsPerMetre) * unitsPerMetre
    }
  }

  /** Ship autopilot (aboard only): fly to `target`, then let go so the orbit assist captures. */
  flyShipTo(target: Attractor): void {
    if (!this.vehicle) return
    this.shipPilot = new ShipPilot(target)
  }

  get position(): Vector3 {
    return this.camera.position
  }

  get speed(): number {
    return this.velocity.length()
  }

  get autopiloting(): boolean {
    return !!this.autopilot
  }

  /**
   * Exponential approach to `standoff` from the target: fast far out, slow near arrival, so the
   * approach reads as one flight. `seconds` ≈ time to cover 95 % of the way, in the body's frame.
   * On arrival it holds station beside the body until the player gives any input.
   */
  flyTo(target: AutopilotTarget, seconds = 4): void {
    this.autopilot = { target, rate: 3 / seconds, last: target.position().clone() }
  }

  cancelAutopilot(): void {
    this.autopilot = undefined
  }

  teleport(pos: [number, number, number], lookAt?: [number, number, number]): void {
    this.leave()
    this.coast.set(0, 0, 0)
    this.autopilot = undefined
    this.camera.position.set(...pos)
    if (lookAt) this.camera.lookAt(...lookAt)
    this.camera.updateMatrixWorld()
    this.controller.syncAnglesFromCamera()
    this.prev.copy(this.camera.position)
    this.velocity.set(0, 0, 0)
    this.onTeleport?.()
  }

  update(dt: number): void {
    if (this.vehicle) {
      this.updateAboard(dt, this.vehicle)
      return
    }
    this.prev.copy(this.camera.position)
    // Any movement key or drag hands control back to the player.
    if (this.autopilot && this.controller.hasInput) this.autopilot = undefined
    if (this.coast.lengthSq() > 0) {
      if (this.controller.hasMoveInput || this.autopilot) this.coast.set(0, 0, 0)
      else {
        this.camera.position.addScaledVector(this.coast, dt)
        this.coast.multiplyScalar(Math.exp(-dt / this.leaveCoastS))
        if (this.coast.lengthSq() < 1e-12) this.coast.set(0, 0, 0)
      }
    }
    this.controller.update(dt)
    const ap = this.autopilot
    if (ap) {
      const c = ap.target.position()
      // Ride along with the body (it is on an orbit), then close in: a plain chase lags behind it.
      this.camera.position.add(_away.subVectors(c, ap.last))
      ap.last.copy(c)
      _away.subVectors(this.camera.position, c)
      if (_away.lengthSq() === 0) _away.set(0, 0, 1)
      _desired.copy(c).addScaledVector(_away.normalize(), ap.target.standoff)
      const k = 1 - Math.exp(-ap.rate * dt)
      this.camera.position.lerp(_desired, k)
      this.camera.lookAt(c)
      this.controller.syncAnglesFromCamera()
    }
    this.camera.updateMatrixWorld()
    if (dt > 0) this.velocity.subVectors(this.camera.position, this.prev).divideScalar(dt)
  }

  dispose(): void {
    this.autopilot = undefined
    this.leave()
    this.dom.removeEventListener('keydown', this.onKeyDown)
    this.controller.dispose()
  }

  private updateAboard(dt: number, ship: Ship): void {
    this.prev.copy(this.camera.position)
    if (this.shipPilot && this.controller.hasMoveInput) this.shipPilot = undefined
    this.controller.update(dt) // turns the view; movement goes to `intent`
    let input: ShipInput | null = null
    const pilot = this.shipPilot
    if (pilot) {
      input = pilot.steer(ship, dt)
      if (input && !this.controller.hasInput) {
        // Face the way the pilot thrusts, unless the player is looking around.
        this.camera.lookAt(_away.copy(this.camera.position).add(input.thrust))
        this.controller.syncAnglesFromCamera()
      }
      if (pilot.done) this.shipPilot = undefined
    }
    if (!input) {
      // The view's intent, re-expressed in the hull's frame: hull · view⁻¹.
      _q.copy(this.camera.quaternion).invert().premultiply(ship.object.quaternion)
      this.shipInput.thrust.copy(this.controller.intent).applyQuaternion(_q)
      this.shipInput.boost = this.controller.boost
      input = this.shipInput
    }
    ship.setOrientation(this.camera.quaternion)
    ship.update(dt, input)
    this.placeChaseCamera(dt)
    if (dt > 0) this.velocity.subVectors(this.camera.position, this.prev).divideScalar(dt)
  }

  /** Camera behind and slightly above the hull, in the camera's own frame; eased in after boarding. */
  private placeChaseCamera(dt: number): void {
    const ship = this.vehicle
    if (!ship) return
    const L = ship.spec.length
    _offset.set(0, L * 1.4, L * 6).applyQuaternion(this.camera.quaternion)
    const ease = this.boardEase
    if (ease) {
      ease.t = this.boardEaseS > 0 ? ease.t + dt / this.boardEaseS : 1
      const s = smoothstep(ease.t)
      _offset.lerpVectors(ease.from, _offset, s)
      if (ease.t >= 1) this.boardEase = undefined
    }
    this.camera.position.copy(ship.worldPosition).add(_offset)
    this.camera.updateMatrixWorld()
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code !== 'KeyB' || e.repeat || !this.ship) return
    if (this.vehicle) this.leave()
    else this.board(this.ship)
  }
}
