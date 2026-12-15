/**
 * PLAN S4 H4.5 / camera C5 (`docs/specs/camera-control.md` §10): him on the surface as a slot holder. The surface scene's
 * chase (pitch 0.35, `FEEL.footCameraDistance` behind, exp-10 smoothing, kept 0.6 m above the ground it looks over)
 * moved here out of `SurfaceLayer.syncVisuals` unchanged: the surface scene's camera has 0 differences against `main`
 * (`surfacePawn.fingerprint.test.ts`). As a `Slottable` the station's rig holds it when he steps out of the Tern.
 *
 * The mount is in the planet's body frame (planet-centred metres). A holder that draws in another frame (the station
 * scene) converts it. The spec's director does not exist yet (C0–C4 unbuilt): the pawn sits under the rig alone.
 */
import { CAMERA_GROUND_M, boomOverGround } from '@/universe/groundClamp'
import { Vector3 } from 'three'
import { FEEL } from '@/universe/feel'
import type { PlanetDescriptor } from '@/prefabs/planet/types'
import type { SphereWalker, WalkInput } from './SphereWalker'

const _gc = new Vector3()

/**
 * The rig's shapes (`player/CameraRig`: `CameraMount`, `RigInput`), restated: layers rank below player
 * (`architecture/importDirection.test.ts`). The pawn is a `Slottable` by shape; `modules/ternAshore.ts` holds it to that.
 */
export interface PawnMount {
  position: Vector3
  target: Vector3
  up: Vector3
}
export interface PawnInput {
  forward: number
  right: number
  jump: boolean
  run: boolean
}

export const makePawnMount = (): PawnMount => ({ position: new Vector3(), target: new Vector3(), up: new Vector3(0, 1, 0) })

/** The pitch the drag may reach, rad (the surface scene's clamp). */
export const SURFACE_PITCH_MIN = -0.2
export const SURFACE_PITCH_MAX = 1.4

export class SurfacePawn {
  readonly slotId = 'surface-pawn'
  /** Camera orbit around the body: pitch in radians (the yaw is his heading). */
  pitch = 0.35
  /** Chase distance behind the body, m (calibration: ≈ 4 m to the look-at point). */
  distance: number = FEEL.footCameraDistance
  /** Radians per pixel of look. */
  lookPerPx: number = FEEL.lookRadPerPx
  runBoost: number = FEEL.runBoost
  /** Fixed steps held waiting for full-detail ground under him (`ready`). */
  heldSteps = 0
  private readonly camPos = new Vector3()
  private readonly camTarget = new Vector3()
  private snap = true
  private readonly walk: WalkInput = { forward: 0, right: 0, jump: false, boost: 1 }

  constructor(
    readonly walker: SphereWalker,
    private readonly desc: PlanetDescriptor,
    /** Ground under him ready to stand on (the layer's `groundReady`); he is held until it is. */
    private readonly ready: () => boolean = () => true,
  ) {}

  /** The next mount jumps to the chase seat instead of easing to it. */
  snapCamera(): void {
    this.snap = true
  }

  /** One fixed step of his input (a slot holder's: the surface scene steps its walker itself). */
  applyInput(input: PawnInput, dt: number): void {
    const w = this.walk
    w.forward = input.forward
    w.right = input.right
    w.jump = input.jump
    w.boost = input.run ? this.runBoost : 1
    if (this.ready()) this.walker.step(dt, w)
    else this.heldSteps++
  }

  /** The surface scene's drag: yaw turns the body, pitch tilts the chase. */
  look(dx: number, dy: number): void {
    this.walker.turn(-dx * this.lookPerPx)
    this.pitch = Math.max(SURFACE_PITCH_MIN, Math.min(SURFACE_PITCH_MAX, this.pitch + dy * this.lookPerPx))
  }

  /** The chase's ground clamp (`boomOverGround`). Off = no clamp at all (a test's known positive). */
  groundCamera = true
  private readonly groundHeight = (p: Vector3) => p.length() - this.desc.surfaceRadiusAt(_gc.copy(p).normalize())

  /** No wheel zoom (owner 2026-12-05: zoom only by dialogue or cinematic direction). */
  zoom(): void {}

  /** The chase seat in the planet's body frame. */
  cameraMount(out: PawnMount, dtFrame: number): PawnMount {
    const w = this.walker
    const back = new Vector3().copy(w.heading).negate()
    const desired = new Vector3()
      .copy(w.position)
      .addScaledVector(back, Math.cos(this.pitch) * this.distance)
      .addScaledVector(w.up, Math.sin(this.pitch) * this.distance + 1.2)
    const target = new Vector3().copy(w.position).addScaledVector(w.up, 0.8)
    const k = this.snap ? 1 : 1 - Math.exp(-dtFrame * 10)
    this.snap = false
    this.camPos.lerp(desired, k)
    this.camTarget.lerp(target, k)
    if (k === 1) {
      this.camPos.copy(desired)
      this.camTarget.copy(target)
    }
    // Keep the camera above the ground it looks over: the boom from his head pulled in (owner 2026-12-14, "don't allow
    // camera to hop inside the sphere"; before, a radial lift: it kept the height but could stand beyond a rise)
    out.position.copy(this.camPos)
    if (this.groundCamera) boomOverGround(this.camTarget, this.camPos, this.groundHeight, CAMERA_GROUND_M, out.position)
    out.target.copy(this.camTarget)
    out.up.copy(w.up)
    return out
  }
}
