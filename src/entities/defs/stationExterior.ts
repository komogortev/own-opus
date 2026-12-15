/**
 * The station's exterior (Q88, settled 2026-12-05, owner: "Exterior + dock first"; shape from ref 19, owner: "a
 * central cylindrical conic shape with technical cirle for docking and transfers around it"), built from the one shape
 * spec `universe/stationShape.ts` (owner 2026-12-05: "build from top to down … one continuous space station") in the
 * station frame, so it wraps the decks: the wide drum holds decks 0–1, the narrow one decks 2–3, and every lit band
 * outside is a deck's window strip inside. Shape kit only, to the object style guide (`docs/ART-STYLE-OBJECTS.md` §7).
 *
 *  - **core**: the technical tower below the decks (one turned profile, panel white, seam rings, the spire); the deck section's skin (cladding over the decks' hull on every facet, open at the window strips,
 *    dark reveals, cyan dash lines, seams); the cone and the glazed cap over deck 3; the strips' glass for views
 *    without the decks.
 *  - **technical ring** (service register): 32 straight segments round the core at deck 0's height, each a dark
 *    module shell with a lit window slot, caution-yellow Warren trusses above and below, a joint node at its end;
 *    4 spokes (transfer tubes with caution side trusses and cyan passage dashes); the one at −z reaches the dock door;
 *    4 long solar wings on the ring's outer face between the docks (Q117, owner 2026-12-05: "So we'll have 4 wings,
 *    but longer"), doubled to 8 by Q121 (2 a quadrant, "double them"), clear of every dock's approach cone.
 *  - **docks** (4, one on each spoke's axis, Q115): a panel-white transfer hall on the ring's outer face with its number
 *    in stencil, an apron (the transfer area: cargo spheres in caution cradles, a gantry, zone outlines and a guide
 *    line with chevrons) and one docking arm on the spoke's line ending in a collar (ring kit) with status lamps:
 *    green = ready, red = locked (a collar clamped shut). Spoke → ring → hall → arm → collar: one straight passage,
 *    4 abreast all the way (Q116).
 *
 * Units m. The core's defs stand at the station origin; the ring and dock defs are placed round it with local −z
 * pointing out (`exteriorPlacements`). Every size is `[proposal]`.
 */
import type { EntityDef, Part, Placement, Vec3 } from '../types'
import type { PropInfo } from './stationProps'
import { chamferOutline, stencil } from './artTemplate'
import { coreEquipment, spokeConduit } from './stationEquipment'
import { corePlating } from './stationPlating'
import { CLAD_T, CORE, DECK_DRUMS, DECK_PITCH, DOCKS, HULL_T, LATHE_YAW, RING, RING_WINDOW, SIDES, SPOKES, STATION_BODY_M, WINDOW, WINGS, facetLength, facets, outerApothem, vertexRadius, type DeckDrum, type Facet } from '@/universe/stationShape'

type Pt = readonly [number, number]
type Opts = Partial<Part>

const box = (name: string, at: Vec3, size: Vec3, slot: string, o: Opts = {}): Part => ({ name, prim: { kind: 'box' }, at, size, slot, ...o })
const cyl = (name: string, segments: 6 | 8 | 12 | 20, at: Vec3, size: Vec3, slot: string, o: Opts = {}): Part => ({ name, prim: { kind: 'cylinder', segments }, at, size, slot, ...o })
const lathe = (name: string, sides: number, profile: readonly Pt[], at: Vec3, size: Vec3, slot: string, o: Opts = {}): Part => ({ name, prim: { kind: 'lathe', sides, profile }, at, size, slot, ...o })
const glow: Opts = { shader: 'unlit' }
/** Rotates a part's +y onto local −z (a tube, a collar, a disc facing out). */
const OUT: Vec3 = [-Math.PI / 2, 0, 0]

const NOTE = '[proposal] station exterior, Q88 (owner 2026-12-05)'
const DEF = { collider: { mode: 'none' as const }, instancing: 'batch' as const, note: NOTE }

// ─── Dimensions (from the one shape spec, `universe/stationShape.ts`) ───────────────────────────────────────────────

export const EXTERIOR = {
  ring: { y: RING.y, r: RING.r, segments: RING.segments, module: RING.module as Vec3 },
  spokes: SPOKES,
  docks: DOCKS,
  /**
   * The dock: hall, apron, the arm's run out from the hall's face (z), the collar's outer diameter, and the arm's height
   * above the dock's base: the spoke's centreline (`RING.y`), so the passage runs straight through (Q115). The arm is
   * the spokes' tube (Q116).
   */
  dock: { hall: [28, 11, 14] as Vec3, apron: [48, 1, 30] as Vec3, armZ: [-14, -32] as const, collar: 8, armY: RING.module[1] / 2, arm: RING.spokeTube },
} as const

/** A ring segment's length: the 32-gon's side at the module centreline, so segments meet at the polygon's vertices. */
export const SEGMENT_LEN = 2 * EXTERIOR.ring.r * Math.tan(Math.PI / EXTERIOR.ring.segments)

/** A docking collar's body: a short thick tube. */
const COLLAR: readonly Pt[] = [[0.3, 0], [0.5, 0], [0.5, 1], [0.3, 1]]

// ─── Helpers ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * A straight member from `a` to `b` in the x–y plane at depth `z` (a truss chord or diagonal): a box `t` thick standing
 * on `a`, turned about z. `rot` z = α turns the box's +y to (−sin α, cos α).
 */
function memberXY(name: string, a: Pt, b: Pt, z: number, t: number, slot: string): Part {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  return box(name, [a[0], a[1], z], [t, Math.hypot(dx, dy), t], slot, { rot: [0, 0, Math.atan2(-dx, dy)] })
}

/** The same in the y–z plane at `x`: `rot` x = β turns +y to (0, cos β, sin β). Points are [z, y]. */
function memberZY(name: string, a: Pt, b: Pt, x: number, t: number, slot: string): Part {
  const [dz, dy] = [b[0] - a[0], b[1] - a[1]]
  return box(name, [x, a[1], a[0]], [t, Math.hypot(dz, dy), t], slot, { rot: [Math.atan2(dz, dy), 0, 0] })
}

