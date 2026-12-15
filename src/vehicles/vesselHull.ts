/**
 * PLAN S4 H4.4: a vessel's hull as the points of its convex hull, in its own frame (the mount group's local metres).
 * Every shown mesh vertex under the group (the def's baked draw, its live parts as posed when read; hidden subtrees such
 * as stowed boards left out), thinned to at most
 * `maxPoints`; Rapier builds the convex hull from them. Lines are left out (no volume).
 */
import { Box3, Matrix4, Mesh, Vector3, type Object3D } from 'three'
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js'

export interface HullPoints {
  /** x, y, z per point, group-local metres. */
  points: Float32Array
  /** The points' bounds, group-local. */
  box: Box3
  /** The farthest point from the group's origin, m (her bounding radius). */
  radius: number
}

export function hullPoints(group: Object3D, maxPoints = 200_000): HullPoints {
  group.updateMatrixWorld(true)
  const toLocal = new Matrix4().copy(group.matrixWorld).invert()
  const m = new Matrix4()
  const all: number[] = []
  const v = new Vector3()
  group.traverseVisible((o) => {
    if (!(o instanceof Mesh)) return
    const pos = o.geometry.getAttribute('position')
    if (!pos) return
    m.multiplyMatrices(toLocal, o.matrixWorld)
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m)
      all.push(v.x, v.y, v.z)
    }
  })
  const n = all.length / 3
  const stride = Math.max(1, Math.ceil(n / maxPoints))
  const out: number[] = []
  const box = new Box3()
  let radius = 0
  for (let i = 0; i < n; i++) {
    v.set(all[i * 3], all[i * 3 + 1], all[i * 3 + 2])
    box.expandByPoint(v) // the bounds and radius from every vertex; the hull from the thinned set plus the extremes
    radius = Math.max(radius, v.length())
    if (i % stride === 0) out.push(v.x, v.y, v.z)
  }
  // the bounds' corners are not hull points, but each face's extreme vertex is: keep the 6 extremes exactly
  for (let axis = 0; axis < 3; axis++) {
    let lo = 0
    let hi = 0
    for (let i = 1; i < n; i++) {
      if (all[i * 3 + axis] < all[lo * 3 + axis]) lo = i
      if (all[i * 3 + axis] > all[hi * 3 + axis]) hi = i
    }
    out.push(all[lo * 3], all[lo * 3 + 1], all[lo * 3 + 2], all[hi * 3], all[hi * 3 + 1], all[hi * 3 + 2])
  }
  // only the convex hull's own vertices: what contact can touch, and few enough for a per-step keel (review of H4.4)
  const pts: Vector3[] = []
  for (let i = 0; i < out.length; i += 3) pts.push(new Vector3(out[i], out[i + 1], out[i + 2]))
  const ch = new ConvexHull().setFromPoints(pts)
  const seen = new Set<Vector3>()
  const verts: number[] = []
  for (const face of ch.faces) {
    let e = face.edge
    do {
      const pt = e.head().point
      if (!seen.has(pt)) (seen.add(pt), verts.push(pt.x, pt.y, pt.z))
      e = e.next
    } while (e !== face.edge)
  }
  return { points: new Float32Array(verts), box, radius }
}
