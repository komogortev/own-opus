/**
 * Function on the station's body (Q123, owner 2026-12-05: "this station is more believable as it carries modules on its
 * body required for its functionality pushed out of precious internal space"; "Function on the body (Recommended)").
 * Q125 (owner 2026-12-05, after playing it: "There is too many details on the body. We want fewer and of different
 * shape, size, mostly rectangular, but not just flat boxes. Make them larger, the details are hard to see"): about 30
 * volumetric modules instead of ~875 small plates, each 10–30 m across and 4–10 m deep, of four shapes:
 *  - **block**: a stepped equipment block (body, a smaller cap on top, a dark vent band across its front, a side box);
 *  - **hooded bay**: a tall box under a dark hood that overhangs it, on a dark plinth;
 *  - **L-unit**: a vertical box and a horizontal one meeting in an L;
 *  - **tank pack**: two upright 8-sided tanks on a dark saddle, a grey band round both.
 * Placed on every other facet of each tower drum (alternating, clear of the radiators), between the spokes on the wide
 * drum under deck 1's strip, and a tank pack lying on the deck 2 ledge in each quadrant. Conduit trays run under the
 * spokes (`ext.spoke.conduit`). Every part reuses a primitive the exterior already batches (box, cylinder 8), so the
 * exterior's draw calls do not grow; placement is a seeded LCG (the same every build). Sizes `[proposal]`.
 */
import type { EntityDef, Part, Vec3 } from '../types'
import { CORE, DECK_DRUMS, DECK_PITCH, HULL_T, RING, SIDES, WINDOW, facets, outerApothem, type Facet } from '@/universe/stationShape'

type Opts = Partial<Part>
const box = (name: string, at: Vec3, size: Vec3, slot: string, o: Opts = {}): Part => ({ name, prim: { kind: 'box' }, at, size, slot, ...o })
const cyl8 = (name: string, at: Vec3, size: Vec3, slot: string, o: Opts = {}): Part => ({ name, prim: { kind: 'cylinder', segments: 8 }, at, size, slot, ...o })

const DEF = { collider: { mode: 'none' as const }, instancing: 'batch' as const, note: '[proposal] station exterior r2, Q123 Q125 (owner 2026-12-05)' }

