/**
 * YACHT_TERN's generator, stage 1 (owner L8/L9/L11/L13, 2026-12-06) [proposal]. Base: the owner-approved live draft
 * rev 3 (`yacht-draft-2026-12-06.json` in the session notes): a hull of flat panels over five stations converging into
 * a glowing rectangular bow face, a disc on each flank, a low deckhouse, a warm deck strip, one mast straight up and
 * down through the hull. Sails folded (stage 2 attaches at `hooks`).
 *
 * L11 makes it enterable: the hull is a shell (5 cm panels), the flank discs are door leaves that slide aft over a
 * 1.0 × 2.18 m opening, a hall deck runs inside at the sill (1.5 m), lit by warm strips, with a fore bulkhead; level
 * gangways (L13's ramps) cross to the bench's dock at sill height. Colliders come from `collide: true` parts.
 *
 * Draws per LOD: toon + unlit + lines (the stays) = 3; at walking range the bench draws each door leaf on its own so
 * it can slide (+1 draw per leaf, LOD0 only).
 */
import { Euler, Matrix4, Vector3 } from 'three'
import type { EntityDef, Part, Vec3 } from '@/entities/types'
import type { Door, ForgeAsset, Hook, LineSet } from '../source'

const PI = Math.PI
const r4 = (x: number) => Math.round(x * 1e4) / 1e4 || 0
const r6 = (x: number) => Math.round(x * 1e6) / 1e6 || 0
const v = (p: Vec3): Vec3 => [r4(p[0]), r4(p[1]), r4(p[2])]

/** Hull axis height (the draft's 2.6 m lift). */
export const AXIS_Y = 2.6
/** Stations [z, half width, half height] about the axis, bow (z −16) to stern (z 8): the draft's rev 3. */
export const STATIONS: readonly (readonly [number, number, number])[] = [
  [-16, 0.8, 0.8],
  [-5, 1.4, 1.4],
  [1, 1.6, 1.7],
  [4, 1.6, 1.7],
  [8, 1.0, 1.1],
]
const T = 0.05 // panel thickness
/** The hall deck's top = the doors' sill = the dock's height. */
export const SILL_Y = 1.5
const DOOR = { z: 2.5, width: 1.0, height: 2.18, leafDia: 2.4, slide: 2.6 }
const MAST = { bottom: -27.4, top: 32.6, dia: 0.5 }

const NOTE = '[proposal] Forge F0 2026-12-06: stage-1 yacht (sails folded), owner L8-L13; enterable hull'
/** A LOD def. Where any part collides (LOD0) the mode is 'parts' and every other part says `collide: false`: the flag is the truth (L11). */
const def = (name: string, parts: Part[]): EntityDef =>
  parts.some((p) => p.collide)
    ? { def: name, collider: { mode: 'parts' }, instancing: 'unique', note: NOTE, parts: parts.map((p) => ({ ...p, collide: p.collide ?? false })) }
    : { def: name, collider: { mode: 'none' }, instancing: 'unique', note: NOTE, parts }

