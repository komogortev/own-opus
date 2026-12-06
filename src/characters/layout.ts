/**
 * Where a body's profiled parts sit (figures v2): one list per look, the same for the crowd and the player.
 * Body coordinates: metres on the 1.8 m body, from the feet, facing −Z; x and z scale with the look's girth, y with its
 * height (a caller scales by (width, height, width) and nothing else). A part may hang from a joint (hip, knee,
 * shoulder): the pose turns it about that joint's x axis each frame (`pose.ts`), so a leg swings and a sitter's shins
 * drop. Proportions `[proposal 2026-12-04]`, after the reference's low-poly people; owner's eye pending.
 */
import { paint } from '@/render/palette'
import type { CharacterLook, HairStyle } from './generate'
import { PART, TORSO_DEPTH, torsoFrontZ, type PartKind } from './shapes'

export const HEAD_Y = 1.67
/** The skull's half-sizes (x, y, z) in metres before the look's head scale. */
const SKULL = [0.134, 0.152, 0.14] as const

/** Joints, by name: where they sit on the body and which joint they hang from (its turn carries them along). */
export const JOINTS = {
  hipL: { x: -0.085, y: 0.88, z: 0, parent: null },
  hipR: { x: 0.085, y: 0.88, z: 0, parent: null },
  kneeL: { x: -0.085, y: 0.48, z: 0, parent: 'hipL' },
  kneeR: { x: 0.085, y: 0.48, z: 0, parent: 'hipR' },
  shL: { x: -0.2, y: 1.44, z: 0, parent: null },
  shR: { x: 0.2, y: 1.44, z: 0, parent: null },
} as const
export type Joint = keyof typeof JOINTS
/** In parent-first order, so a walk down the list can build each joint's transform on its parent's. */
export const JOINT_ORDER: readonly Joint[] = ['hipL', 'hipR', 'kneeL', 'kneeR', 'shL', 'shR']

/** One placed part: kind, colour, centre, scale (before the look), tipped about x by `tilt` and about z by `roll`. */
export interface PartPlacement {
  part: PartKind
  color: number
  x: number
  y: number
  z: number
  sx: number
  sy: number
  sz: number
  tilt: number
  roll: number
  joint?: Joint
}

/** Hair on the head: the cap's scale over the skull, how far back it tips (clear of the brow) and how low it sits. */
export const HAIR: Record<Exclude<HairStyle, 'bald'>, { s: readonly [number, number, number]; tilt: number; drop: number }> = {
  crop: { s: [1.02, 0.95, 1.03], tilt: 0.8, drop: 0.0 },
  short: { s: [1.07, 1.02, 1.08], tilt: 0.72, drop: 0.0 },
  full: { s: [1.18, 1.15, 1.16], tilt: 0.68, drop: 0.0 },
  long: { s: [1.12, 1.08, 1.12], tilt: 0.66, drop: 0.0 },
}

/** Most instances of one kind a single body can need (the crowd sizes its instanced buffers from this). */
export const MAX_PER_BODY: Readonly<Record<PartKind, number>> = {
  [PART.torso]: 1,
  [PART.pelvis]: 1,
  [PART.limb]: 7,
  [PART.flare]: 5,
  [PART.head]: 1,
  [PART.hair]: 1,
  [PART.hand]: 2,
  [PART.shoe]: 2,
  [PART.crown]: 2,
  [PART.brim]: 1,
  [PART.box]: 10,
}