/** A seeded generator in [0, 1) (LCG, Numerical Recipes constants): the same layout every build. */
export function lcg(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

export type ModuleKind = 'block' | 'hood' | 'L' | 'tanks'
export const MODULE_KINDS: readonly ModuleKind[] = ['block', 'hood', 'L', 'tanks']

/** The module's frame on a facet: its footprint's middle `along` the tangent, its base `y`, its back on the face. */
interface Mount {
  f: Facet
  face: number
  along: number
  y: number
}

/** A box in a mount's frame: `u` along, `y` base, `back` m out from the face, `w` × `h` × `d` (d outward). */
function mbox(name: string, m: Mount, u: number, y: number, back: number, w: number, h: number, d: number, slot: string): Part {
  const [nx, nz] = m.f.n
  const [tx, tz] = m.f.t
  const c = m.face + back + d / 2
  const a = m.along + u
  return box(name, [c * nx + a * tx, y, c * nz + a * tz], [w, h, d], slot, { rot: [0, m.f.rotY, 0] })
}

/** An upright 8-sided tank in a mount's frame, `back` m out from the face to its skin. */
function mtank(name: string, m: Mount, u: number, y: number, back: number, dia: number, h: number, slot: string): Part {
  const [nx, nz] = m.f.n
  const [tx, tz] = m.f.t
  const c = m.face + back + dia / 2
  const a = m.along + u
  return cyl8(name, [c * nx + a * tx, y, c * nz + a * tz], [dia, h, dia], slot)
}

/** Body slots: grey, hardware grey and the dark module tone, so modules sit apart from the white hull by value. */
const BODY = ['tmpl.panelB', 'tmpl.metal', 'tmpl.ext.module'] as const

/** One module of `kind`, `w` wide and `h` tall, standing on the mount; its parts' names start with `p`. */
export function moduleParts(p: string, kind: ModuleKind, m: Mount, w: number, h: number, rnd: () => number): Part[] {
  const body = BODY[Math.floor(rnd() * BODY.length)]!
  const d = 4 + rnd() * 5 // 4–9 m deep: volumes, not plates
  switch (kind) {
    case 'block':
      return [
        mbox(`${p}Body`, m, 0, m.y, 0, w, h, d, body),
        mbox(`${p}Cap`, m, 0, m.y + h, 0, w - 3, 2.5, d - 1.5, 'tmpl.metal'),
        mbox(`${p}Vent`, m, 0, m.y + h * 0.55, d, w - 3, 2, 0.6, 'tmpl.recess'),
        mbox(`${p}Side`, m, w / 2 + 2, m.y + 1, 0, 4, Math.min(h - 2, 7), d * 0.6, 'tmpl.metal'),
      ]
    case 'hood':
      return [
        mbox(`${p}Plinth`, m, 0, m.y, 0, w + 1, 1.5, d + 1, 'tmpl.recess'),
        mbox(`${p}Body`, m, 0, m.y + 1.5, 0, w, h - 4, d, body),
        mbox(`${p}Hood`, m, 0, m.y + h - 2.5, 0, w + 2, 2.5, d + 2.5, 'tmpl.recess'),
      ]
    case 'L': {
      const leg = Math.max(6, w * 0.35)
      return [
        mbox(`${p}Leg`, m, -w / 2 + leg / 2, m.y, 0, leg, h, d, body),
        mbox(`${p}Arm`, m, leg / 2, m.y, 0, w - leg, Math.max(6, h * 0.4), d * 0.8, 'tmpl.metal'),
        mbox(`${p}Joint`, m, -w / 2 + leg, m.y + Math.max(6, h * 0.4) - 2, d * 0.8, 2, 2, 1, 'tmpl.recess'),
      ]
    }
    case 'tanks': {
      const dia = Math.min(6, (w - 2) / 2)
      return [
        mbox(`${p}Saddle`, m, 0, m.y, 0, w, 2, dia + 2, 'tmpl.recess'),
        mtank(`${p}TankA`, m, -dia / 2 - 0.5, m.y + 2, 1, dia, h - 2, 'tmpl.panelB'),
        mtank(`${p}TankB`, m, dia / 2 + 0.5, m.y + 2, 1, dia, h - 2, 'tmpl.panelB'),
        mbox(`${p}Band`, m, 0, m.y + 2 + (h - 2) * 0.6, 0.5, 2 * dia + 2, 1.5, dia + 1.2, 'tmpl.metal'),
      ]
    }
  }
}

/** The tower's drums: vertex radius of the lathe (its faces are `r · cos(π/16)` out), and their y span. */
export function towerDrums(): { name: string; r: number; y0: number; y1: number }[] {
  const bot = CORE.towerBottom
  return [
    { name: 'A', r: 58, y0: bot + 68, y1: bot + 130 },
    { name: 'B', r: 70, y0: bot + 136, y1: bot + 210 },
    { name: 'C', r: 84, y0: bot + 216, y1: CORE.towerTop - 34 },
  ]
}

/** Facets of drum B that carry a radiator root (Q119, at the 45° bearings). */
export const RADIATOR_FACETS = [2, 6, 10, 14]
/** Facets of the wide drum between the spokes that carry a module (the spokes leave from 0, 4, 8, 12). */
const DECK_FACETS = [2, 6, 10, 14]

/** Tank packs on the deck 2 ledge: 4 while a wider drum sits under a narrower one, 0 with one drum (Q126). */
export const LEDGE_PACKS = DECK_DRUMS.length > 1 && DECK_DRUMS[0]!.apothem > DECK_DRUMS[1]!.apothem ? 4 : 0

/** Modules on the tower, under deck 1's strip, and tank packs on the deck 2 ledge (none since Q126). */
export function coreEquipment(): EntityDef {
  const rnd = lcg(125)
  const parts: Part[] = []
  let n = 0
  const kindAt = () => MODULE_KINDS[Math.floor(rnd() * MODULE_KINDS.length)]!
  towerDrums().forEach((d, di) => {
    const face = d.r * Math.cos(Math.PI / SIDES)
    const span = d.y1 - d.y0
    for (const f of facets(face)) {
      if ((f.k + di) % 2) continue // every other facet, alternating drum to drum
      if (d.name === 'B' && RADIATOR_FACETS.includes(f.k)) continue
      const w = Math.min(f.len - 4, 12 + rnd() * 14)
      const h = 12 + rnd() * Math.min(20, span - 20)
      const y = d.y0 + 4 + rnd() * (span - h - 10)
      const along = (rnd() - 0.5) * Math.max(0, f.len - w - 8)
      parts.push(...moduleParts(`m${n++}${d.name}${f.k}`, kindAt(), { f, face, along, y }, w, h, rnd))
    }
  })
  // the deck drum under deck 1's strip (y −6 → deck 1's sill): one block or hood between each pair of spokes
  const wide = DECK_DRUMS[0]!
  const wface = outerApothem(wide.apothem)
  const top = DECK_PITCH + WINDOW.sill - 1.5
  for (const f of facets(wface)) {
    if (!DECK_FACETS.includes(f.k)) continue
    const w = 18 + rnd() * 10
    parts.push(...moduleParts(`m${n++}deck${f.k}`, rnd() < 0.5 ? 'block' : 'hood', { f, face: wface, along: 0, y: wide.y0 + 0.5 }, w, top - wide.y0 - 3.5, rnd))
  }
  // the deck 2 ledge (a wider drum's roof): a tank pack lying along it in each quadrant, 15 m+ off deck 2's glass. Q126
  // (one drum) took the ledge away, so there are none; they come back if a wider lower drum does
  const ledge = wide.y1
  for (let q = 0; q < LEDGE_PACKS; q++) {
    const b = (q + 0.5) * (Math.PI / 2)
    const [sx, sz] = [Math.sin(b), Math.cos(b)]
    const [tx, tz] = [Math.cos(b), -Math.sin(b)]
    const len = 22
    const r0 = 90
    parts.push(box(`ledgeSaddle${q}`, [r0 * sx, ledge, r0 * sz], [len, 1.2, 12], 'tmpl.recess', { rot: [0, b, 0] }))
    for (const [j, r] of [86, 94].entries()) {
      parts.push(cyl8(`ledgeTank${q}${j}`, [r * sx + (tx * len) / 2, ledge + 4.2, r * sz + (tz * len) / 2], [6, len, 6], 'tmpl.panelB', { rot: [0, b, Math.PI / 2] }))
    }
    parts.push(box(`ledgeBand${q}`, [r0 * sx, ledge + 1.2, r0 * sz], [1.5, 6.6, 14], 'tmpl.metal', { rot: [0, b, 0] }))
  }
  return { def: 'ext.core.equipment', parts, ...DEF }
}

/** How many modules `coreEquipment` places (parts named `m<n>…`), and the ledge's tank packs. */
export function moduleCount(def: EntityDef = coreEquipment()): number {
  return new Set(def.parts.map((p) => /^m(\d+)/.exec(p.name)?.[1]).filter(Boolean)).size + LEDGE_PACKS
}

/**
 * A conduit tray under a spoke (same origin as `spoke`: on the station axis at ring height, −z outward): a grey tray,
 * three pipes on it (the middle one the red feed line), dark clamp bands every 20 m.
 */
export function spokeConduit(): EntityDef {
  const z0 = -(outerApothem(DECK_DRUMS[0]!.apothem) + 1)
  const z1 = -(RING.r - RING.module[2] / 2) + 1
  const len = z0 - z1
  const yTray = -RING.spokeTube / 2 - 1.4
  const OUT: Vec3 = [-Math.PI / 2, 0, 0]
  const parts: Part[] = [box('tray', [0, yTray, (z0 + z1) / 2], [3.4, 0.5, len], 'tmpl.metal')]
  for (const [i, x] of [-1.05, 0, 1.05].entries()) parts.push(cyl8(`pipe${i}`, [x, yTray + 0.95, z0], [0.9, len, 0.9], i === 1 ? 'tmpl.tube.red' : 'tmpl.panelB', { rot: OUT }))
  for (let z = z0 - 10; z > z1 + 2; z -= 20) parts.push(box(`band${Math.round(-z)}`, [0, yTray - 0.1, z], [3.8, 1.9, 0.8], 'tmpl.recess'))
  return { def: 'ext.spoke.conduit', parts, ...DEF }
}

/** Shape constants this module places against (for the tests). */
export const GLASS = (drum: number) => DECK_DRUMS[drum]!.apothem + HULL_T