/**
 * A Warren truss in the x–y plane at depth `z`, from x0 to x1 between heights y0 and y1: two chords and `bays`
 * alternating diagonals, caution yellow (structure, style guide §2c).
 */
function warrenXY(prefix: string, x0: number, x1: number, y0: number, y1: number, z: number, bays: number, t: number): Part[] {
  const len = x1 - x0
  const parts: Part[] = [
    box(`${prefix}ChordLo`, [(x0 + x1) / 2, y0 - t / 2, z], [len, t, t], 'tmpl.code.caution'),
    box(`${prefix}ChordHi`, [(x0 + x1) / 2, y1 - t / 2, z], [len, t, t], 'tmpl.code.caution'),
  ]
  for (let k = 0; k < bays; k++) {
    const xa = x0 + (k * len) / bays
    const xb = x0 + ((k + 1) * len) / bays
    parts.push(k % 2 ? memberXY(`${prefix}Diag${k}`, [xa, y1], [xb, y0], z, t, 'tmpl.code.caution') : memberXY(`${prefix}Diag${k}`, [xa, y0], [xb, y1], z, t, 'tmpl.code.caution'))
  }
  return parts
}

/**
 * A yellow EVA handrail along z from `za` to `zb` at (x, y) (Q119; ISS rails are yellow-painted aluminium): the rail
 * and a standoff every `every` m down to the surface `drop` m below it (toward −y, or toward x when `side` is set).
 */
function railZ(name: string, x: number, y: number, za: number, zb: number, every: number, drop: [number, number]): Part[] {
  const len = Math.abs(zb - za)
  const parts: Part[] = [box(name, [x, y, (za + zb) / 2], [0.25, 0.25, len], 'tmpl.code.caution')]
  const n = Math.max(1, Math.floor(len / every))
  for (let k = 0; k <= n; k++) {
    const z = za + ((zb - za) * k) / n
    parts.push(box(`${name}Post${k}`, [x - drop[0] / 2, y - drop[1], z], [Math.max(0.15, Math.abs(drop[0])), Math.max(0.15, drop[1]), 0.15], 'tmpl.code.caution'))
  }
  return parts
}

/** A box on facet `f` of a prism: `along` m along its tangent from its middle, `out` m out from the axis (its centre). */
function onFacet(name: string, f: Facet, out: number, along: number, y: number, size: Vec3, slot: string, o: Opts = {}): Part {
  const [nx, nz] = f.n
  const [tx, tz] = f.t
  return box(name, [out * nx + along * tx, y, out * nz + along * tz], size, slot, { ...o, rot: [0, f.rotY, 0] })
}

// ─── The core ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A turned part with the decks' facet phase (its faces on the hull's facets, `LATHE_YAW`). */
const turned = (name: string, profileM: readonly Pt[], slot: string, o: Opts = {}): Part => {
  const y0 = Math.min(...profileM.map(([, y]) => y))
  const y1 = Math.max(...profileM.map(([, y]) => y))
  const D = 2 * Math.max(...profileM.map(([r]) => r))
  return lathe(name, SIDES, profileM.map(([r, y]) => [r / D, (y - y0) / (y1 - y0)] as Pt), [0, y0, 0], [D, y1 - y0, D], slot, { ...o, rot: [0, LATHE_YAW, 0] })
}

/** Vertex radius of each deck drum's cladding (what the turned parts meet). */
const drumR = DECK_DRUMS.map((d) => vertexRadius(outerApothem(d.apothem)))
const STRIP_DASHES = 5

/**
 * The technical tower under the deck section: one turned profile (bottom first) from the spire's neck up to the deck
 * section's floor, its top at the wide drum's cladding; seam rings; the spire at the bottom (the solar arrays are on the
 * ring, `ringSolar`).
 * No window bands: nobody lives in it, and a lit band outside means a window strip inside.
 */
export function coreTower(): EntityDef {
  const bot = CORE.towerBottom
  // Q150: the turned body is hardware grey; the plates over drums A–C (`corePlating`) leave it showing as seams
  const parts: Part[] = [turned('tower', [...towerProfile(), [0, CORE.towerTop]], 'tmpl.metal')]
  const rings: [number, number][] = [[58, bot + 90], [58, bot + 110], [70, bot + 160], [70, bot + 185], [84, bot + 250], [84, bot + 280]]
  for (const [i, [r, y]] of rings.entries()) parts.push(turned(`seamRing${i}`, [[r + 0.4, y], [r + 0.4, y + 0.8]], 'tmpl.recess'))
  // Q119: radiators, fins edge-on to the ring's plane (a station that makes power must shed heat; the ISS's turn
  // edge-on to the Sun): 4 radial fins on drum B, between the spokes' bearings, a dark manifold at each root.
  // Q122 (owner 2026-12-05: "Keep, restyle"): hardware grey, not hull white, with a dark rib every 5.5 m
  for (let k = 0; k < 4; k++) {
    const b = (k + 0.5) * (Math.PI / 2)
    const [nx, nz] = [Math.sin(b), Math.cos(b)]
    const r0 = 70
    const fin: Vec3 = [0.8, 66, 46]
    parts.push(box(`radiator${k}`, [nx * (r0 + fin[2] / 2), bot + 140, nz * (r0 + fin[2] / 2)], fin, 'tmpl.metal', { rot: [0, b, 0] }))
    parts.push(box(`radiatorRoot${k}`, [nx * (r0 + 1), bot + 138, nz * (r0 + 1)], [3, 70, 3], 'tmpl.recess', { rot: [0, b, 0] }))
    for (let j = 1; j < 12; j++) parts.push(box(`radiatorRib${k}-${j}`, [nx * (r0 + fin[2] / 2), bot + 140 + j * 5.5, nz * (r0 + fin[2] / 2)], [1.2, 0.8, fin[2]], 'tmpl.recess', { rot: [0, b, 0] }))
  }
  parts.push(cyl('spire', 8, [0, bot - CORE.spire + 4, 0], [4, CORE.spire - 4, 4], 'tmpl.metal'), cyl('spireTip', 8, [0, bot - CORE.spire, 0], [1.6, 4, 1.6], 'tmpl.recess'))
  return { def: 'ext.core.tower', parts, ...DEF }
}

