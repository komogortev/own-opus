/**
 * The art template's building kit (style guide `docs/ART-STYLE-OBJECTS.md` §3–§4), shared by the gallery prototypes
 * (`artTemplate.ts`) and the dressed doors (`doorDress.ts`): part shorthands, the chamfered shell, hazard bands, the
 * stencil font and the section codes. Moved out of `artTemplate.ts` unchanged (door roll-out 2026-12-05), with the
 * glyph `0` added for the underdeck's deck number.
 */
import type { Part, Vec3 } from '../types'

export type Pt = readonly [number, number]
export type Opts = Partial<Part>

export const box = (name: string, at: Vec3, size: Vec3, slot: string, o: Opts = {}): Part => ({ name, prim: { kind: 'box' }, at, size, slot, ...o })
export const cyl = (name: string, segments: 6 | 8 | 12 | 20, at: Vec3, size: Vec3, slot: string, o: Opts = {}): Part => ({ name, prim: { kind: 'cylinder', segments }, at, size, slot, ...o })
export const ext = (name: string, outline: readonly Pt[], at: Vec3, size: Vec3, slot: string, o: Opts = {}): Part => ({ name, prim: { kind: 'extrude', outline }, at, size, slot, ...o })
/** A turned part. Its profile runs bottom first (from the axis at the base, out, up, back in): that order winds the
 * faces outward; top first winds them inward, which looks right lit but self-shadows under the T2 key (measured). */
export const lathe = (name: string, sides: number, profile: readonly Pt[], at: Vec3, size: Vec3, slot: string, o: Opts = {}): Part => ({ name, prim: { kind: 'lathe', sides, profile }, at, size, slot, ...o })
export const nd: Opts = { collide: false }
export const glow: Opts = { collide: false, shader: 'unlit' }
export const glass = (opacity: number): Opts => ({ collide: false, shader: 'glass', opacity })

export const BASE = { collider: { mode: 'bounds' as const }, instancing: 'batch' as const, note: '[proposal] art template 2026-12-05' }
export const SMALL = { collider: { mode: 'none' as const }, instancing: 'batch' as const, note: '[proposal] art template 2026-12-05' }

// ─── Edge and signage helpers (style guide §3, §4) ──────────────────────────────────────────────────────────────────

/**
 * A rectangle's outline in the extrude cell with its four corners cut at 45°, `c` metres on a `w` × `h` face: the
 * template's chamfered shell, seen from the front. The cut is exact for that size (the cell is scaled by it).
 */
export function chamferOutline(w: number, h: number, c: number): Pt[] {
  const cx = Math.min(c / w, 0.25)
  const cy = Math.min(c / h, 0.25)
  return [[-0.5 + cx, 0], [0.5 - cx, 0], [0.5, cy], [0.5, 1 - cy], [0.5 - cx, 1], [-0.5 + cx, 1], [-0.5, 1 - cy], [-0.5, cy]]
}

/** A shell: a chamfered slab facing −z, `w` × `h`, `d` deep, its base centre at `at`. */
export const shell = (name: string, at: Vec3, [w, h, d]: Vec3, c: number, slot: string, o: Opts = {}) => ext(name, chamferOutline(w, h, c), [at[0], at[1], at[2]], [w, h, d], slot, o)

/**
 * A hazard band, `w` × `h` facing −z with its front face at `z`: dark 45° stripes over a base of `slot`. Every stripe
 * is the same parallelogram (one outline, so one geometry and one batch however many bands; measured: clipped end
 * stripes each made their own draw call), placed `pitch` m apart and kept whole inside the band, which leaves a
 * plain margin at each end, as tape does.
 */
