import { Euler, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { FEEL } from '@/universe/feel'
/**
 * Fly camera with two profiles (owner, 2026-11-30). V switches between them.
 *
 * - `level` (primary): the horizon stays level. Drag = yaw around world up + pitch (clamped
 *   short of straight up/down), W/S fly along the view, A/D strafe, Q/E (or F/R, C/Space) move
 *   straight down/up along world up. Nothing rolls the view.
 * - `free` (alternative): six degrees of freedom. Drag turns about the camera's own axes,
 *   Q/E roll, R/F (or Space/C) move along the camera's up.
 *
 * Shift = ×`boostFactor` (10), mouse wheel scales `speed` by `wheelStep` within [minSpeed, maxSpeed].
 * The moved distance per second is `speed × speedScale()`: a host can scale it with altitude (the
 * Playbox spectator does), and `speed` then acts as the wheel multiplier. Look: `lookPerPx` rad/px.
 * Stepped by the host's fixed step (`update(dt)`).
 *
 * `translate = false` (a pawn possessing a vehicle): the controller still turns the camera but does
 * not move it; it publishes the requested direction in `intent` (world space, length 0 or 1) and
 * `boost`, and the vehicle decides what that motion becomes.
 * Switching free → level keeps the heading and pitch and drops the roll.
 */
export type CameraProfile = 'level' | 'free'

const WORLD_UP = new Vector3(0, 1, 0)
const MAX_PITCH = Math.PI / 2 - 0.01

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'KeyC', 'Space'])
const _move = new Vector3()
const _q = new Quaternion()
const _e = new Euler(0, 0, 0, 'YXZ')

export class FreeFlyCamera {
  /** Layer units per second (or a multiplier on `speedScale()`). */
  speed: number
  /** Extra factor on `speed` each step (default 1). */
  speedScale: () => number = () => 1
  minSpeed = 0.1
  maxSpeed = 1e5
  boostFactor: number = FEEL.flyBoost
  wheelStep: number = FEEL.wheelStep
  /** Drag → turn, rad per pixel. */
  lookPerPx: number = FEEL.lookRadPerPx
  /** False = rotate only; movement is published in `intent` instead of applied. */
  translate = true
  /** World-space movement direction requested this step (unit length, or zero). */
  readonly intent = new Vector3()
  /** Shift held this step. */
  boost = false
  /** Called after V switches the profile. */
  onProfileChange?: (profile: CameraProfile) => void
  private _profile: CameraProfile = 'level'
  private yaw = 0
  private pitch = 0
  private keys = new Set<string>()
  private dragging = false
  private _inputEnabled = true
  /**
   * PLAN S4 H4.5 / camera C5: false while a shot holds the view (the spec's input gate): the DOM's keys, drags and wheel
   * are ignored and any held key let go, so the gameplay camera stays where it is under the shot.
   */
  get inputEnabled(): boolean {
    return this._inputEnabled
  }
  set inputEnabled(on: boolean) {
    this._inputEnabled = on
    if (!on) {
      this.keys.clear()
      this.dragging = false
      this.yawDelta = this.pitchDelta = 0
    }
  }
  private yawDelta = 0
  private pitchDelta = 0
  private readonly dom: HTMLElement

  constructor(
    private readonly camera: PerspectiveCamera,
    dom: HTMLElement,
    speed = 60,
  ) {
    this.dom = dom
    this.speed = speed
    dom.tabIndex = dom.tabIndex >= 0 ? dom.tabIndex : 0
    dom.addEventListener('keydown', this.onKeyDown)
    dom.addEventListener('keyup', this.onKeyUp)
    dom.addEventListener('pointerdown', this.onPointerDown)
    window.addEventListener('pointerup', this.onPointerUp)
    window.addEventListener('pointermove', this.onPointerMove)
    dom.addEventListener('wheel', this.onWheel, { passive: true })
    window.addEventListener('blur', this.onBlur)
    this.syncAnglesFromCamera()
  }

  /** True while a movement key (not just a look drag) is held. */
  get hasMoveInput(): boolean {
    for (const k of this.keys) if (MOVE_KEYS.has(k)) return true
    return false
  }

  /** True while any key is held or the view is being dragged. */
  get hasInput(): boolean {
    return this.keys.size > 0 || this.dragging
  }

  get profile(): CameraProfile {
    return this._profile
  }

  setProfile(profile: CameraProfile): void {
    if (profile === this._profile) return
    this._profile = profile
    if (profile === 'level') {
      this.syncAnglesFromCamera()
      this.applyLevelRotation()
    }
    this.onProfileChange?.(profile)
  }