/** The tower's outline (r, y) m, bottom first, from the axis at the bottom neck up to the deck section's floor. */
export function towerProfile(): Pt[] {
  const top = CORE.towerTop
  const bot = CORE.towerBottom
  const R = drumR[0]!
  return [
    [0, bot], [10, bot], [10, bot + 18], // bottom neck
    [48, bot + 64], // lower cone
    [58, bot + 68], [58, bot + 130], // drum A
    [70, bot + 136], [70, bot + 210], // drum B
    [84, bot + 216], [84, top - 34], // drum C
    [R, top - 14], [R, top], // shoulder up to the deck section
  ]
}

/**
 * The whole core's outer outline (r, y) m, bottom first: the tower, the deck drums' cladding (one drum since Q126; a step
 * between drums when there are more), the cone up to the cap. A 16-sided lathe of it (`LATHE_YAW`) is the core's hull for
 * a hit test (the orbit view's hull stop).
 */
export function coreOutline(): Pt[] {
  const drums: Pt[] = []
  DECK_DRUMS.forEach((d, i) => {
    if (i > 0) drums.push([drumR[i]!, DECK_DRUMS[i - 1]!.y1])
    drums.push([drumR[i]!, d.y1])
  })
  return [...towerProfile(), ...drums, [vertexRadius(CORE.capRadius), CORE.coneTop], [0, CORE.coneTop]]
}

/** The window strips (y0, y1) a deck drum carries, station frame. */
export function stripsOf(drum: DeckDrum): [number, number][] {
  return drum.decks.map((d) => [d * DECK_PITCH + WINDOW.sill, d * DECK_PITCH + WINDOW.head])
}

/**
 * The deck section's skin: panel-white cladding over the hull on every facet, open at each deck's window strip, a dark
 * reveal above and below the strip, a cyan dash line under it and a seam down each facet; the step between the drums
 * and the cone up to the glazed cap. The hull itself (colliders, the inside face, the glass) is the decks' own
 * (`station/sectorLayout.ts`), at the same facets: this is its outside.
 */
export function coreSkin(): EntityDef {
  const parts: Part[] = []
  DECK_DRUMS.forEach((drum, i) => {
    const a = drum.apothem + HULL_T // the hull's outer face
    const len = facetLength(outerApothem(drum.apothem)) + 0.05
    const strips = stripsOf(drum)
    // the runs of solid cladding between the strips
    const runs: [number, number][] = []
    let y = drum.y0
    for (const [s0, s1] of strips) {
      runs.push([y, s0])
      y = s1
    }
    runs.push([y, drum.y1])
    for (const f of facets(a)) {
      runs.forEach(([y0, y1], j) => parts.push(onFacet(`clad${i}-${f.k}-${j}`, f, a + CLAD_T / 2, 0, y0, [len, y1 - y0, CLAD_T], 'tmpl.panel')))
      parts.push(onFacet(`seam${i}-${f.k}`, f, a + CLAD_T + 0.1, 0, drum.y0 + 0.5, [0.7, drum.y1 - drum.y0 - 1, 0.3], 'tmpl.recess'))
      strips.forEach(([s0, s1], j) => {
        parts.push(onFacet(`revealLo${i}-${f.k}-${j}`, f, a + CLAD_T + 0.15, 0, s0 - 0.35, [len, 0.35, 0.3], 'tmpl.recess'))
        parts.push(onFacet(`revealHi${i}-${f.k}-${j}`, f, a + CLAD_T + 0.15, 0, s1, [len, 0.35, 0.3], 'tmpl.recess'))
        for (let n = 0; n < STRIP_DASHES; n++) {
          const u = ((n + 0.5) / STRIP_DASHES - 0.5) * len * 0.86
          parts.push(onFacet(`dash${i}-${f.k}-${j}-${n}`, f, a + CLAD_T + 0.3, u, s0 - 1.05, [(len * 0.86) / STRIP_DASHES - 1.6, 0.4, 0.2], 'tmpl.glow.cyan', glow))
        }
      })
    }
  })
  // a step between drums: the wider drum's roof round the narrower one (none since Q126: one drum)
  for (let i = 1; i < DECK_DRUMS.length; i++) {
    const y = DECK_DRUMS[i - 1]!.y1
    parts.push(turned(i === 1 ? 'stepRim' : `stepRim${i}`, [[drumR[i]!, y - 0.4], [drumR[i - 1]!, y - 0.4], [drumR[i - 1]!, y], [drumR[i]!, y]], 'tmpl.panelB'))
  }
  // the cone over deck 3's roof up to the glazed cap: open underneath, so the transparent ceiling still shows the sky
  const top = DECK_DRUMS.length - 1
  parts.push(turned('cone', [[drumR[top]!, DECK_DRUMS[top]!.y1], [CORE.capRadius, CORE.coneTop]], 'tmpl.panel'))
  return { def: 'ext.core.skin', parts, ...DEF }
}

/** The glazed cap over the atrium (ref 15's dome, faceted): open underneath like the cone. */
export function coreCap(): EntityDef {
  const cover = Math.PI / 3
  const s = CORE.capRadius / (0.5 * Math.sin(cover))
  const rimY = 0.5 + 0.5 * Math.cos(cover)
  return {
    def: 'ext.core.cap',
    parts: [{ name: 'cap', prim: { kind: 'cap', sides: SIDES, rings: 4, cover }, at: [0, CORE.coneTop - rimY * s, 0], size: [s, s, s], slot: 'tmpl.glass', shader: 'glass', opacity: 0.3, rot: [0, LATHE_YAW, 0] }],
    ...DEF,
  }
}

/**
 * The window strips' glass, for views that show the station without its decks (the orbit view, the exterior scene):
 * dark-tinted panes in the strips. The station scene has the decks' own glass there and leaves this set out.
 */
export function coreGlazing(): EntityDef {
  const parts: Part[] = []
  DECK_DRUMS.forEach((drum, i) => {
    const a = drum.apothem + HULL_T
    for (const f of facets(a)) for (const [j, [s0, s1]] of stripsOf(drum).entries()) parts.push(onFacet(`pane${i}-${f.k}-${j}`, f, a + 0.05, 0, s0, [facetLength(a) + 0.05, s1 - s0, 0.1], 'tmpl.glass', { shader: 'glass', opacity: 0.55 }))
  })
  return { def: 'ext.core.glazing', parts, ...DEF }
}