export function hazardBand(prefix: string, [x, y, z]: Vec3, w: number, h: number, slot: string, pitch = 0.2): Part[] {
  const parts: Part[] = [box(`${prefix}Base`, [x, y, z - 0.004], [w, h, 0.008], slot, nd)]
  const cw = pitch / 2 + h // a stripe's cell: its foot (half the pitch) plus its 45° lean over the band's height
  const a = pitch / 2 / cw
  const stripe: Pt[] = [[-0.5, 0], [-0.5 + a, 0], [0.5, 1], [0.5 - a, 1]]
  const n = Math.floor((w - cw) / pitch + 1e-9) + 1
  const x0 = x - ((n - 1) * pitch) / 2
  for (let k = 0; k < n; k++) parts.push(ext(`${prefix}Stripe${k}`, stripe, [x0 + k * pitch, y, z - 0.010], [cw, h, 0.004], 'tmpl.code.hazard', nd))
  return parts
}

/** The stencil font: 3 × 5 cells, rows top first. Only the characters the prototypes print. */
const FONT: Record<string, readonly string[]> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['###', '#..', '#..', '#..', '###'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#.#', '###', '###', '#.#', '#.#'],
  O: ['###', '#.#', '#.#', '#.#', '###'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['##.', '..#', '.#.', '#..', '###'],
  '3': ['##.', '..#', '.#.', '..#', '##.'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  ' ': ['...', '...', '...', '...', '...'],
}

/**
 * Stencil text as geometry (style guide §4): one box per horizontal run of a glyph row, letter height `h`, centred
 * on `x` (face −z, front face at `z`) or on `z` (face +x, front face at `x`). A 2-character code is 7–13 boxes.
 */
export function stencil(prefix: string, text: string, [x, y, z]: Vec3, h: number, slot: string, face: '-z' | '+x' = '-z'): Part[] {
  const cell = h / 5
  const span = (text.length * 4 - 1) * cell
  const parts: Part[] = []
  let n = 0
  ;[...text].forEach((ch, i) => {
    const rows = FONT[ch]
    if (!rows) throw new Error(`stencil: no glyph for '${ch}'`)
    rows.forEach((row, r) => {
      for (let c = 0; c < 3; c++) {
        if (row[c] !== '#' || (c > 0 && row[c - 1] === '#')) continue
        let len = 1
        while (row[c + len] === '#') len++
        // along the line of text, left to right as the reader sees it: facing −z the reader's right is −x, facing +x it is −z
        const u = -span / 2 + (i * 4 + c + len / 2) * cell
        const v = y + (4 - r) * cell
        if (face === '-z') parts.push(box(`${prefix}${n++}`, [x - u, v, z - 0.004], [len * cell, cell, 0.008], slot, nd))
        else parts.push(box(`${prefix}${n++}`, [x + 0.004, v, z - u], [0.008, cell, len * cell], slot, nd))
      }
    })
  })
  return parts
}

/** A triangle outline (warning sign) facing −z: an outer triangle of `slot` and an inner one of `inner` in front. */
export function warningTriangle(prefix: string, [x, y, z]: Vec3, s: number, slot: string, inner: string): Part[] {
  const tri: Pt[] = [[-0.5, 0], [0.5, 0], [0, 1]]
  return [
    ext(`${prefix}Outer`, tri, [x, y, z - 0.005], [s, s * 0.88, 0.01], slot, nd),
    ext(`${prefix}Inner`, tri, [x, y + s * 0.16, z - 0.012], [s * 0.58, s * 0.88 * 0.58, 0.006], inner, nd),
  ]
}

// ─── Section codes (style guide §2) ─────────────────────────────────────────────────────────────────────────────────

export interface SectionCode {
  slot: string
  /** Room code printed on plates: a letter and a number, 'A1'. */
  label: string
  /** Glyph colour on that plate (dark on a light code, light on a dark one). */
  glyph: string
}
export const CODES = {
  atmos: { slot: 'tmpl.code.atmos', label: 'L3', glyph: 'tmpl.code.glyphLight' },
  store: { slot: 'tmpl.code.caution', label: 'A1', glyph: 'tmpl.code.glyph' },
  hydro: { slot: 'tmpl.code.hydro', label: 'D4', glyph: 'tmpl.code.glyph' },
  med: { slot: 'tmpl.code.med', label: 'B2', glyph: 'tmpl.code.glyph' },
} as const satisfies Record<string, SectionCode>
