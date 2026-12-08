/**
 * Declared one-shot poses (owner L69b/L72, 2026-12-06; the L66 bridge's "one-shot pose" behaviour): a set of parts
 * that move together between named poses, each pose a list of per-part rotations. Three-free and Forge-free on
 * purpose, so it can move to `src/entities` unchanged: plain arrays in, plain arrays out.
 *
 * A part in a set either turns about its own `at` (a root: the mast finger's base on the roof) or hangs on a parent
 * (`parent`: the finger's tip on its base). A hung part's `at` is recomputed every frame as its parent's far end,
 * `parent.at + R(parent.rot) · (0, parent.size.y, 0)` (the unit cell runs y 0..1), so the knuckle never opens while
 * the rotations are interpolated. Rotations are Euler XYZ, as `partLocal` composes them.
 */
export type V3 = [number, number, number]

/** A pose set as data on the asset (`NAME_POSES`). */
export interface PoseSet {
  name: string
  /** Seconds a change between two poses takes. */
  seconds: number
  /** The moving parts, parents before the parts that hang on them. */
  parts: { part: string; parent?: string }[]
  /** Named poses: one rotation per entry of `parts`, in that order. The first pose is the def's own (rest) pose. */
  poses: Record<string, V3[]>
}

/** The fields of a part a pose reads (an `EntityDef` part has them). */
export interface PosedPart {
  name: string
  at: readonly number[]
  size: readonly number[]
  rot?: readonly number[]
}

/** The far end of a segment: at + R(rot) · (0, length, 0), with R = Rx · Ry · Rz (Euler XYZ). */
export function segmentEnd(at: readonly number[], rot: readonly number[], length: number): V3 {
  const [a, b, c] = rot
  // R · (0, L, 0) = L × the matrix's second column
  const sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), sc = Math.sin(c), cc = Math.cos(c)
  const col = [-cb * sc, ca * cc - sa * sb * sc, sa * cc + ca * sb * sc]
  return [at[0] + length * col[0], at[1] + length * col[1], at[2] + length * col[2]]
}

/** A pose set's problems against a def's parts: an empty list when it is well formed. */
export function poseProblems(set: PoseSet, parts: readonly PosedPart[]): string[] {
  const out: string[] = []
  const names = Object.keys(set.poses)
  if (!set.name) out.push('a pose set has no name')
  if (names.length < 2) out.push(`pose set '${set.name}': fewer than two poses`)
  if (!(set.seconds > 0)) out.push(`pose set '${set.name}': seconds ${set.seconds}`)
  const byName = new Map(parts.map((p) => [p.name, p]))
  const seen = new Set<string>()
  for (const e of set.parts) {
    if (!byName.has(e.part)) out.push(`pose set '${set.name}': no part '${e.part}'`)
    if (e.parent && !seen.has(e.parent)) out.push(`pose set '${set.name}': '${e.part}' hangs on '${e.parent}', not listed before it`)
    seen.add(e.part)
  }
  for (const n of names) if (set.poses[n]!.length !== set.parts.length) out.push(`pose set '${set.name}': pose '${n}' has ${set.poses[n]!.length} rotations for ${set.parts.length} parts`)
  if (out.length) return out
  // the first pose is the def's own: each part's rot matches it, each hung part sits on its parent's end
  const rest = set.poses[names[0]!]!
  set.parts.forEach((e, i) => {
    const p = byName.get(e.part)!
    const r = p.rot ?? [0, 0, 0]
    if (r.some((v, k) => Math.abs(v - rest[i]![k]!) > 1e-4)) out.push(`pose set '${set.name}': '${e.part}' rot is not pose '${names[0]}'`)
    if (e.parent) {
      const q = byName.get(e.parent)!
      const end = segmentEnd(q.at, q.rot ?? [0, 0, 0], q.size[1]!)
      if (end.some((v, k) => Math.abs(v - p.at[k]!) > 1e-3)) out.push(`pose set '${set.name}': '${e.part}' is not at '${e.parent}''s end`)
    }
  })
  return out
}

/**
 * The parts' placement `t` of the way (0..1, eased) from pose `from` to pose `to`: per listed part its `at` and `rot`.
 * Rotations interpolate per axis; roots keep their own `at`, hung parts ride their parent's end.
 */
export function pose(set: PoseSet, parts: readonly PosedPart[], from: string, to: string, t: number): Map<string, { at: V3; rot: V3 }> {
  const a = set.poses[from]
  const b = set.poses[to]
  if (!a || !b) throw new Error(`pose set '${set.name}': no pose '${a ? to : from}'`)
  const u = Math.min(1, Math.max(0, t))
  const s = u * u * (3 - 2 * u) // smoothstep: starts and stops gently
  const byName = new Map(parts.map((p) => [p.name, p]))
  const out = new Map<string, { at: V3; rot: V3 }>()
  set.parts.forEach((e, i) => {
    const p = byName.get(e.part)
    if (!p) throw new Error(`pose set '${set.name}': no part '${e.part}'`)
    const rot = [0, 1, 2].map((k) => a[i]![k]! + (b[i]![k]! - a[i]![k]!) * s) as V3
    let at: V3 = [p.at[0]!, p.at[1]!, p.at[2]!]
    if (e.parent) {
      const q = byName.get(e.parent)!
      const qp = out.get(e.parent)!
      at = segmentEnd(qp.at, qp.rot, q.size[1]!)
    }
    out.set(e.part, { at, rot })
  })
  return out
}
