/**
 * The decks' round hull (owner 2026-12-05: "square floors, we need to turn them into round to fit in the core. The
 * window strips must be matching the station … the overall layout structure of the decks stays"). The hull of every
 * hulled deck is the 16-sided prism of the station's shape spec (`universe/stationShape.ts`), the same facets the
 * exterior's cladding covers from outside (`entities/defs/stationExterior.ts`), so the window strip you walk along is
 * the lit band seen from space. The square floors stay as they are and gain a skirt per facet out to the hull: every
 * room, lane and stair keeps its place; the window corridor grows into the round.
 *
 * Boxes are `SectorBox`es turned about y (`rotY` = the facet's bearing: local x along the facet, local z outward).
 */
import { DECK_PITCH, HULL_T, WINDOW, facets, hullApothem, type Facet } from '@/universe/stationShape'
import type { BoxKind, SectorBox } from './sectorLayout'

/**
 * Inner-face visuals (Q140, owner 2026-12-05: "full wall framed screens … right now it looks like a regular Earth
 * building with the windows"): the strip is a row of tall screens, ~14 m wide, in a heavy frame. The frame's depth
 * into the deck, the glass's, the screen pitch (`SECTOR.window.mullionEvery`, a test holds them equal) and the
 * mullion's width, m. Was 0.25 deep, a 0.3 m mullion every ~5 m.
 */
export const SCREEN_FRAME = { depth: 0.45, glass: 0.05, every: 14, mullion: 0.6 } as const
const FRAME_D = SCREEN_FRAME.depth
const GLASS_D = SCREEN_FRAME.glass
/** Each hull panel runs this far past its facet's ends, so neighbours close the vertex. */
const VERTEX_OVERLAP = 0.3

/**
 * A box on facet `f`: from `r0` to `r1` out from the axis (along its normal), `u0`–`u1` along it from its middle, `y0`–`y1`
 * up. Turned by the facet's bearing (local x = the facet's tangent, local z = its normal).
 */
export function facetBox(kind: BoxKind, f: Facet, r0: number, r1: number, u0: number, u1: number, y0: number, y1: number, collide: boolean, walkable = false): SectorBox {
  const r = (r0 + r1) / 2
  const u = (u0 + u1) / 2
  const [nx, nz] = f.n
  const [tx, tz] = f.t
  return {
    kind,
    center: [r * nx + u * tx, (y0 + y1) / 2, r * nz + u * tz],
    half: [Math.abs(u1 - u0) / 2, Math.abs(y1 - y0) / 2, Math.abs(r1 - r0) / 2],
    rotY: f.rotY,
    collide,
    walkable,
  }
}

/**
 * Deck `d`'s hull: per facet one solid panel (the glass strip is solid to bodies and the camera, as the square hull
 * was), and on its inner face the sill and header frames, the glass across the strip and a heavy mullion between
 * screens (Q140: 3 screens a facet on deck 1, 2 on decks 2–3, each ~14.3 m; one mullion at every vertex).
 * `clear` is the deck's clear height (floor to the next slab's underside).
 */
export function roundHullWalls(d: number, clear: number, out: SectorBox[]): void {
  const A = hullApothem(d)
  if (A < 0) return
  const y0 = d * DECK_PITCH
  const y1 = y0 + clear
  for (const f of facets(A)) {
    const h = f.len / 2
    out.push(facetBox('hull', f, A, A + HULL_T, -h - VERTEX_OVERLAP, h + VERTEX_OVERLAP, y0, y1, true))
    out.push(facetBox('frame', f, A - FRAME_D, A, -h, h, y0, y0 + WINDOW.sill, false))
    out.push(facetBox('frame', f, A - FRAME_D, A, -h, h, y0 + WINDOW.head, y1, false))
    out.push(facetBox('glass', f, A - GLASS_D, A, -h, h, y0 + WINDOW.sill, y0 + WINDOW.head, false))
    const n = screensOn(f.len)
    const w = SCREEN_FRAME.mullion / 2
    for (let m = 0; m < n; m++) {
      const u = -h + (m * f.len) / n // m = 0 at this facet's start; the next facet's m = 0 closes its end (one per vertex)
      out.push(facetBox('frame', f, A - FRAME_D, A, u - w, u + w, y0 + WINDOW.sill, y0 + WINDOW.head, false))
    }
  }
}

/** Screens across a facet `len` m long: whole screens about `SCREEN_FRAME.every` wide. */
export function screensOn(len: number): number {
  return Math.max(1, Math.round(len / SCREEN_FRAME.every))
}

/**
 * How far out from the axis, along facet `f`'s normal, the square |x|, |z| ≤ `half` still covers every point of the
 * facet's span: the skirt starts there (a little inside it), so square and skirts together tile the round floor. The
 * skirt keeps the facet's full width at its inner edge, so near the square's corners it reaches up to ~17 m (deck 1)
 * and ~11 m (decks 2–3) into the square: a slab hole there would be floored over (`roundHull.test.ts` guards it).
 */