export function bodyParts(look: CharacterLook): PartPlacement[] {
  const { width, height, outfit } = look
  const out: PartPlacement[] = []
  const put = (part: PartKind, color: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, joint?: Joint, tilt = 0, roll = 0) =>
    out.push({ part, color, x, y, z, sx, sy, sz, tilt, roll, joint })
  // A limb hangs from (x, top) down to `bottom`, radius `r`; under a joint its position is still in body coordinates.
  const limb = (part: PartKind, color: number, x: number, top: number, bottom: number, r: number, joint?: Joint, roll = 0, z = 0) =>
    put(part, color, x, top, z, r, top - bottom, r, joint, 0, roll)
  // A head keeps its shape on any build: girth cancelled, size following the height only gently (children's heads big).
  const k = Math.sqrt(height) * (1 + (width - 1) * 0.15) * (height < 0.8 ? 1.12 : 1)
  const onHead = (part: PartKind, color: number, x: number, y: number, z: number, s: readonly [number, number, number], tilt = 0) =>
    put(part, color, (x * k) / width, HEAD_Y + (y * k) / height, (z * k) / width, (s[0] * k) / width, (s[1] * k) / height, (s[2] * k) / width, undefined, tilt)

  const shorts = outfit.legCut === 'shorts'
  const bareLegs = shorts ? look.skin : outfit.legs
  const sleeveColor = outfit.torso
  // Legs: thigh from the hip, shin from the knee, the shoe on the shin; shorts flare over the thigh.
  for (const [side, hip, knee] of [[-1, 'hipL', 'kneeL'], [1, 'hipR', 'kneeR']] as const) {
    const x = side * 0.085
    limb(PART.limb, bareLegs, x, 0.9, 0.47, 0.072, hip)
    limb(PART.limb, bareLegs, x, 0.5, 0.07, 0.058, knee)
    put(PART.shoe, look.shoe, x, 0.045, -0.035, 0.062, 0.042, 0.125, knee)
    if (shorts) limb(PART.flare, outfit.legs, x, 0.86, 0.64, 0.082, hip)
  }
  put(PART.pelvis, outfit.legs, 0, 0, 0, 1, 1, TORSO_DEPTH)
  // Torso, and a long garment's skirt (the lab coat) from the waist to its hem.
  put(PART.torso, outfit.torso, 0, 0, 0, 1, 1, TORSO_DEPTH)
  if (outfit.hem < 0.6) limb(PART.flare, outfit.torso, 0, 0.98, outfit.hem, 0.152)
  for (const p of outfit.patches) put(PART.box, p.color, ...p.at, ...p.size)
  // Arms: hang from the shoulder a little away from the body; a short sleeve's cuff, or the sleeve down to the wrist.
  for (const [side, sh] of [[-1, 'shL'], [1, 'shR']] as const) {
    const roll = side * 0.09
    const x = side * 0.2
    limb(PART.limb, outfit.sleeve === 'long' ? sleeveColor : look.skin, x, 1.46, 0.86, 0.05, sh, roll)
    if (outfit.sleeve === 'short') limb(PART.flare, sleeveColor, x, 1.47, 1.27, 0.06, sh, roll)
    else limb(PART.flare, sleeveColor, x + side * 0.05, 0.93, 0.87, 0.042, sh, roll)
    put(PART.hand, look.skin, x + side * 0.055, 0.8, 0, 0.042, 0.052, 0.042, sh)
  }
  // Neck and head; the face is small dark geometry on the head's front face (eyes, brows), cheeks optional.
  limb(PART.limb, look.skin, 0, 1.6, 1.49, 0.056)
  onHead(PART.head, look.skin, 0, 0, 0, SKULL)
  const face = -SKULL[2] * Math.cos(Math.PI / 7) - 0.004
  const eye = paint('figure.eye')
  const brow = look.hairStyle === 'bald' ? eye : look.hairColor
  for (const side of [-1, 1]) {
    onHead(PART.box, eye, side * 0.042, 0.005, face, [0.016, 0.026, 0.012])
    onHead(PART.box, brow, side * 0.045, 0.045, face - 0.002, [0.04, 0.011, 0.012])
    if (look.blush) onHead(PART.box, paint('figure.blush'), side * 0.05, -0.035, face + 0.004, [0.026, 0.016, 0.01])
  }
  if (look.hairStyle !== 'bald') {
    const h = HAIR[look.hairStyle]
    onHead(PART.hair, look.hairColor, 0, 0.01 - h.drop, 0.01, [SKULL[0] * h.s[0], SKULL[1] * h.s[1], SKULL[2] * h.s[2]], h.tilt)
    if (look.hairStyle === 'long') onHead(PART.box, look.hairColor, 0, -0.14, 0.085, [0.23, 0.26, 0.07])
  }
  const hat = look.hat
  if (hat) {
    // The crown seats a little below the top of the skull; the band is a short, slightly wider crown round its foot.
    const seat = SKULL[1] * 0.42
    const r = SKULL[0] * hat.fit
    onHead(PART.crown, hat.crown, 0, seat, 0.004, [r, hat.height, r * 1.05])
    if (hat.band !== undefined) onHead(PART.crown, hat.band, 0, seat - 0.002, 0.004, [r * 1.02, hat.height * 0.32, r * 1.07])
    if (hat.brim !== undefined) onHead(PART.brim, hat.brim, 0, seat + 0.006, 0.004, [r, 0.3, r * 1.05])
    if (hat.peak !== undefined) onHead(PART.box, hat.peak, 0, seat - 0.006, -r - 0.045, [0.17, 0.014, 0.1], -0.12)
  }
  return out
}

/** Every joint, in body coordinates, for a look: the pivots the pose turns about (scaled by the look). */
export function jointPivot(j: Joint, width: number, height: number): readonly [number, number, number] {
  const p = JOINTS[j]
  return [p.x * width, p.y * height, p.z * width]
}

export { torsoFrontZ }
