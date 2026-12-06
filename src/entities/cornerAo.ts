/**
 * Baked corner AO (slice asset-t2, fidelity ladder T2): how shut in each corner of each part of an entity is, from the
 * entity's own parts and the floor it stands on, computed once at build. The prop look's shader
 * (`render/propLook.ts`, `ao`) darkens the region near an occluded corner (and the strip between two) in hard steps.
 *
 * Contract (agent-conduct R8):
 * - `bakeCornerAo(parts, o)` returns 8 values per part (`out[8 * i + k]`), each `1`, `o.keep[0]` (partly shut) or
 *   `o.keep[1]` (shut). Corner `k` of the unit primitive is `x * 4 + y * 2 + z`, the bits `x = (u.x > 0)`,
 *   `y = (u.y > 0.5)`, `z = (u.z > 0)` of its unit-space position `u` (x, z in ±0.5, y in 0..1: `EntityWorld`'s unit).
 * - A corner is probed at 7 points `o.probe` m out from it, along every non-empty combination of its three outward
 *   axes. A probe is shut when it lies inside another part's unit box (cylinders and cones count as their box) or, with
 *   `o.floor`, below the entity's y = 0. Occluders are the opaque parts at least `o.probe / 2` thick on every axis:
 *   bolts and trims do not shade their neighbours. 3 or more of 7 shut → `keep[1]`; 1 or 2 → `keep[0]`; none → 1.
 * - Parts are taken in their rest pose (`at`, `rot`, `size`); a part that moves later keeps its rest values.
 */
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'

export interface CornerAoPart {
  at: readonly [number, number, number]
  size: readonly [number, number, number]
  rot?: readonly [number, number, number]
  /** Opaque: may shade others (glass never does). */
  opaque: boolean
}

export interface CornerAoOptions {
  /** Probe distance from the corner, m. */
  probe: number
  /** Light kept: [partly shut, shut]. */
  keep: readonly [number, number]
  /** The entity stands on a floor at its y = 0. */
  floor: boolean
}

export const cornerIndex = (x: number, y: number, z: number): number => x * 4 + y * 2 + z

export function bakeCornerAo(parts: readonly CornerAoPart[], o: CornerAoOptions): Float32Array {
  const local = parts.map((p) => {
    const q = new Quaternion().setFromEuler(new Euler(...(p.rot ?? [0, 0, 0])))
    return new Matrix4().compose(new Vector3(...p.at), q, new Vector3(...p.size))
  })
  const inv = local.map((m) => m.clone().invert())
  const occluder = parts.map((p) => p.opaque && Math.min(...p.size) >= o.probe / 2)
  const out = new Float32Array(parts.length * 8).fill(1)
  const corner = new Vector3()
  const probe = new Vector3()
  const q = new Vector3()
  const axes = [new Vector3(), new Vector3(), new Vector3()] as const
  const shut = (self: number): boolean => {
    if (o.floor && probe.y < -1e-6) return true
    for (let j = 0; j < parts.length; j++) {
      if (j === self || !occluder[j]) continue
      q.copy(probe).applyMatrix4(inv[j]!)
      if (Math.abs(q.x) <= 0.5 && q.y >= 0 && q.y <= 1 && Math.abs(q.z) <= 0.5) return true
    }
    return false
  }
  for (let i = 0; i < parts.length; i++) {
    const m = local[i]!
    m.extractBasis(axes[0], axes[1], axes[2])
    for (const a of axes) a.normalize()
    for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++) {
      corner.set(x - 0.5, y, z - 0.5).applyMatrix4(m)
      const s = [x ? 1 : -1, y ? 1 : -1, z ? 1 : -1]
      let n = 0
      for (let combo = 1; combo < 8; combo++) {
        probe.copy(corner)
        for (let k = 0; k < 3; k++) if (combo & (1 << k)) probe.addScaledVector(axes[k]!, s[k]! * o.probe)
        if (shut(i)) n++
      }
      out[i * 8 + cornerIndex(x, y, z)] = n >= 3 ? o.keep[1] : n >= 1 ? o.keep[0] : 1
    }
  }
  return out
}
