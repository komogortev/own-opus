/**
 * The camera wrapper with ONE slot (owner design, `docs/ENTITIES.md` §2a): whatever holds the slot
 * receives the player's input and says where the camera sits. The character holds it by default;
 * at the helm (a later slice) the ship takes it, and handing it back returns the camera to the
 * person where they sat. A switch eases the camera from where it was to the new holder's mount over
 * `easeS` (calibration `tr.boardJump`, `FEEL.boardEaseS`).
 */
import { Vector3, type PerspectiveCamera } from 'three'
import { FEEL } from '@/universe/feel'

/** The player's input for one fixed step, already read from devices. */
export interface RigInput {
  forward: number
  right: number
  jump: boolean
  /** Run held (the holder applies its own run multiplier). */
  run: boolean
}

/** Where the camera sits and what it looks at, in the rig's frame (station-local metres here). */
export interface CameraMount {
  position: Vector3
  target: Vector3
  up: Vector3
}

export const makeMount = (): CameraMount => ({ position: new Vector3(), target: new Vector3(), up: new Vector3(0, 1, 0) })

export interface Slottable {
  readonly slotId: string
  /** Writes this holder's camera mount into `out` (smoothing is the holder's business). */
  cameraMount(out: CameraMount, dtFrame: number): CameraMount
  /** One fixed step of the player's input. Called only while this holder has the slot. */
  applyInput(input: RigInput, dt: number): void
  /** Mouse look, pixels → radians by the holder's own sensitivity. Only while it holds the slot. */
  look(dx: number, dy: number): void
  /** Mouse wheel (zoom). Only while it holds the slot. */
  zoom(deltaY: number): void
}

const smoothstep = (x: number) => x * x * (3 - 2 * x)

/**
 * Right-button focus (owner 2026-12-07: "right click while in character should zoom in onto whatever mouse points as
 * focus effect"): while held, the view narrows `FOCUS_ZOOM`× onto the point under the cursor by a view offset (the
 * camera itself does not move, so the chase seat, probe and body fade are untouched), easing in and out at
 * `FOCUS_RATE` per s. Whoever holds the slot (on foot, the helm, a dialogue shot): the player's own capability, "available at
 * all times" (owner 2026-12-07). The window passes borrow the offset per draw (`render/viewOffset.ts`).
 */
export const FOCUS_ZOOM = 2.5
export const FOCUS_RATE = 12
const clamp01 = (x: number, w: number) => Math.min(1 - w, Math.max(0, x))

export class CameraRig {
  private holder: Slottable
  private readonly from = makeMount()
  private readonly to = makeMount()
  private readonly cur = makeMount()
  /** Seconds into the current ease; ≥ easeS when settled. */
  private easeT = Infinity
  /** Ease duration on a slot switch, s. */
  easeS: number
  /** Focus zoom now (1 = none). */
  focusLevel = 1
  private focusOn = false
  /** The focus point in view fractions (0..1 from the left / from the top). */
  private focusU = 0.5
  private focusV = 0.5

  constructor(
    readonly camera: PerspectiveCamera,
    initial: Slottable,
    easeS: number = FEEL.boardEaseS,
  ) {
    this.holder = initial
    this.easeS = easeS
  }

  get slot(): Slottable {
    return this.holder
  }

  /** Hands the slot to `next`; the camera eases from where it is now. */
  setSlot(next: Slottable): void {
    if (next === this.holder) return
    this.from.position.copy(this.cur.position)
    this.from.target.copy(this.cur.target)
    this.from.up.copy(this.cur.up)
    this.holder = next
    this.easeT = this.easeS > 0 ? 0 : Infinity
  }

  /** True while a switch is easing. */
  get easing(): boolean {
    return this.easeT < this.easeS
  }

  applyInput(input: RigInput, dt: number): void {
    this.holder.applyInput(input, dt)
  }

  look(dx: number, dy: number): void {
    this.holder.look(dx, dy)
  }

  zoom(deltaY: number): void {
    this.holder.zoom(deltaY)
  }

  /** Right-button focus on/off at `ndc` (−1..1, y up), whoever holds the slot. */
  focus(on: boolean, ndcX: number, ndcY: number): void {
    this.focusOn = on
    if (on) {
      this.focusU = (ndcX + 1) / 2
      this.focusV = (1 - ndcY) / 2
    }
  }

  private applyFocus(dtFrame: number): void {
    const want = this.focusOn ? FOCUS_ZOOM : 1
    this.focusLevel += (want - this.focusLevel) * (1 - Math.exp(-dtFrame * FOCUS_RATE))
    if (want === 1 && this.focusLevel < 1.001) this.focusLevel = 1
    const cam = this.camera
    if (this.focusLevel === 1) {
      if (cam.view?.enabled) cam.clearViewOffset()
      return
    }
    // The full view is aspect × 1: three's `setViewOffset` writes `aspect = fullWidth / fullHeight`, and a 1 × 1 frame
    // left the aspect at 1 after release (owner 2026-12-07: "restoring back from zoom seems to skew the render").
    const a = cam.aspect
    const w = 1 / this.focusLevel
    cam.setViewOffset(a, 1, clamp01(this.focusU - w / 2, w) * a, clamp01(this.focusV - w / 2, w), w * a, w)
  }

  /** Once per rendered frame: places the camera. Returns the mount used. */
  update(dtFrame: number): CameraMount {
    this.holder.cameraMount(this.to, dtFrame)
    if (this.easeT < this.easeS) {
      this.easeT += dtFrame
      const k = smoothstep(Math.min(1, this.easeT / this.easeS))
      this.cur.position.lerpVectors(this.from.position, this.to.position, k)
      this.cur.target.lerpVectors(this.from.target, this.to.target, k)
      this.cur.up.lerpVectors(this.from.up, this.to.up, k).normalize()
    } else {
      this.cur.position.copy(this.to.position)
      this.cur.target.copy(this.to.target)
      this.cur.up.copy(this.to.up)
    }
    this.camera.position.copy(this.cur.position)
    this.camera.up.copy(this.cur.up)
    this.camera.lookAt(this.cur.target)
    this.applyFocus(dtFrame)
    return this.cur
  }
}
