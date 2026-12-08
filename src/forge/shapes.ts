/**
 * Forge F0: part shorthands for a session at the bench (`__forge.shapes`). The template kit's helpers as they are,
 * plus the two a rigged craft needs: a strut between two points (booms, shrouds, masts) and a flat n-gon fan (a sail
 * film seen from far: 4 sides = one quad).
 */
import { Euler, Quaternion, Vector3 } from 'three'
import type { Part, Vec3 } from '@/entities/types'
import { box, cyl, ext, glass, glow, lathe, nd, type Opts } from '@/entities/defs/templateKit'

/** A cylinder from `a` to `b`, `dia` m across. Its base sits on `a`; rot turns the unit +y axis onto b − a. */
export function strut(name: string, a: Vec3, b: Vec3, dia: number, slot: string, segments: 6 | 8 | 12 | 20 = 6, o: Opts = {}): Part {
  const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const len = d.length()
  if (!(len > 0)) throw new Error(`strut '${name}': a and b are the same point`)
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize())
  const e = new Euler().setFromQuaternion(q, 'XYZ')
  const r = (x: number) => Math.round(x * 1e6) / 1e6
  return { name, prim: { kind: 'cylinder', segments }, at: [...a], size: [dia, len, dia], rot: [r(e.x), r(e.y), r(e.z)], slot, collide: false, ...o }
}

/** A flat regular n-gon in the xz plane, `across` m corner to corner, centred on `at` (a ring with no hole, no lift). */
export const fan = (name: string, sides: number, at: Vec3, across: number, slot: string, o: Opts = {}): Part => ({
  name,
  prim: { kind: 'ring', sides, inner: 0, outer: 0.5 },
  at,
  size: [across, 1, across],
  slot,
  collide: false,
  ...o,
})

export const shapes = { box, cyl, ext, lathe, strut, fan, nd, glow, glass }
