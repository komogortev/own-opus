/**
 * The shape kit's builders (owner 2026-12-04: one shape kit for people and props). Each `KitPrimitive` becomes a
 * faceted geometry: non-indexed, zero-area triangles dropped, uv dropped (no textures), one face normal on all three
 * corners of every triangle (flat shading under the toon ramp, ART-PROFILE P4). Props reach it through their
 * `EntityDef` parts (`world.ts`); figures build their part kinds from it (`characters/shapes.ts`).
 */
import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry, Shape, Vector2, Vector3 } from 'three'
import type { KitPrimitive } from './types'

/** The same geometry with flat normals (see the header). Disposes its input. */
export function facet(geo: BufferGeometry): BufferGeometry {
  const flat = geo.index ? geo.toNonIndexed() : geo
  const pos = flat.getAttribute('position')
  const keep: number[] = []
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i)
    b.fromBufferAttribute(pos, i + 1)
    c.fromBufferAttribute(pos, i + 2)
    if (c.sub(b).cross(a.sub(b)).lengthSq() < 1e-12) continue
    for (let k = 0; k < 3; k++) keep.push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k))
  }
  const out = new BufferGeometry()
  out.setAttribute('position', new Float32BufferAttribute(keep, 3))
  out.computeVertexNormals()
  out.computeBoundingBox()
  out.computeBoundingSphere()
  if (geo !== flat) flat.dispose()
  geo.dispose()
  return out
}

/** Points of a cap's profile, rim first and the pole last (`rings` steps of polar angle from `cover` up to 0 on the
 * r = 0.5 sphere): the outward winding. A lathe profile winds outward when it runs this way, base to top. */
export function capProfile(rings: number, cover: number): [number, number][] {
  const pts: [number, number][] = []
  for (let i = rings; i >= 0; i--) {
    const t = (cover * i) / rings
    pts.push([0.5 * Math.sin(t), 0.5 + 0.5 * Math.cos(t)])
  }
  return pts
}

const turn = (profile: readonly (readonly [number, number])[], sides: number) =>
  facet(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), sides))

/** A fresh faceted geometry for `p` (each owner disposes its own). */
export function kitGeometry(p: KitPrimitive): BufferGeometry {
  switch (p.kind) {
    case 'lathe':
      return turn(p.profile, p.sides)
    case 'ring':
      return turn([[p.inner, p.lift ?? 0], [p.outer, 0]], p.sides)
    case 'cap':
      return turn(capProfile(p.rings, p.cover), p.sides)
    case 'extrude': {
      const shape = new Shape(p.outline.map(([x, y]) => new Vector2(x, y)))
      return facet(new ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, steps: 1 }).translate(0, 0, -0.5))
    }
  }
}

/** A cache key: kit shapes with the same data share one geometry. */
export function kitKey(p: KitPrimitive): string {
  switch (p.kind) {
    case 'lathe':
      return `lathe:${p.sides}:${p.profile.map((q) => q.join(',')).join(';')}`
    case 'ring':
      return `ring:${p.sides}:${p.inner}:${p.outer}:${p.lift ?? 0}`
    case 'cap':
      return `cap:${p.sides}:${p.rings}:${p.cover}`
    case 'extrude':
      return `extrude:${p.outline.map((q) => q.join(',')).join(';')}`
  }
}

/** Triangles in a geometry. */
export function triangleCount(geo: BufferGeometry): number {
  return (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3
}

/** Flat shading: non-indexed, and every triangle's three normals are its face normal. */
export function isFaceted(geo: BufferGeometry): boolean {
  const pos = geo.getAttribute('position')
  const nor = geo.getAttribute('normal')
  if (geo.index || !nor) return false
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  const n = new Vector3()
  const f = new Vector3()
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i)
    b.fromBufferAttribute(pos, i + 1)
    c.fromBufferAttribute(pos, i + 2)
    f.subVectors(c, b).cross(a.sub(b)).normalize()
    for (let k = 0; k < 3; k++) if (n.fromBufferAttribute(nor, i + k).distanceTo(f) > 1e-4) return false
  }
  return true
}