/** The ring modules' band glass, both long faces: the core panes' look (owner 2026-12-08, one window style). */
export function ringGlazing(): EntityDef {
  const [w, h, d] = EXTERIOR.ring.module
  const [w0, w1] = RING_WINDOW.map((v) => v - (RING.y - h / 2))
  const pane = (side: string, z: number, f: number): Part => box(`pane${side}`, [0, w0, z + f * 0.4], [w - 8, w1 - w0, 0.1], 'tmpl.glass', { shader: 'glass', opacity: 0.55 })
  return { def: 'ext.ring.glazing', parts: [pane('Out', -d / 2, -1), pane('In', d / 2, 1)], ...DEF }
}

// ─── The technical ring ──────────────────────────────────────────────────────────────────────────────────────────────

/**
 * One segment of the ring: origin on the module's base at the segment's middle, x along the ring, −z outward. A dark
 * module shell, a lit window slot on each long face, caution trusses above and below, a joint node at its +x end
 * (the next segment's −x end meets it there).
 */
export function ringSegment(): EntityDef {
  const L = SEGMENT_LEN
  const [w, h, d] = EXTERIOR.ring.module
  const parts: Part[] = [
    { name: 'module', prim: { kind: 'extrude', outline: chamferOutline(w, h, 1.4) }, at: [0, 0, 0], size: [w, h, d], slot: 'tmpl.ext.module' },
    cyl('node', 12, [L / 2, -4.5, 0], [12, h + 9, 12], 'tmpl.recess'),
    cyl('nodeCollar', 12, [L / 2, h / 2 - 1.5, 0], [13.2, 3, 13.2], 'tmpl.panelB'),
  ]
  for (const [side, z] of [['Out', -d / 2], ['In', d / 2]] as const) {
    const f = side === 'Out' ? -1 : 1 // which way the face looks
    // the window band at the ring corridor's eye height (`RING_WINDOW`; the module's base is at RING.y − h/2): the box's
    // base is its `at`, so the slot stands from the band's foot
    const [w0, w1] = RING_WINDOW.map((v) => v - (RING.y - h / 2))
    parts.push(box(`slot${side}`, [0, w0, z + f * 0.15], [w - 8, w1 - w0, 0.4], 'tmpl.recess'))
    // one window style (owner 2026-12-08: "the windows need to carry one style, use stations for now"; his pick, the
    // central body's glazed band): the core strip's parts on the band. Its glass is `ringGlazing` (the glazing set);
    // dark reveals above and below, mullions on the quilt's seams, a cyan dash line under it; nothing lit in the band
    const len = w - 8
    parts.push(box(`revealLo${side}`, [0, w0 - 0.35, z + f * 0.35], [len, 0.35, 0.3], 'tmpl.recess'))
    parts.push(box(`revealHi${side}`, [0, w1, z + f * 0.35], [len, 0.35, 0.3], 'tmpl.recess'))
    for (let n = 1; n < 8; n++) {
      const x = -w / 2 + (n * w) / 8
      if (Math.abs(x) < len / 2) parts.push(box(`mullion${side}${n}`, [x, w0, z + f * 0.5], [0.25, w1 - w0, 0.3], 'tmpl.recess'))
    }
    for (let n = 0; n < STRIP_DASHES; n++) {
      const u = ((n + 0.5) / STRIP_DASHES - 0.5) * len * 0.86
      parts.push(box(`stripDash${side}${n}`, [u, w0 - 1.05, z + f * 0.4], [(len * 0.86) / STRIP_DASHES - 1.6, 0.4, 0.2], 'tmpl.glow.cyan', glow))
    }
    // trusses on the long edges, above and below the module, node to node
    parts.push(...warrenXY(`truss${side}Hi`, -L / 2, L / 2, h + 0.4, h + 4.4, z * 0.82, 10, 0.7))
    parts.push(...warrenXY(`truss${side}Lo`, -L / 2, L / 2, -4.4, -0.4, z * 0.82, 10, 0.7))
  }
  // Q119: the module's skin in a quilted grid, both long faces (vertical seams every 6 m, one horizontal seam)
  for (const z of [-d / 2 - 0.1, d / 2 + 0.1]) {
    for (let n = 1; n < 8; n++) parts.push(box(`quilt${z < 0 ? 'Out' : 'In'}${n}`, [-w / 2 + (n * w) / 8, 1, z], [0.25, h - 2, 0.2], 'tmpl.recess'))
    parts.push(box(`quiltSeam${z < 0 ? 'Out' : 'In'}`, [0, h * 0.75, z], [w - 2, 0.25, 0.2], 'tmpl.recess'))
  }
  // rungs across the ring between the two truss planes, top and bottom
  for (let k = 0; k <= 10; k += 2) {
    const x = -L / 2 + (k * L) / 10
    parts.push(box(`rungHi${k}`, [x, h + 4.4 - 0.7, 0], [0.7, 0.7, d * 0.82], 'tmpl.code.caution'))
    parts.push(box(`rungLo${k}`, [x, -4.4, 0], [0.7, 0.7, d * 0.82], 'tmpl.code.caution'))
  }
  return { def: 'ext.ring.segment', parts, ...DEF }
}

/**
 * The solar wing (Q117, owner 2026-12-05: "reduce the number per section to 2 or 3 … So we'll have 4 wings, but
 * longer"): `bodies` station body lengths long (spire tip to cap, `STATION_BODY_M`), 2 panels a section (one blanket
 * each side of the mast, as an ISS wing), each panel's size (along the ring × out), m `[proposal]`.
 */
export const SOLAR = (() => {
  const panel: [number, number] = [18, 16]
  const gap = 1.2
  const bodies = 2
  return { bodies, panel, gap, root: 6, sections: Math.floor((bodies * STATION_BODY_M) / (panel[1] + gap)) } as const
})()

/** A wing's length along its mast, from its root joint to its tip, m (≈ 2 body lengths). */
export const WING_LEN = SOLAR.sections * (SOLAR.panel[1] + SOLAR.gap)

