/**
 * Figures v2 (2026-12-04): the profiled shapes a person is built from, in code (no GLB, no textures), taken from the
 * entities' shape kit (lathe, ring, extrude, cap: `entities/kit.ts`). Few sides, so each reads faceted like the
 * reference's low-poly people; the kit makes every geometry flat-shaded (ART-PROFILE P4).
 * One geometry per part kind, shared by every body: the crowd instances each (one draw call per kind, whatever the
 * head count) and the player's figure draws the same set.
 *
 * Units: `torso` and `pelvis` are in metres on the 1.8 m body (from the feet, facing −Z). The other parts are unit
 * shapes that a placement scales: `limb` and `flare` hang from y = 0 down to y = −1 (the joint at the top), the head,
 * hair, hand and shoe are about radius 1 round their centre, the hat's crown stands from y = 0 to 1 on radius 1 and its
 * brim rings it from radius 1 out to 1.7.
 */
import type { BufferGeometry } from 'three'
import { kitGeometry, triangleCount } from '@/entities/kit'
import type { KitPrimitive } from '@/entities/types'

/** Part kinds, one shared geometry (and one instanced draw) each. */
export const PART = {
  torso: 0,
  pelvis: 1,
  limb: 2,
  flare: 3,
  head: 4,
  hair: 5,
  hand: 6,
  shoe: 7,
  crown: 8,
  brim: 9,
  box: 10,
} as const
export type PartKind = (typeof PART)[keyof typeof PART]
export const PART_NAMES = Object.keys(PART) as readonly (keyof typeof PART)[]
/** Kinds whose shape is open (a sleeve, a hem, a hair cap, a brim): drawn two-sided so their inside never vanishes. */
export const OPEN_PARTS: readonly PartKind[] = [PART.flare, PART.hair, PART.brim]

/** The torso's profile, [radius, y] in metres from the hem of the shirt up to the base of the neck. */
export const TORSO_PROFILE: readonly (readonly [r: number, y: number])[] = [
  [0, 0.84],
  [0.162, 0.85],
  [0.146, 1.06],
  [0.188, 1.38],
  [0.152, 1.49],
  [0.065, 1.54],
  [0, 1.545],
]
/** The torso is flattened front to back by this much (a chest, not a barrel). */
export const TORSO_DEPTH = 0.78
/** Odd side counts put a flat face (not a ridge) at the front, where the face marks and clothing patches sit. */
const TORSO_SIDES = 7

/** The torso's radius at height `y` (metres), read off the profile. */
export function torsoRadius(y: number): number {
  const p = TORSO_PROFILE
  for (let i = 1; i < p.length; i++)
    if (y <= p[i][1]) {
      const [r0, y0] = p[i - 1]
      const [r1, y1] = p[i]
      return y1 === y0 ? r1 : r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
    }
  return 0
}

/**
 * How far in front of the body's axis (−z, metres before the look's girth) the torso's front face is at height `y`:
 * the flat face of a 7-sided turn sits at cos(π/7) of the radius, then the depth squash.
 */
export function torsoFrontZ(y: number): number {
  return -torsoRadius(y) * Math.cos(Math.PI / TORSO_SIDES) * TORSO_DEPTH
}

/**
 * Each part kind as a shape from the kit (`entities/kit.ts`, owner 2026-12-04: one shape kit for people and props),
 * with a fit that moves the kit's unit cell into the part's units above (`fit`: translate y, then scale, then turn
 * about y). The data is the shape; the kit turns it into faceted geometry.
 */
export const PART_SHAPES: Readonly<Record<PartKind, { prim: KitPrimitive; fit?: { y?: number; scale?: number; yaw?: number } }>> = {
  [PART.torso]: { prim: { kind: 'lathe', sides: TORSO_SIDES, profile: TORSO_PROFILE } },
  // caps that sit inside another part (the pelvis's top in the torso, a limb's top in its joint, the crown's
  // underside on the skull) are left off: triangles nobody sees
  [PART.pelvis]: { prim: { kind: 'lathe', sides: TORSO_SIDES, profile: [[0, 0.72], [0.15, 0.8], [0.152, 0.93]] } },
  [PART.limb]: { prim: { kind: 'lathe', sides: 6, profile: [[0, -1], [0.8, -1], [1, 0]] } },
  [PART.flare]: { prim: { kind: 'lathe', sides: 7, profile: [[1.3, -1], [1, 0]] } },
  [PART.head]: { prim: { kind: 'lathe', sides: 7, profile: [[0, -1], [0.5, -0.93], [0.84, -0.58], [1, -0.05], [0.96, 0.45], [0.62, 0.86], [0, 1]] } },
  // a dome of radius 1.1 round the skull's centre, down to a little below its equator
  [PART.hair]: { prim: { kind: 'cap', sides: 7, rings: 4, cover: 1.87 }, fit: { y: -0.5, scale: 2.2 } },
  // a whole faceted ball of radius 1 (a fist)
  [PART.hand]: { prim: { kind: 'cap', sides: 5, rings: 3, cover: Math.PI }, fit: { y: -0.5, scale: 2 } },
  // a side outline from heel (x −0.5) to toe (x 0.5), extruded across the foot, turned so the toe points forward (−z)
  [PART.shoe]: { prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.5, 0.35], [0.3, 0.75], [-0.2, 0.9], [-0.5, 0.85]] }, fit: { y: -0.5, scale: 2, yaw: Math.PI / 2 } },
  [PART.crown]: { prim: { kind: 'lathe', sides: 7, profile: [[1, 0], [0.92, 0.85], [0.6, 1], [0, 1.02]] } },
  // one drooping ring, from radius 1 at the seat out to 1.7, 12 % lower
  [PART.brim]: { prim: { kind: 'ring', sides: 9, inner: 1, outer: 1.7, lift: 0.12 }, fit: { y: -0.12 } },
  [PART.box]: { prim: { kind: 'extrude', outline: [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] } },
}

/** One geometry per `PART`, in its order, from the kit. Every call makes fresh geometries (each owner disposes its own). */
export function partGeometries(): BufferGeometry[] {
  return PART_NAMES.map((_, k) => {
    const { prim, fit } = PART_SHAPES[k as PartKind]
    const g = kitGeometry(prim)
    if (fit?.y) g.translate(0, fit.y, 0)
    if (fit?.scale) g.scale(fit.scale, fit.scale, fit.scale)
    if (fit?.yaw) g.rotateY(fit.yaw)
    g.computeBoundingBox()
    g.computeBoundingSphere()
    return g
  })
}

/** Triangles in a geometry. */
export const triangles = triangleCount