  /** Re-read heading and pitch after the host moves the camera (e.g. `lookAt`). */
  syncAnglesFromCamera(): void {
    _e.setFromQuaternion(this.camera.quaternion, 'YXZ')
    this.yaw = _e.y
    this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, _e.x))
  }

  private applyLevelRotation(): void {
    this.camera.quaternion.setFromEuler(_e.set(this.pitch, this.yaw, 0, 'YXZ'))
  }

  update(dt: number): void {
    if (this._profile === 'level') this.updateLevel(dt)
    else this.updateFree(dt)
  }

  private updateLevel(dt: number): void {
    const cam = this.camera
    if (this.yawDelta || this.pitchDelta) {
      this.yaw -= this.yawDelta * this.lookPerPx
      this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitch - this.pitchDelta * this.lookPerPx))
      this.yawDelta = this.pitchDelta = 0
    }
    this.applyLevelRotation()
    const k = this.keys
    this.boost = k.has('ShiftLeft') || k.has('ShiftRight')
    const step = this.speed * this.speedScale() * (this.boost ? this.boostFactor : 1) * dt
    _move.set((k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0), 0, (k.has('KeyS') ? 1 : 0) - (k.has('KeyW') ? 1 : 0))
    if (_move.lengthSq() > 0) _move.normalize().applyQuaternion(cam.quaternion)
    const up =
      (k.has('KeyE') || k.has('KeyR') || k.has('Space') ? 1 : 0) - (k.has('KeyQ') || k.has('KeyF') || k.has('KeyC') ? 1 : 0)
    this.intent.copy(_move).addScaledVector(WORLD_UP, up)
    if (this.intent.lengthSq() > 0) this.intent.normalize()
    if (!this.translate) return
    // Unchanged from before `intent`: horizontal and vertical each move at full step.
    if (_move.lengthSq() > 0) cam.position.addScaledVector(_move, step)
    if (up) cam.position.addScaledVector(WORLD_UP, up * step)
  }

  private updateFree(dt: number): void {
    const cam = this.camera
    if (this.yawDelta || this.pitchDelta) {
      _e.set(-this.pitchDelta * this.lookPerPx, -this.yawDelta * this.lookPerPx, 0)
      _q.setFromEuler(_e)
      cam.quaternion.multiply(_q)
      this.yawDelta = this.pitchDelta = 0
    }
    const k = this.keys
    const roll = (k.has('KeyQ') ? 1 : 0) - (k.has('KeyE') ? 1 : 0)
    if (roll) cam.quaternion.multiply(_q.setFromAxisAngle(_move.set(0, 0, 1), roll * 1.2 * dt))
    _move.set(
      (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0),
      (k.has('KeyR') || k.has('Space') ? 1 : 0) - (k.has('KeyF') || k.has('KeyC') ? 1 : 0),
      (k.has('KeyS') ? 1 : 0) - (k.has('KeyW') ? 1 : 0),
    )
    this.boost = k.has('ShiftLeft') || k.has('ShiftRight')
    cam.quaternion.normalize()
    if (_move.lengthSq() > 0) _move.normalize().applyQuaternion(cam.quaternion)
    this.intent.copy(_move)
    if (this.translate && _move.lengthSq() > 0)
      cam.position.addScaledVector(_move, this.speed * this.speedScale() * (this.boost ? this.boostFactor : 1) * dt)
  }

  dispose(): void {
    const dom = this.dom
    dom.removeEventListener('keydown', this.onKeyDown)
    dom.removeEventListener('keyup', this.onKeyUp)
    dom.removeEventListener('pointerdown', this.onPointerDown)
    window.removeEventListener('pointerup', this.onPointerUp)
    window.removeEventListener('pointermove', this.onPointerMove)
    dom.removeEventListener('wheel', this.onWheel)
    window.removeEventListener('blur', this.onBlur)
    this.keys.clear()
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this._inputEnabled) return
    if (e.code === 'KeyV' && !e.repeat) {
      this.setProfile(this._profile === 'level' ? 'free' : 'level')
      return
    }
    this.keys.add(e.code)
    if (e.code === 'Space') e.preventDefault()
  }
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code)
  private onBlur = () => this.keys.clear()
  private onPointerDown = (e: PointerEvent) => {
    if (!this._inputEnabled) return
    this.dragging = true
    this.dom.focus()
    e.preventDefault()
  }
  private onPointerUp = () => (this.dragging = false)
  private onPointerMove = (e: PointerEvent) => {
    if (!this.dragging) return
    this.yawDelta += e.movementX
    this.pitchDelta += e.movementY
  }
  private onWheel = (e: WheelEvent) => {
    if (!this._inputEnabled) return
    this.speed = Math.min(this.maxSpeed, Math.max(this.minSpeed, this.speed * (e.deltaY > 0 ? 1 / this.wheelStep : this.wheelStep)))
  }
}