export function skirtStart(f: Facet, half: number, samples = 64): number {
  let s = Infinity
  for (let i = 0; i <= samples; i++) {
    const u = -f.len / 2 + (i * f.len) / samples
    let exit = Infinity
    for (const [n, t] of [[f.n[0], f.t[0]], [f.n[1], f.t[1]]] as const) {
      if (Math.abs(n) < 1e-9) continue
      exit = Math.min(exit, (half - Math.sign(n) * u * t) / Math.abs(n))
    }
    s = Math.min(s, exit)
  }
  return s
}

/** How far a skirt reaches back into the square, m (an overlap, so no seam opens between them). */
export const SKIRT_OVERLAP = 0.5

/** An axis-aligned rectangle in plan (world x, z), as `sectorLayout.ts`'s `Rect` (kept local: no import cycle). */
export interface PlanRect {
  x0: number
  x1: number
  z0: number
  z1: number
}

/** `a` minus `b` (rectangles in one frame): up to 4 pieces. */
function cut(a: PlanRect, b: PlanRect): PlanRect[] {
  if (b.x0 >= a.x1 || b.x1 <= a.x0 || b.z0 >= a.z1 || b.z1 <= a.z0) return [a]
  const out: PlanRect[] = []
  if (b.z0 > a.z0) out.push({ ...a, z1: b.z0 })
  if (b.z1 < a.z1) out.push({ ...a, z0: b.z1 })
  const z0 = Math.max(a.z0, b.z0)
  const z1 = Math.min(a.z1, b.z1)
  if (b.x0 > a.x0) out.push({ x0: a.x0, x1: b.x0, z0, z1 })
  if (b.x1 < a.x1) out.push({ x0: b.x1, x1: a.x1, z0, z1 })
  return out
}

/** A world rectangle in facet `f`'s frame (x = u along the tangent, z = r along the normal); null unless `f` is axis-aligned. */
function toFacetFrame(f: Facet, h: PlanRect): PlanRect | null {
  const [nx, nz] = f.n
  const [tx, tz] = f.t
  if (Math.abs(nx * nz) > 1e-9) return null
  const corners = [[h.x0, h.z0], [h.x1, h.z0], [h.x0, h.z1], [h.x1, h.z1]].map(([x, z]) => [x! * tx + z! * tz, x! * nx + z! * nz])
  return { x0: Math.min(...corners.map((c) => c[0]!)), x1: Math.max(...corners.map((c) => c[0]!)), z0: Math.min(...corners.map((c) => c[1]!)), z1: Math.max(...corners.map((c) => c[1]!)) }
}

/** Does world rectangle `h` reach into facet `f`'s skirt (r0 → r1, the facet's full width)? Sampled on a 0.5 m grid. */
function reachesSkirt(f: Facet, h: PlanRect, r0: number, r1: number): boolean {
  for (let x = h.x0; x <= h.x1 + 1e-9; x += Math.min(0.5, h.x1 - h.x0 || 1))
    for (let z = h.z0; z <= h.z1 + 1e-9; z += Math.min(0.5, h.z1 - h.z0 || 1)) {
      const r = x * f.n[0] + z * f.n[1]
      const u = x * f.t[0] + z * f.t[1]
      if (r > r0 && r < r1 && Math.abs(u) < f.len / 2) return true
    }
  return false
}

/**
 * The floor (or roof) skirts that round a square slab `half` out to the hull of apothem `A` (under the hull's
 * thickness too): one turned box per facet, `S` thick with its top at `yTop`. `holes` (world rectangles) are cut out
 * of the skirts they reach: since Q126 deck 1's square is ±50 and the lift shaft (z −60…−64) lies on facet 8's skirt.
 * Only an axis-aligned facet can be cut exactly; a hole on a turned facet's skirt throws, so it cannot be floored over
 * silently.
 */
export function roundSkirts(A: number, half: number, yTop: number, S: number, kind: BoxKind, walkable: boolean, out: SectorBox[], holes: readonly PlanRect[] = []): void {
  for (const f of facets(A)) {
    const r0 = skirtStart(f, half) - SKIRT_OVERLAP
    const r1 = A + HULL_T
    if (r0 >= r1) continue
    let pieces: PlanRect[] = [{ x0: -f.len / 2, x1: f.len / 2, z0: r0, z1: r1 }]
    for (const h of holes) {
      if (!reachesSkirt(f, h, r0, r1)) continue
      const local = toFacetFrame(f, h)
      if (!local) throw new Error(`roundSkirts: a slab hole reaches the skirt of turned facet ${f.k}; cut it by hand`)
      pieces = pieces.flatMap((p) => cut(p, local))
    }
    for (const p of pieces) out.push(facetBox(kind, f, p.z0, p.z1, p.x0, p.x1, yTop - S, yTop, true, walkable))
  }
}
