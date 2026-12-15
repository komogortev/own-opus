/**
 * Clearance between a berthed vessel and the station along a port's axis (owner 2026-12-08: "the iris should connect to
 * dock"): both sides are sampled over their triangles (0.25 m spacing) and binned on a 0.25 m grid across the axis;
 * in each shared cell the vessel's nearest sample must stand outside the station's farthest. Facing surfaces along
 * one axis make this exact up to the sampling, where vertex checks miss a big hull face between its corners.
 */
import { Box3, Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { partGeometry } from '@/entities/mountAsset'
import type { EntityDef, Part, Placement } from '@/entities/types'
import type { DockPort } from '@/universe/dockingContract'

const STEP = 0.25

/** Points over every triangle of `parts`, each through `m`. */
export function sampleParts(parts: readonly Part[], m: Matrix4, step = STEP): Vector3[] {
  const out: Vector3[] = []
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  for (const p of parts) {
    const g = partGeometry(p)
    const pos = g.getAttribute('position')
    for (let i = 0; i + 2 < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i).applyMatrix4(m)
      b.fromBufferAttribute(pos, i + 1).applyMatrix4(m)
      c.fromBufferAttribute(pos, i + 2).applyMatrix4(m)
      const n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / step))
      for (let u = 0; u <= n; u++)
        for (let v = 0; u + v <= n; v++) {
          const w = n - u - v
          out.push(new Vector3().addScaledVector(a, u / n).addScaledVector(b, v / n).addScaledVector(c, w / n))
        }
    }
    g.dispose()
  }
  return out
}

/** Smallest (vessel − station) axial gap over shared cells, m (negative = overlap), and the cell it is in. */
export function heightClear(
  port: DockPort,
  pose: { position: readonly number[]; quaternion: readonly number[] },
  vessel: readonly Part[],
  station: readonly Placement[],
  defs: readonly EntityDef[],
): { clear: number; where: string } {
  const axis = new Vector3(...(port.marker.axis as [number, number, number]))
  const face = new Vector3(...(port.marker.position as [number, number, number]))
  const u = new Vector3(0, 1, 0)
  const v = new Vector3().crossVectors(axis, u).normalize()
  const cell = (p: Vector3) => {
    const d = p.clone().sub(face)
    return `${Math.round(d.dot(v) / STEP)},${Math.round(d.dot(u) / STEP)}`
  }
  const near = new Map<string, number>()
  const vm = new Matrix4().compose(new Vector3(...(pose.position as [number, number, number])), new Quaternion(...(pose.quaternion as [number, number, number, number])), new Vector3(1, 1, 1))
  const reach = new Box3()
  for (const p of sampleParts(vessel, vm)) {
    reach.expandByPoint(p)
    const k = cell(p)
    const ax = p.clone().sub(face).dot(axis)
    if (ax < (near.get(k) ?? Infinity)) near.set(k, ax)
  }
  reach.expandByPoint(reach.getCenter(new Vector3()).addScaledVector(axis, -50)) // and inward, where the station is
  const byDef = new Map(defs.map((d) => [d.def, d]))
  let clear = Infinity
  let where = ''
  for (const pl of station) {
    const m = new Matrix4().compose(new Vector3(...pl.at), new Quaternion().setFromEuler(new Euler(0, pl.yaw ?? 0, 0)), new Vector3(1, 1, 1))
    for (const part of byDef.get(pl.def)!.parts) {
      // only parts whose box reaches the vessel's footprint across the axis are sampled (the ring is hundreds of m)
      const g = partGeometry(part)
      g.computeBoundingBox()
      const box = g.boundingBox!.clone().applyMatrix4(m)
      g.dispose()
      if (!box.intersectsBox(reach)) continue
      for (const p of sampleParts([part], m)) {
        const n = near.get(cell(p))
        if (n === undefined) continue
        const gap = n - p.clone().sub(face).dot(axis)
        if (gap < clear) (clear = gap), (where = `${pl.id}:${part.name}`)
      }
    }
  }
  return { clear, where }
}