/**
 * Q151: a mount carries two wings side by side; each mast sits this far either side of the mount's middle, so the two
 * inner blankets meet on it with no gap (a wing is a blanket either side of its mast, 1.2 m off it).
 */
export const WING_X = SOLAR.panel[0] + 1.2
/** The mount on the ring module's outer face: along the ring × high × out, m. */
export const SOLAR_MOUNT: [number, number, number] = [4 * WING_X + 6, 7, 4]

/**
 * A solar mount on a ring segment (same origin as `ringSegment`: the module's base at its middle, −z outward). Q151: a
 * grey mount box on the module's outer face holds two wings side by side, parallel, their masts `WING_X` either side of
 * the middle; each wing is a root joint, a mast straight out at mid-height with caution bands every 8 sections, a tip
 * cap, and the panels in sections, one blanket each side of the mast (dark frames holding panel-grey cells the star
 * lights warm, §7, a grey back sheet under each). The two inner blankets meet on the middle: one array 4 blankets wide.
 * Spreader bars tie the two masts every 8 sections. Flat in the ring's plane.
 */
export function ringSolar(): EntityDef {
  const [, h, d] = EXTERIOR.ring.module
  const [pw, pd] = SOLAR.panel
  const [mw, mh, md] = SOLAR_MOUNT
  const y = h / 2
  const z0 = -d / 2 - SOLAR.root
  const len = WING_LEN
  const parts: Part[] = [box('mount', [0, y - mh / 2, -d / 2 - md / 2], [mw, mh, md], 'tmpl.metal'), box('mountBand', [0, y - mh / 2 - 0.6, -d / 2 - md - 0.3], [mw - 2, 1.2, 0.6], 'tmpl.code.caution')]
  for (const [w, wx] of [['A', -WING_X], ['B', WING_X]] as const) {
    parts.push(
      cyl(`root${w}`, 8, [wx, y, -d / 2 - md], [3.2, SOLAR.root - md, 3.2], 'tmpl.metal', { rot: OUT }),
      box(`mast${w}`, [wx, y - 1, z0 - len / 2], [2, 2, len], 'tmpl.metal'),
      box(`mastTip${w}`, [wx, y - 1.5, z0 - len - 1.5], [3, 3, 3], 'tmpl.recess'),
    )
    for (let k = 0; k <= SOLAR.sections; k += 8) parts.push(box(`mastBand${w}${k}`, [wx, y - 1.15, z0 - k * (pd + SOLAR.gap)], [2.3, 2.3, 1.2], 'tmpl.code.caution'))
    for (const side of [-1, 1]) {
      for (let k = 0; k < SOLAR.sections; k++) {
        const x = wx + side * (1.2 + pw / 2)
        const z = z0 - SOLAR.gap / 2 - pd / 2 - k * (pd + SOLAR.gap)
        const s = `${w}${side < 0 ? 'W' : 'E'}`
        parts.push(box(`panel${s}${k}Frame`, [x, y - 0.2, z], [pw, 0.4, pd], 'tmpl.recess'))
        // owner 2026-12-08: "can we make solar panels at least black if not black reflective to sun?"
        parts.push(box(`panel${s}${k}Cells`, [x, y + 0.2, z], [pw - 1.4, 0.25, pd - 1.4], 'tmpl.ext.solarCell', { shader: 'gloss' }))
        // Q123: the blanket's back, grey: under the space ramp the away side goes near-black and the dark frame alone
        // vanished against space (the wings showed as their masts only)
        parts.push(box(`panel${s}${k}Back`, [x, y - 0.35, z], [pw - 0.4, 0.15, pd - 0.4], 'tmpl.metal'))
      }
    }
  }
  // spreader bars between the two masts, under the blankets
  for (let k = 4; k < SOLAR.sections; k += 8) parts.push(box(`spreader${k}`, [0, y - 1.9, z0 - k * (pd + SOLAR.gap)], [2 * WING_X, 0.8, 0.8], 'tmpl.metal'))
  return { def: 'ext.ring.solar', parts, ...DEF }
}

/** Ring segments that carry a solar mount: the 4 at the mounts' bearings (Q151: segments 4, 12, 20, 28), two wings each. */
export function solarSegments(): number[] {
  const { segments } = EXTERIOR.ring
  return WINGS.map((t) => Math.round((t / (2 * Math.PI)) * segments) % segments)
}

/**
 * A spoke: a transfer tube from the core to the ring, origin on the station axis at the ring's height, −z outward.
 * Panel-grey tube, collars at both ends, caution side trusses, cyan passage dashes on top (passage open).
 */
export function spoke(): EntityDef {
  const z0 = -(outerApothem(DECK_DRUMS[0]!.apothem) - 2) // from inside the wide drum's cladding
  const z1 = -(EXTERIOR.ring.r - EXTERIOR.ring.module[2] / 2) - 0.5 // half a metre into the module
  const len = z0 - z1
  const parts: Part[] = [
    cyl('tube', 12, [0, 0, z0], [RING.spokeTube, len, RING.spokeTube], 'tmpl.panelB', { rot: OUT }),
    cyl('collarCore', 12, [0, 0, z0 - 2], [10, 4, 10], 'tmpl.panel', { rot: OUT }),
    cyl('collarRing', 12, [0, 0, z1 + 4], [10, 4, 10], 'tmpl.panel', { rot: OUT }),
  ]
  const bays = 14
  for (const x of [-3.9, 3.9]) {
    const tag = x < 0 ? 'W' : 'E'
    parts.push(box(`chordHi${tag}`, [x, 3.15, (z0 + z1) / 2], [0.7, 0.7, len], 'tmpl.code.caution'))
    parts.push(box(`chordLo${tag}`, [x, -3.85, (z0 + z1) / 2], [0.7, 0.7, len], 'tmpl.code.caution'))
    for (let k = 0; k < bays; k++) {
      const za = z0 - (k * len) / bays
      const zb = z0 - ((k + 1) * len) / bays
      parts.push(k % 2 ? memberZY(`diag${tag}${k}`, [za, 3.15], [zb, -3.5], x, 0.6, 'tmpl.code.caution') : memberZY(`diag${tag}${k}`, [za, -3.5], [zb, 3.15], x, 0.6, 'tmpl.code.caution'))
    }
  }
  for (let k = 1; k < bays; k++) parts.push(box(`pass${k}`, [0, RING.spokeTube / 2 - 0.05, z0 - (k * len) / bays], [1, 0.3, 3], 'tmpl.glow.cyan', glow))
  // handrails along the tube's shoulders, 0.4 m off its skin (Q119)
  const s = (RING.spokeTube / 2 + 0.4) * Math.SQRT1_2
  for (const x of [-s, s]) parts.push(...railZ(`rail${x < 0 ? 'W' : 'E'}`, x, s, z0 - 3, z1 + 6, 10, [0, 0.4]))
  return { def: 'ext.spoke', parts, ...DEF }
}

