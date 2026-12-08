/**
 * Cut a rectangular opening through a flat part (owner L19 via live-main, 2026-12-06): a door in a side panel. The
 * opening is given in the part's own unit cell, u across (x, −0.5..0.5) and v along (y, 0..1), so it rides with the
 * panel whatever its placement. The part is replaced by up to four extrude parts that share its placement, slot and
 * flags, each its outline clipped to one band round the hole:
 *
 *     v1..1        `${name}_cutT`  (full width)
 *     v0..v1       `${name}_cutL` (u −0.5..u0) | hole | `${name}_cutR` (u1..0.5)
 *     0..v0        `${name}_cutB`  (full width)
 *
 * A box part is the extrude of the unit square, so it cuts the same way; other kinds are refused. Pieces with no area
 * left (a hole at the edge) are dropped. The walk colliders follow each piece's own outline bounds (`yard.ts`), so the
 * hole is walkable.
 */
import type { Part } from '@/entities/types'

export interface CutRect {
  u0: number
  u1: number
  v0: number
  v1: number
}

type Pt = readonly [number, number]

/** Sutherland–Hodgman: an outline clipped to an axis-aligned rectangle. */
export function clipToRect(poly: readonly Pt[], x0: number, x1: number, y0: number, y1: number): Pt[] {
  const edges: [(p: Pt) => boolean, (a: Pt, b: Pt) => Pt][] = [
    [(p) => p[0] >= x0, (a, b) => lerpAt(a, b, 0, x0)],
    [(p) => p[0] <= x1, (a, b) => lerpAt(a, b, 0, x1)],
    [(p) => p[1] >= y0, (a, b) => lerpAt(a, b, 1, y0)],
    [(p) => p[1] <= y1, (a, b) => lerpAt(a, b, 1, y1)],
  ]
  let out: Pt[] = [...poly]
  for (const [inside, cross] of edges) {
    const src = out
    out = []
    for (let i = 0; i < src.length; i++) {
      const a = src[(i + src.length - 1) % src.length]!
      const b = src[i]!
      if (inside(b)) {
        if (!inside(a)) out.push(cross(a, b))
        out.push(b)
      } else if (inside(a)) out.push(cross(a, b))
    }
    if (!out.length) break
  }
  return dedupe(out)
}

function lerpAt(a: Pt, b: Pt, axis: 0 | 1, at: number): Pt {
  const t = (at - a[axis]) / (b[axis] - a[axis])
  const p: [number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  p[axis] = at
  return p
}

const r6 = (n: number) => Math.round(n * 1e6) / 1e6 || 0

function dedupe(poly: Pt[]): Pt[] {
  const out: Pt[] = []
  for (const p of poly) {
    const q: Pt = [r6(p[0]), r6(p[1])]
    const last = out[out.length - 1]
    if (!last || last[0] !== q[0] || last[1] !== q[1]) out.push(q)
  }
  while (out.length > 1 && out[0]![0] === out[out.length - 1]![0] && out[0]![1] === out[out.length - 1]![1]) out.pop()
  return out
}

/** Shoelace area of an outline (unit-cell units). */
export function outlineArea(poly: readonly Pt[]): number {
  let s = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!
    const b = poly[(i + 1) % poly.length]!
    s += a[0] * b[1] - b[0] * a[1]
  }
  return Math.abs(s) / 2
}

const UNIT_SQUARE: Pt[] = [
  [-0.5, 0],
  [0.5, 0],
  [0.5, 1],
  [-0.5, 1],
]

export function outlineOf(p: Part): Pt[] {
  if (p.prim.kind === 'extrude') return p.prim.outline.map(([x, y]) => [x, y] as const)
  if (p.prim.kind === 'box') return UNIT_SQUARE
  throw new Error(`forge: cut works on box and extrude parts; '${p.name}' is ${p.prim.kind}`)
}

/** The pieces that replace `p` round the opening (in its unit cell). Throws on a bad rectangle or a hole that misses. */
export function cutPart(p: Part, r: CutRect): Part[] {
  const { u0, u1, v0, v1 } = r
  if (![u0, u1, v0, v1].every(Number.isFinite) || !(u0 < u1 && v0 < v1)) throw new Error(`forge: cut rectangle needs u0 < u1 and v0 < v1 (got ${JSON.stringify(r)})`)
  if (u0 < -0.5 || u1 > 0.5 || v0 < 0 || v1 > 1) throw new Error('forge: cut rectangle leaves the unit cell (u −0.5..0.5, v 0..1)')
  const outline = outlineOf(p)
  if (outlineArea(clipToRect(outline, u0, u1, v0, v1)) < 1e-9) throw new Error(`forge: the cut misses '${p.name}' (no area of it inside the rectangle)`)
  const bands: [string, number, number, number, number][] = [
    ['B', -0.5, 0.5, 0, v0],
    ['T', -0.5, 0.5, v1, 1],
    ['L', -0.5, u0, v0, v1],
    ['R', u1, 0.5, v0, v1],
  ]
  const { prim: _prim, ...rest } = p
  const out: Part[] = []
  for (const [k, x0, x1, y0, y1] of bands) {
    if (x1 - x0 < 1e-9 || y1 - y0 < 1e-9) continue
    const piece = clipToRect(outline, x0, x1, y0, y1)
    if (piece.length < 3 || outlineArea(piece) < 1e-9) continue
    out.push({ ...structuredClone(rest), name: `${p.name}_cut${k}`, prim: { kind: 'extrude', outline: piece.map(([x, y]) => [x, y] as [number, number]) } })
  }
  return out
}