type O = Partial<Part>
const box = (name: string, min: Vec3, max: Vec3, slot: string, o: O = {}): Part => ({
  name,
  prim: { kind: 'box' },
  at: v([(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2]),
  size: v([max[0] - min[0], max[1] - min[1], max[2] - min[2]]),
  slot,
  collide: false,
  ...o,
})

/**
 * A flat trapezoid panel from edge centre `c0` (half length `h0` along `e`) to edge centre `c1` (half `h1`): the
 * extrude kit's outline, its local y turned onto c0 → c1, local x onto `e` (which must be at right angles to it).
 */
function panel(name: string, c0: Vec3, c1: Vec3, e: Vec3, h0: number, h1: number, slot: string, o: O = {}): Part {
  const a = new Vector3(...c0)
  const d = new Vector3(...c1).sub(a)
  const len = d.length()
  d.normalize()
  const ex = new Vector3(...e).normalize()
  const n = new Vector3().crossVectors(ex, d)
  const rot = new Euler().setFromRotationMatrix(new Matrix4().makeBasis(ex, d, n), 'XYZ')
  const sx = 2 * Math.max(h0, h1)
  return {
    name,
    prim: { kind: 'extrude', outline: [[r6(-h0 / sx), 0], [r6(h0 / sx), 0], [r6(h1 / sx), 1], [r6(-h1 / sx), 1]] },
    at: v(c0),
    size: [r4(sx), r4(len), T],
    rot: [r6(rot.x), r6(rot.y), r6(rot.z)],
    slot,
    collide: false,
    ...o,
  }
}

const Y = AXIS_Y
const X: Vec3 = [1, 0, 0]
const UP: Vec3 = [0, 1, 0]

/** The shell between station i and i + 1: top, bottom, two sides (sides with a door opening when `doors`). */
function section(i: number, doors: boolean, collideSides: boolean): Part[] {
  const [z0, w0, h0] = STATIONS[i]!
  const [z1, w1, h1] = STATIONS[i + 1]!
  const side = collideSides ? { collide: true } : {}
  // the hall's roof collides too: the chase camera pulls in under it instead of rising through it
  const roof = collideSides || doors ? { collide: true } : {}
  const parts = [panel(`p${i}_top`, [0, Y + h0, z0], [0, Y + h1, z1], X, w0, w1, 'yacht.hull', roof), panel(`p${i}_bottom`, [0, Y - h0, z0], [0, Y - h1, z1], X, w0, w1, 'yacht.hull')]
  if (!doors) {
    parts.push(panel(`p${i}_sideR`, [w0, Y, z0], [w1, Y, z1], UP, h0, h1, 'yacht.hull', side), panel(`p${i}_sideL`, [-w0, Y, z0], [-w1, Y, z1], UP, h0, h1, 'yacht.hull', side))
    return parts
  }
  // a straight section (w0 = w1, h0 = h1): each side is four slabs round the door opening
  const lo = DOOR.z - DOOR.width / 2
  const hi = DOOR.z + DOOR.width / 2
  const top = SILL_Y + DOOR.height
  for (const [s, k] of [[1, 'R'], [-1, 'L']] as const) {
    const x0 = s * w0 - T / 2
    const x1 = s * w0 + T / 2
    const [xa, xb] = [Math.min(x0, x1), Math.max(x0, x1)]
    parts.push(
      box(`p${i}_side${k}Below`, [xa, Y - h0, z0], [xb, SILL_Y, z1], 'yacht.hull', { collide: true }),
      box(`p${i}_side${k}Above`, [xa, top, z0], [xb, Y + h0, z1], 'yacht.hull', { collide: true }),
      box(`p${i}_side${k}Fore`, [xa, SILL_Y, z0], [xb, top, lo], 'yacht.hull', { collide: true }),
      box(`p${i}_side${k}Aft`, [xa, SILL_Y, hi], [xb, top, z1], 'yacht.hull', { collide: true }),
    )
  }
  return parts
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** A warm strip on a top panel's centre line, from t0 to t1 of the section, just proud of it. */
function deckStrip(name: string, i: number, t0: number, t1: number): Part {
  const [z0, , h0] = STATIONS[i]!
  const [z1, , h1] = STATIONS[i + 1]!
  const p = (t: number): Vec3 => [0, Y + lerp(h0, h1, t) + 0.035, lerp(z0, z1, t)]
  return panel(name, p(t0), p(t1), X, 0.12, 0.12, 'yacht.strip', { shader: 'unlit' })
}

/** A door leaf: the flank disc and its one concentric ring line, outside the shell. */
function leaf(k: 'L' | 'R'): Part[] {
  const s = k === 'R' ? 1 : -1
  const w = STATIONS[2]![1]
  const xOut = s * (w + 0.1) // the disc's outer face
  const cy = SILL_Y + DOOR.height / 2
  return [
    { name: `door${k}`, prim: { kind: 'cylinder', segments: 20 }, at: [r4(xOut), r4(cy), DOOR.z], size: [DOOR.leafDia, 0.08, DOOR.leafDia], rot: [0, 0, r6((s * PI) / 2)], slot: 'yacht.lens', shader: 'unlit', collide: false },
    { name: `door${k}Ring`, prim: { kind: 'ring', sides: 16, inner: 0.4, outer: 0.43 }, at: [r4(xOut + s * 0.005), r4(cy), DOOR.z], size: [DOOR.leafDia, 1, DOOR.leafDia], rot: [0, 0, r6((-s * PI) / 2)], slot: 'yacht.recess', shader: 'unlit', collide: false },
  ]
}

const mast = (o: O = {}): Part => ({ name: 'mast', prim: { kind: 'cylinder', segments: 8 }, at: [0, MAST.bottom, 0], size: [MAST.dia, MAST.top - MAST.bottom, MAST.dia], slot: 'yacht.hull', collide: false, ...o })
const beam = (): Part => box('beam', [-0.8, Y - 0.8, -16.1], [0.8, Y + 0.8, -16.02], 'yacht.glint', { shader: 'unlit' })
const house = (): Part => box('house', [-1, 4.15, -3.5], [1, 4.85, 1.5], 'yacht.hull')
const sternCap = (o: O = {}): Part => {
  const [z, w, h] = STATIONS[4]!
  return box('sternCap', [-w, Y - h, z - T / 2], [w, Y + h, z + T / 2], 'yacht.hull', o)
}

/** The stays: both mast tips to both hull ends. */
function stays(): LineSet[] {
  const [zb, , hb] = STATIONS[0]!
  const [zs, , hs] = STATIONS[4]!
  const seg = (a: Vec3, b: Vec3) => [...a, ...b].map((x) => Math.round(x * 100) / 100 || 0)
  return [
    { name: 'staysUpper', slot: 'yacht.rig', seg: [...seg([0, MAST.top, 0], [0, Y + hb, zb]), ...seg([0, MAST.top, 0], [0, Y + hs, zs])] },
    { name: 'staysLower', slot: 'yacht.rig', seg: [...seg([0, MAST.bottom, 0], [0, Y - hb, zb]), ...seg([0, MAST.bottom, 0], [0, Y - hs, zs])] },
  ]
}

function lod0(): EntityDef {
  const hall: Part[] = [
    box('deck0', [-1.35, SILL_Y - 0.1, -5], [1.35, SILL_Y, 1], 'yacht.recess', { collide: true }),
    box('deck1', [-1.55, SILL_Y - 0.1, 1], [1.55, SILL_Y, 4], 'yacht.recess', { collide: true }),
    box('deck2', [-1.1, SILL_Y - 0.1, 4], [1.1, SILL_Y, 7], 'yacht.recess', { collide: true }),
    box('bulkhead', [-1.4, Y - 1.4, -5 - T / 2], [1.4, Y + 1.4, -5 + T / 2], 'yacht.recess', { collide: true }),
    box('hallStripL', [-1.06, 3.72, -4], [-0.94, 3.76, 6], 'yacht.strip', { shader: 'unlit' }),
    box('hallStripR', [0.94, 3.72, -4], [1.06, 3.76, 6], 'yacht.strip', { shader: 'unlit' }),
    box('rampR', [1.6, SILL_Y - 0.1, DOOR.z - 0.8], [2.8, SILL_Y, DOOR.z + 0.8], 'yacht.hub', { collide: true }),
    box('rampL', [-2.8, SILL_Y - 0.1, DOOR.z - 0.8], [-1.6, SILL_Y, DOOR.z + 0.8], 'yacht.hub', { collide: true }),
  ]
  return def('yacht.tern', [
    ...section(0, false, false),
    ...section(1, false, true),
    ...section(2, true, true),
    ...section(3, false, true),
    sternCap({ collide: true }),
    deckStrip('strip0', 0, 0.05, 0.95),
    deckStrip('strip1', 1, 0.08, 0.28),
    beam(),
    box('bezel', [-0.95, Y - 0.95, -16.03], [0.95, Y + 0.95, -15.97], 'yacht.recess'),
    house(),
    box('housePanes', [-1.02, 4.42, -3.1], [1.02, 4.56, 0.6], 'yacht.glint', { shader: 'unlit' }),
    mast({ collide: true }),
    ...leaf('L'),
    ...leaf('R'),
    ...hall,
  ])
}

function lod1(): EntityDef {
  const doorless = (i: number) => section(i, false, false)
  return def('yacht.tern.lod1', [...doorless(0), ...doorless(1), ...doorless(2), ...doorless(3), sternCap(), beam(), house(), mast(), ...leaf('L').slice(0, 1), ...leaf('R').slice(0, 1), deckStrip('strip0', 0, 0.05, 0.95)])
}

function lod2(): EntityDef {
  const sides = (i: number) => section(i, false, false).filter((p) => /side/.test(p.name))
  return def('yacht.tern.lod2', [...sides(0), ...sides(1), ...sides(2), ...sides(3), beam(), mast({ prim: { kind: 'cylinder', segments: 6 } })])
}

/** Stage 2 attach lines (owner L9/L13): the sails deploy from the upper and lower masts forward, past the bow. */
const HOOKS: Hook[] = [
  { name: 'sailRootUpper', a: [0, 4.85, 0], b: [0, MAST.top, 0], deploy: [0, 0, -1] },
  { name: 'sailRootLower', a: [0, MAST.bottom, 0], b: [0, r4(Y - 1.65), 0], deploy: [0, 0, -1] },
]

const DOORS: Door[] = (['R', 'L'] as const).map((k) => {
  const s = k === 'R' ? 1 : -1
  return { name: `door${k}`, center: [s * STATIONS[2]![1], r4(SILL_Y + DOOR.height / 2), DOOR.z], normal: [s, 0, 0], width: DOOR.width, height: DOOR.height, slide: [0, 0, DOOR.slide] }
})

/** The stage-1 yacht, whole: three LODs (hand-over 600 m, 2.5 km), family disc-less until its sails exist. */
export function buildTern(): ForgeAsset {
  const lines = stays()
  return { name: 'YACHT_TERN', lods: [lod0(), lod1(), lod2()], lodDistances: [600, 2500], lines: [lines, lines, lines], hooks: HOOKS, doors: DOORS }
}