/**
 * Antennas (Q119), on a ring segment (same origin as `ringSegment`): a dish on a short boom on the module's roof, and
 * two whips. The dish faces the module's outside (−z) and up.
 */
export function ringAntenna(): EntityDef {
  const [, h] = EXTERIOR.ring.module
  const top = h + 4.4
  return {
    def: 'ext.ring.antenna',
    parts: [
      cyl('boom', 8, [0, top, 0], [1.2, 8, 1.2], 'tmpl.metal'),
      cyl('gimbal', 8, [0, top + 8, 0], [2.4, 1.6, 2.4], 'tmpl.recess'),
      { name: 'dish', prim: { kind: 'cap', sides: 12, rings: 3, cover: Math.PI / 3 }, at: [0, top + 9.2, -1.5], size: [9, 9, 9], slot: 'tmpl.panel', rot: [-Math.PI * 0.75, 0, 0] },
      cyl('feed', 6, [0, top + 9.6, -1.6], [0.3, 4, 0.3], 'tmpl.metal', { rot: [-Math.PI / 4, 0, 0] }),
      cyl('whipW', 6, [-14, top, 4], [0.25, 12, 0.25], 'tmpl.metal'),
      cyl('whipE', 6, [14, top, -4], [0.25, 9, 0.25], 'tmpl.metal'),
    ],
    ...DEF,
  }
}

/** Ring segments with antennas: between a dock (segment 0, 16) and its nearest wing (3, 19), two of them (opposite). */
export const ANTENNA_SEGMENTS = [2, 18] as const

// ─── The docks ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** Collar states: 'ready' (green lamps, the arm's passage lit cyan) or 'locked' (red lamps, the arm dark). */
export type CollarState = 'ready' | 'locked'

/** The docking target cross's standoff from the collar face, m (owner 2026-12-08: "the post is shorter"; was 1.4). */
export const TARGET_POST_M = 0.1

/** How far the collar's status lamps stand off its face, m: just above the face ring's 0.08 m there, so a mated iris clears them. */
export const LAMP_PROUD_M = 0.12

/** A docking arm and its collar at x, from the hall's face out to `armZ[1]`: the spokes' tube (Q116). */
function dockingArm(prefix: string, x: number, y: number, state: CollarState): Part[] {
  const [za, zb] = EXTERIOR.dock.armZ
  const C = EXTERIOR.dock.collar
  const A = EXTERIOR.dock.arm
  const parts: Part[] = [
    cyl(`${prefix}Arm`, 12, [x, y, za], [A, za - zb, A], 'tmpl.panelB', { rot: OUT }),
    lathe(`${prefix}Collar`, 12, COLLAR, [x, y, zb], [C, 2.6, C], 'tmpl.panel', { rot: OUT }),
    { name: `${prefix}Face`, prim: { kind: 'ring', sides: 12, inner: 0.34, outer: 0.5, lift: 0.12 }, at: [x, y, zb - 2.6], size: [C + 0.6, 1, C + 0.6], slot: 'tmpl.code.caution', rot: OUT },
    cyl(`${prefix}Port`, 12, [x, y, zb - 2.3], [C * 0.6, 0.5, C * 0.6], 'tmpl.recess', { rot: OUT }),
  ]
  // four status lamps round the collar's face (style guide §5: 3–8 cm chips indoors; here 0.6 m, read at 50 m)
  const lamp = state === 'ready' ? 'tmpl.glow.green' : 'tmpl.glow.red'
  for (let k = 0; k < 4; k++) {
    const a = (k + 0.5) * (Math.PI / 2)
    // proud of the face by LAMP_PROUD_M (0.3 until 2026-12-08, when a mated iris needed the face clear)
    parts.push(box(`${prefix}Lamp${k}`, [x + Math.cos(a) * C * 0.42, y + Math.sin(a) * C * 0.42 - 0.3, zb - 2.6 - LAMP_PROUD_M + 0.15], [0.6, 0.6, 0.3], lamp, glow))
  }
  if (state === 'ready') for (let k = 0; k < 5; k++) parts.push(box(`${prefix}Pass${k}`, [x, y + A / 2 - 0.05, za - 2 - k * 3.6], [0.5, 0.3, 2], 'tmpl.glow.cyan', glow))
  // Q119: handrails along the arm's shoulders; approach lamps along its flanks (the dock's axis, ours for readability);
  // a centreline docking target beside the collar (a cross on a standoff over a dark plate, as on the ISS's ports)
  const s = (A / 2 + 0.4) * Math.SQRT1_2
  for (const sx of [-1, 1]) parts.push(...railZ(`${prefix}Rail${sx < 0 ? 'W' : 'E'}`, x + sx * s, y + s, za - 1, zb + 1, 6, [0, 0.4]))
  for (let k = 0; k < 6; k++) for (const sx of [-1, 1]) parts.push(box(`${prefix}Approach${sx < 0 ? 'W' : 'E'}${k}`, [x + sx * (A / 2 + 0.1), y - 0.3, za - 1.5 - k * 3], [0.3, 0.6, 0.6], 'tmpl.glow.cyan', glow))
  const tx = x + C / 2 + 2.2
  const tz = zb - 2.6
  // The cross's post: 1.4 m until 2026-12-08, when a berthed yacht's flank needed the room (owner: "the post is
  // shorter"; the Tern's iris meets the collar, its hull frames stand 0.95 m proud of the iris)
  const post = TARGET_POST_M
  parts.push(
    box(`${prefix}TargetPlate`, [tx, y - 1.6, tz + 0.2], [3.2, 3.2, 0.3], 'tmpl.recess'),
    cyl(`${prefix}TargetPost`, 6, [tx, y, tz], [0.35, post, 0.35], 'tmpl.metal', { rot: OUT }),
    box(`${prefix}TargetBarH`, [tx, y - 0.1, tz - post], [2, 0.2, 0.2], 'tmpl.code.caution'),
    box(`${prefix}TargetBarV`, [tx, y - 1, tz - post], [0.2, 2, 0.2], 'tmpl.code.caution'),
  )
  return parts
}

