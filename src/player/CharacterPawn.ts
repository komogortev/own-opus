/**
 * The character pawn: the body the player possesses on foot (ENTITIES §2 `Pawn`), the default
 * holder of the camera rig's one slot. It wraps a KCC walker (any level: the station interior
 * today) and a THIRD-PERSON chase camera with the calibrated numbers (`FEEL.footCameraDistance`,
 * look sensitivity, run multiplier).
 *
 * Indoors the chase camera would sit behind walls in a corridor: `probe` casts from the look-at
 * point toward the camera seat and the camera pulls in to the first hit (minus a margin).
 *
 * First-person: an OPEN owner question (HANDOFF Q7). The seam is `view`: a 'first' mount at eye
 * height (≈ 1.7 m above the feet, along the heading) goes in `cameraMount` beside 'third'; nothing
 * else in the rig changes.
 */
import { Vector3 } from 'three'
import { FEEL } from '@/universe/feel'
import type { KccWalker } from './KccWalker'
import type { CameraMount, RigInput, Slottable } from './CameraRig'

/** The body is gone with the camera this close to the look-at point, and whole from the second distance on, m (playtest B3) `[proposal]`. */
export const BODY_HIDDEN_M = 0.4
export const BODY_WHOLE_M = 0.8

export type CharacterView = 'third' // | 'first' — owner question, not built

/** Distance from `from` along unit `dir` to the first obstacle, capped at `max`. */
export type CameraProbe = (from: Vector3, dir: Vector3, max: number) => number

export class CharacterPawn implements Slottable {
  readonly slotId = 'character'
  readonly view: CharacterView = 'third'
  /** Chase distance behind the body, m (calibration cam.dist ≈ 4 m to the look-at point). */
  cameraDistance: number = FEEL.footCameraDistance
  /** Camera pitch above the heading, rad. */
  cameraPitch = 0.3
  /** Mouse drag → turn and pitch, rad per pixel. */
  lookPerPx: number = FEEL.lookRadPerPx
  /** Shift on foot: jog × this (OWNER QUESTION char.sprint, left at the current value). */
  runBoost: number = FEEL.runBoost
  /** Camera distance the last probe allowed, m (HUD). */
  cameraClear = 0
  /** How solid his own body is drawn, 0..1: it fades as the camera closes on it. */
  bodyOpacity = 1

  private readonly camPos = new Vector3()
  private readonly camTarget = new Vector3()
  private snap = true
  private readonly desired = new Vector3()
  private readonly target = new Vector3()
  private readonly dir = new Vector3()

  constructor(
    readonly walker: KccWalker,
    private readonly probe?: CameraProbe,
  ) {
    walker.stopOnRelease = true // his body reads only his input: it stops when the keys are released
  }

  applyInput(input: RigInput, dt: number): void {
    this.walker.step(dt, { forward: input.forward, right: input.right, jump: input.jump, boost: input.run ? this.runBoost : 1 })
  }

  look(dx: number, dy: number): void {
    this.walker.turn(-dx * this.lookPerPx)
    this.cameraPitch = Math.max(-0.6, Math.min(1.3, this.cameraPitch + dy * this.lookPerPx))
  }

  zoom(deltaY: number): void {
    this.cameraDistance = Math.max(1.5, Math.min(20, this.cameraDistance * Math.exp(deltaY * 0.001)))
  }

  /** Next mount snaps instead of smoothing (after a teleport). */
  snapCamera(): void {
    this.snap = true
  }

  cameraMount(out: CameraMount, dtFrame: number): CameraMount {
    const w = this.walker
    this.target.copy(w.position).addScaledVector(w.up, 0.8)
    // Seat: behind and above the body, in the body's frame.
    this.dir
      .copy(w.heading)
      .multiplyScalar(-Math.cos(this.cameraPitch))
      .addScaledVector(w.up, Math.sin(this.cameraPitch))
      .normalize()
    let dist = this.cameraDistance
    if (this.probe) {
      const margin = 0.3
      dist = Math.max(0.4, Math.min(dist, this.probe(this.target, this.dir, dist + margin) - margin))
    }
    this.cameraClear = dist
    this.desired.copy(this.target).addScaledVector(this.dir, dist)
    const k = this.snap ? 1 : 1 - Math.exp(-dtFrame * 12)
    this.snap = false
    this.camPos.lerp(this.desired, k)
    this.camTarget.lerp(this.target, k)
    // The smoothing must never drag the camera through the wall the probe stopped it at.
    if (this.probe) {
      const toCam = this.dir.copy(this.camPos).sub(this.camTarget)
      const d = toCam.length()
      if (d > 1e-6) {
        toCam.divideScalar(d)
        const free = this.probe(this.camTarget, toCam, d + 0.3) - 0.3
        if (free < d) this.camPos.copy(this.camTarget).addScaledVector(toCam, Math.max(0.4, free))
      }
    }
    const near = this.camPos.distanceTo(this.camTarget)
    this.bodyOpacity = Math.min(1, Math.max(0, (near - BODY_HIDDEN_M) / (BODY_WHOLE_M - BODY_HIDDEN_M)))
    if (this.bodyOpacity < 1e-4) this.bodyOpacity = 0 // the pulled-in seat is 0.4 up to rounding
    out.position.copy(this.camPos)
    out.target.copy(this.camTarget)
    out.up.copy(w.up)
    return out
  }
}
