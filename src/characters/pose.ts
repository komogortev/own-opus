/**
 * The body's motion, computed in the render loop (no clips, 2026-11-30): a bob and a lean from the walk, and the
 * limbs' turns about their joints (`layout.ts` `JOINTS`). Legs swing opposite each other over two strides, the knee
 * folds while its leg is behind, arms swing against the legs; a sitter's thighs come level and the shins hang.
 * Angles are radians about the body's x axis; positive swings a hanging limb forward (toward −Z).
 */
import type { Joint } from './layout'

export const STRIDE = 0.75

export type JointAngles = Record<Joint, number>

/** The walk motion: a bob (fraction of the height) and a lean (radians about x, forward negative). */
export function walkPose(speed: number, distanceWalked: number): { bob: number; lean: number } {
  const moving = Math.min(1, speed / 1.2)
  const phase = (distanceWalked / STRIDE) * Math.PI
  return { bob: Math.abs(Math.sin(phase)) * 0.05 * moving, lean: -0.08 * moving + Math.sin(phase) * 0.02 * moving }
}

/** Leg swing at full pace, radians either side; arms swing this share of it. */
const LEG_SWING = 0.5
const ARM_SHARE = 0.75
/** A sitter: thighs forward to level, shins back down, hands resting forward on the lap. */
const SEATED: JointAngles = { hipL: 1.45, hipR: 1.45, kneeL: -1.45, kneeR: -1.45, shL: 0.35, shR: 0.35 }

/**
 * The joints' turns for a body at `speed` m/s that has walked `distanceWalked` m, sitting or not. Standing still is
 * all zeros (the idle stance: arms hang a little away from the body, which the layout's roll already gives).
 * Writes into `out` when given (the crowd reuses one object per frame).
 */
export function limbPose(speed: number, distanceWalked: number, seated = false, out?: JointAngles): JointAngles {
  const o = out ?? ({} as JointAngles)
  if (seated) return Object.assign(o, SEATED)
  const moving = Math.min(1, speed / 1.2)
  // A full cycle is two strides; the legs pass each other (swing 0) where the bob peaks (|sin| = 1).
  const swing = Math.cos((distanceWalked / STRIDE) * Math.PI) * LEG_SWING * moving
  o.hipL = swing
  o.hipR = -swing
  o.kneeL = Math.min(0, swing) * 0.9
  o.kneeR = Math.min(0, -swing) * 0.9
  o.shL = -swing * ARM_SHARE
  o.shR = swing * ARM_SHARE
  return o
}