/** A cargo sphere in a caution cradle (§7 "spheres in cradles"), its base on the apron at (x, z). */
function cargoSphere(prefix: string, x: number, z: number): Part[] {
  const S = 6
  const parts: Part[] = [{ name: `${prefix}Sphere`, prim: { kind: 'cap', sides: 12, rings: 6, cover: Math.PI }, at: [x, 1.4, z], size: [S, S, S], slot: 'tmpl.panel' }]
  for (const [i, [dx, dz]] of [[-1, -1], [1, -1], [-1, 1], [1, 1]].entries()) parts.push(box(`${prefix}Post${i}`, [x + dx * 2.2, 0, z + dz * 2.2], [0.5, 2.6, 0.5], 'tmpl.code.caution'))
  parts.push(box(`${prefix}RailA`, [x, 1.1, z - 2.2], [4.9, 0.5, 0.5], 'tmpl.code.caution'))
  parts.push(box(`${prefix}RailB`, [x, 1.1, z + 2.2], [4.9, 0.5, 0.5], 'tmpl.code.caution'))
  return parts
}

/** A zone outline on the apron (style guide §4, docks only): four flat strips round a w × d rectangle at (x, z). */
function zoneOutline(prefix: string, x: number, z: number, w: number, d: number, slot: string): Part[] {
  const t = 0.4
  const y = 0.001
  return [
    box(`${prefix}N`, [x, y, z - d / 2], [w, 0.05, t], slot),
    box(`${prefix}S`, [x, y, z + d / 2], [w, 0.05, t], slot),
    box(`${prefix}W`, [x - w / 2, y, z], [t, 0.05, d], slot),
    box(`${prefix}E`, [x + w / 2, y, z], [t, 0.05, d], slot),
  ]
}

/**
 * Dock `n` (1–4): origin on the ring module's outer face at its base, x along the ring, −z outward. The transfer
 * hall (where people step between the station and a docked craft), the apron in front of it (cargo transfer) and one
 * docking arm over the apron on the spoke's line (Q115): x = 0 at the spoke's height. Its collar is `state`
 * (`[proposal]`: ready).
 */
export function dock(n: 1 | 2 | 3 | 4, state: CollarState = 'ready'): EntityDef {
  const [hw, hh, hd] = EXTERIOR.dock.hall
  const [aw, at, ad] = EXTERIOR.dock.apron
  const yArm = EXTERIOR.dock.armY
  const zf = -hd // the hall's front face
  const parts: Part[] = [
    // the apron and its edge
    box('apron', [0, -at, -ad / 2], [aw, at, ad], 'tmpl.panelB'),
    box('apronEdge', [0, -at - 0.2, -ad - 0.3], [aw + 0.6, at + 0.4, 0.6], 'tmpl.code.caution'),
    box('apronEdgeW', [-aw / 2 - 0.3, -at - 0.2, -ad / 2], [0.6, at + 0.4, ad], 'tmpl.code.caution'),
    box('apronEdgeE', [aw / 2 + 0.3, -at - 0.2, -ad / 2], [0.6, at + 0.4, ad], 'tmpl.code.caution'),
    // struts from the ring's lower truss under the apron's front corners
    ...[-1, 1].map((s) => memberZY(`strut${s < 0 ? 'W' : 'E'}`, [-0.5, -4], [-ad + 1, -at], s * (aw / 2 - 2), 0.8, 'tmpl.code.caution')),
    // the transfer hall
    { name: 'hall', prim: { kind: 'extrude', outline: chamferOutline(hw, hh, 1.2) }, at: [0, 0, zf / 2], size: [hw, hh, hd], slot: 'tmpl.panel' },
    box('hallKick', [0, 0, zf - 0.1], [hw - 2, 1, 0.4], 'tmpl.recess'),
    box('hallBand', [0, 3.2, zf - 0.15], [hw - 3, 2.4, 0.4], 'tmpl.recess'),
    // the apron's cargo door under the arm (people go through the arm), its lit line just under the arm's belly
    box('hallDoor', [0, 0.95, zf - 0.12], [6, 2.9, 0.3], 'tmpl.recess'),
    box('hallDoorLine', [0, 3.95, zf - 0.3], [6, 0.3, 0.2], 'tmpl.glow.cyan', glow),
    box('plate', [-8.5, 8.1, zf - 0.15], [9.4, 2.4, 0.4], 'tmpl.recess'),
    ...stencil('num', `DOCK ${n}`, [-8.5, 8.5, zf - 0.35], 1.6, 'tmpl.code.glyphLight'),
  ]
  // Q119: the hall's skin in a quilted grid (the look of MMOD bumpers and beta-cloth blankets), on its front and sides;
  // a handrail along the front above the arm
  for (let k = 1; k < 7; k++) parts.push(box(`quiltF${k}`, [-hw / 2 + (k * hw) / 7, 6.2, zf - 0.1], [0.25, 9.6, 0.2], 'tmpl.recess'))
  for (const sx of [-1, 1]) {
    for (let k = 1; k < 4; k++) parts.push(box(`quilt${sx < 0 ? 'W' : 'E'}${k}`, [sx * (hw / 2 + 0.1), hh / 2, (k * zf) / 4], [0.2, hh - 1.2, 0.25], 'tmpl.recess'))
    parts.push(box(`quiltSeam${sx < 0 ? 'W' : 'E'}`, [sx * (hw / 2 + 0.1), hh / 2, zf / 2], [0.2, 0.25, hd - 1], 'tmpl.recess'))
  }
  parts.push(box('hallRail', [0, hh - 0.7, zf - 0.55], [hw - 4, 0.25, 0.25], 'tmpl.code.caution'))
  // the window band's lit dashes, either side of the door
  for (let k = 0; k < 6; k++) {
    const x = (k < 3 ? -1 : 1) * (5 + (k % 3) * 3.2)
    parts.push(box(`hallDash${k}`, [x, 3.9, zf - 0.4], [2.4, 0.8, 0.2], 'tmpl.glow.cyan', glow))
  }
  // the guide line from the apron's edge to the door, chevrons pointing in, caution yellow (floor graphic, §4)
  parts.push(box('guide', [0, 0.001, (zf - ad) / 2], [0.6, 0.05, ad + zf], 'tmpl.code.caution'))
  for (let k = 0; k < 3; k++) {
    const z = -ad + 3 + k * 4
    for (const s of [-1, 1]) parts.push(box(`chevron${k}${s < 0 ? 'W' : 'E'}`, [s * 0.9, 0.001, z], [0.5, 0.05, 2.4], 'tmpl.code.caution', { rot: [0, s * 0.7, 0] }))
  }
  // cargo transfer at the apron's two sides: spheres in cradles inside zone outlines, a gantry over the east one
  // (zone outlines: the style guide's red has no paint slot, red stays light only; caution yellow instead)
  for (const [tag, x] of [['W', -17], ['E', 17]] as const) {
    parts.push(...zoneOutline(`zone${tag}`, x, -21.5, 12, 14, 'tmpl.code.caution'))
    parts.push(...cargoSphere(`cargo${tag}0`, x - 2.8, -18))
    parts.push(...cargoSphere(`cargo${tag}1`, x + 2.8, -25))
  }
  for (const z of [-15.5, -28]) {
    parts.push(box(`gantryLegW${z}`, [11.5, 0, z], [0.9, 10, 0.9], 'tmpl.code.caution'))
    parts.push(box(`gantryLegE${z}`, [22.5, 0, z], [0.9, 10, 0.9], 'tmpl.code.caution'))
    parts.push(box(`gantryBeam${z}`, [17, 10, z], [12, 0.9, 0.9], 'tmpl.code.caution'))
  }
  parts.push(box('gantryTrolley', [17, 10.9, -21.75], [3, 1.2, 13.4], 'tmpl.code.caution'))
  // the docking arm over the apron, on the spoke's line
  parts.push(...dockingArm('A', 0, yArm, state))
  return { def: `ext.dock.${n}`, parts, ...DEF, anchors: { apron: [0, 0, -ad + 4], collarA: [0, yArm, EXTERIOR.dock.armZ[1] - 2.6] } }
}

// ─── The whole exterior ──────────────────────────────────────────────────────────────────────────────────────────────

const DOCK_NUMBERS = [1, 2, 3, 4] as const

export function exteriorDefs(): EntityDef[] {
  return [coreTower(), coreSkin(), coreCap(), coreGlazing(), coreEquipment(), corePlating(), ringSegment(), ringGlazing(), ringSolar(), ringAntenna(), spoke(), spokeConduit(), ...DOCK_NUMBERS.map((n) => dock(n))]
}

/** A point at bearing θ (rad from +z toward +x), radius r, height y, and the yaw that turns local −z outward there. */
export function onBearing(theta: number, r: number, y: number): { at: Vec3; yaw: number } {
  return { at: [r * Math.sin(theta), y, r * Math.cos(theta)], yaw: theta + Math.PI }
}

/**
 * Every placement of the exterior in the station frame. All but the strips' glass share one set (`set`) so their parts
 * batch across defs; the glass is `${set}:glazing`, which a view with the decks inside leaves hidden (their own glass
 * fills the strips).
 */
export function exteriorPlacements(set = 'exterior'): Placement[] {
  const { r, y, segments, module } = EXTERIOR.ring
  const base = y - module[1] / 2
  const out: Placement[] = [
    { id: 'ext-tower', def: 'ext.core.tower', set, at: [0, 0, 0] },
    { id: 'ext-skin', def: 'ext.core.skin', set, at: [0, 0, 0] },
    { id: 'ext-cap', def: 'ext.core.cap', set, at: [0, 0, 0] },
    { id: 'ext-equipment', def: 'ext.core.equipment', set, at: [0, 0, 0] },
    { id: 'ext-plating', def: 'ext.core.plating', set, at: [0, 0, 0] },
    { id: 'ext-glazing', def: 'ext.core.glazing', set: `${set}:glazing`, at: [0, 0, 0] },
  ]
  for (let k = 0; k < segments; k++) out.push({ id: `ext-ring#${k}`, def: 'ext.ring.segment', set, ...onBearing((k * 2 * Math.PI) / segments, r, base) })
  for (let k = 0; k < segments; k++) out.push({ id: `ext-ring-glazing#${k}`, def: 'ext.ring.glazing', set: `${set}:glazing`, ...onBearing((k * 2 * Math.PI) / segments, r, base) })
  for (const k of ANTENNA_SEGMENTS) out.push({ id: `ext-antenna#${k}`, def: 'ext.ring.antenna', set, ...onBearing((k * 2 * Math.PI) / segments, r, base) })
  for (const k of solarSegments()) out.push({ id: `ext-solar#${k}`, def: 'ext.ring.solar', set, ...onBearing((k * 2 * Math.PI) / segments, r, base) })
  EXTERIOR.spokes.forEach((theta, k) => out.push({ id: `ext-spoke#${k}`, def: 'ext.spoke', set, ...onBearing(theta, 0, y) }))
  EXTERIOR.spokes.forEach((theta, k) => out.push({ id: `ext-conduit#${k}`, def: 'ext.spoke.conduit', set, ...onBearing(theta, 0, y) }))
  EXTERIOR.docks.forEach((theta, k) => out.push({ id: `ext-dock#${k + 1}`, def: `ext.dock.${k + 1}`, set, ...onBearing(theta, r + module[2] / 2, base) }))
  return out
}

/** Gallery-style info for the exterior scene's HUD. */
export const EXTERIOR_INFO: PropInfo = {
  def: 'ext.*',
  title: 'Station exterior: core, technical ring, docks (Q88)',
  place: 'route',
  why: 'Ref 19 (owner 2026-12-05): a central cylindrical core with conic ends; round it a technical ring for docking and transfers.',
}
