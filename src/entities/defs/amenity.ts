/**
 * Deck 1 amenity props (scene detail grade, deck 1 slice, plan `docs/plans/scene-detail-grade.md` §3; owner orders O61
 * O62 O63 O65, playthrough 2026-12-05): the minibar (a summer café: counter, a fridge, tables and chairs under parasols
 * outside), the bar, the gift shop, the cinema, the security room (lockers, a monitor desk, the isolator), the lounges
 * and the quiet room, the reception's small furniture, the workshop and life support.
 *
 * Boxes and 6/8/12-sided cylinders only, the primitives the rooms already batch, so a kind adds instances, not draw
 * calls (glass and unlit parts likewise reuse the rooms' existing shaders). Colliders by the size rule (plan §4):
 * `bounds` for furniture, `none` for small things. Front = local −z, base at y = 0. Units m. Every look and size is
 * `[proposal]`.
 */
import type { EntityDef, Part, Vec3 } from '../types'
import type { PropInfo } from './stationProps'
import { shell } from './templateKit'

const box = (name: string, at: Vec3, size: Vec3, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'box' }, at, size, slot, ...o })
const cyl = (name: string, segments: 6 | 8 | 12, at: Vec3, size: Vec3, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'cylinder', segments }, at, size, slot, ...o })
const corners = (hx: number, hz: number) => ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sz]) => [sx * hx, sz * hz] as const)
const nd = { collide: false }
const unlit = { collide: false, shader: 'unlit' as const }

const BASE = { collider: { mode: 'bounds' as const }, instancing: 'batch' as const, note: '[proposal] deck 1' }
const SMALL = { collider: { mode: 'none' as const }, instancing: 'batch' as const, note: '[proposal] deck 1' }

// ─── Hospitality: the bar and the minibar ───────────────────────────────────────────────────────────────────────────

/** A bar counter, 2.4 m: a panelled front, a wooden top with a lip, a foot rail, a till and a tap column on the back. */
export function barCounter(): EntityDef {
  return {
    def: 'amen.bar-counter',
    parts: [
      box('body', [0, 0, 0.04], [2.4, 1.02, 0.56], 'prop.amen.counter'),
      box('top', [0, 1.02, 0], [2.5, 0.06, 0.7], 'prop.lodge.wood'),
      ...[-0.8, 0, 0.8].map((x, i) => box(`panel${i}`, [x, 0.18, -0.245], [0.7, 0.66, 0.02], 'prop.amen.counterB', nd)),
      box('kick', [0, 0, -0.24], [2.36, 0.12, 0.04], 'prop.med.dark', nd),
      box('footRail', [0, 0.22, -0.36], [2.3, 0.04, 0.04], 'prop.amen.brass', nd),
      ...[-1, 0, 1].map((x, i) => box(`railFoot${i}`, [x, 0, -0.33], [0.04, 0.22, 0.06], 'prop.amen.brass', nd)),
      box('till', [0.85, 1.08, 0.12], [0.3, 0.16, 0.26], 'prop.med.dark', nd),
      box('tillScreen', [0.85, 1.24, 0.17], [0.24, 0.14, 0.02], 'prop.amen.screen', unlit),
      cyl('tapColumn', 8, [-0.6, 1.08, 0.2], [0.1, 0.36, 0.1], 'prop.amen.brass', nd),
      ...[-0.68, -0.52].map((x, i) => box(`tap${i}`, [x, 1.34, 0.13], [0.03, 0.12, 0.03], 'prop.med.dark', nd)),
    ],
    anchors: { top: [0, 1.08, -0.05] },
    ...BASE,
  }
}

/** A bar stool: a round base, a post, a footring and a padded seat. */
export function barStool(): EntityDef {
  return {
    def: 'amen.bar-stool',
    parts: [
      cyl('base', 12, [0, 0, 0], [0.4, 0.04, 0.4], 'prop.med.dark'),
      cyl('post', 6, [0, 0.04, 0], [0.06, 0.7, 0.06], 'prop.med.chrome'),
      cyl('ring', 12, [0, 0.3, 0], [0.34, 0.03, 0.34], 'prop.med.chrome', nd),
      cyl('seat', 12, [0, 0.72, 0], [0.38, 0.08, 0.38], 'prop.amen.leather'),
    ],
    ...BASE,
  }
}

/** The back bar: a cupboard with a glass-washer door, two shelves of bottles and glasses before a mirror. */
export function backBar(): EntityDef {
  const parts: Part[] = [
    box('cupboard', [0, 0, 0.02], [2.2, 0.9, 0.42], 'prop.amen.counter'),
    box('worktop', [0, 0.9, 0], [2.24, 0.04, 0.46], 'prop.lodge.wood'),
    ...[-0.55, 0.55].map((x, i) => box(`door${i}`, [x, 0.08, -0.195], [1.0, 0.74, 0.02], 'prop.amen.counterB', nd)),
    box('mirror', [0, 1.0, 0.2], [2.1, 1.1, 0.02], 'prop.lodge.mirror', nd),
    box('upright0', [-1.08, 0.94, 0.08], [0.04, 1.2, 0.26], 'prop.lodge.wood'),
    box('upright1', [1.08, 0.94, 0.08], [0.04, 1.2, 0.26], 'prop.lodge.wood'),
    ...[1.32, 1.72].map((y, i) => box(`shelf${i}`, [0, y, 0.08], [2.16, 0.03, 0.26], 'prop.lodge.wood', nd)),
    box('cap', [0, 2.12, 0.06], [2.24, 0.06, 0.3], 'prop.lodge.wood'),
  ]
  const BOTTLES = ['prop.amen.bottleA', 'prop.amen.bottleB', 'prop.amen.bottleC', 'prop.med.amber'] as const
  for (let s = 0; s < 2; s++)
    for (let k = 0; k < 11; k++) {
      const x = -0.95 + k * 0.19
      const h = 0.24 + ((k * 7 + s * 3) % 4) * 0.025
      parts.push(cyl(`bottle${s}.${k}`, 6, [x, 1.35 + s * 0.4, 0.08], [0.07, h, 0.07], BOTTLES[(k + s) % 4], nd))
      parts.push(cyl(`neck${s}.${k}`, 6, [x, 1.35 + s * 0.4 + h, 0.08], [0.025, 0.06, 0.025], BOTTLES[(k + s) % 4], nd))
    }
  for (let k = 0; k < 8; k++) parts.push(cyl(`glass${k}`, 8, [-0.7 + k * 0.2, 0.94, -0.08], [0.07, 0.11, 0.07], 'prop.med.glass', { ...nd, shader: 'glass', opacity: 0.4 }))
  return { def: 'amen.back-bar', parts, ...BASE }
}

/** A coffee machine for a counter top: body, group heads, a steam wand, cups on top. Under 0.35 m both ways (small). */
export function coffeeMachine(): EntityDef {
  return {
    def: 'amen.coffee-machine',
    parts: [
      box('body', [0, 0, 0], [0.34, 0.38, 0.26], 'prop.amen.steel'),
      box('front', [0, 0.1, -0.131], [0.3, 0.22, 0.01], 'prop.amen.red'),
      ...[-0.08, 0.08].map((x, i) => cyl(`group${i}`, 8, [x, 0.16, -0.16], [0.07, 0.05, 0.07], 'prop.med.chrome')),
      box('drip', [0, 0.02, -0.15], [0.28, 0.02, 0.08], 'prop.med.dark'),
      box('wand', [0.15, 0.12, -0.15], [0.015, 0.16, 0.015], 'prop.med.chrome'),
      ...[-0.09, 0, 0.09].map((x, i) => cyl(`cup${i}`, 8, [x, 0.38, 0], [0.07, 0.06, 0.07], 'prop.med.paper')),
    ],
    ...SMALL,
  }
}

/** A glass-fronted drinks fridge (the minibar's little storage), lit inside. */
export function drinksFridge(): EntityDef {
  return {
    def: 'amen.fridge',
    parts: [
      box('body', [0, 0, 0.02], [0.7, 1.9, 0.6], 'prop.amen.steel'),
      box('inside', [0, 0.12, -0.2], [0.6, 1.66, 0.02], 'prop.amen.fridgeLight', unlit),
      ...[0.5, 0.9, 1.3].map((y, i) => box(`shelf${i}`, [0, y, -0.12], [0.6, 0.02, 0.3], 'prop.med.chrome', nd)),
      ...[0.5, 0.9, 1.3].flatMap((y, s) => [-0.2, -0.07, 0.06, 0.19].map((x, k) => cyl(`can${s}.${k}`, 6, [x, y + 0.02, -0.15], [0.07, 0.15, 0.07], (s + k) % 2 ? 'prop.amen.bottleA' : 'prop.amen.red', nd))),
      box('door', [0, 0.1, -0.285], [0.66, 1.72, 0.02], 'prop.med.glass', { ...nd, shader: 'glass', opacity: 0.3 }),
      box('handle', [0.28, 0.8, -0.31], [0.03, 0.4, 0.03], 'prop.med.chrome', nd),
      box('sign', [0, 1.9, -0.28], [0.6, 0.14, 0.02], 'prop.amen.red', nd),
    ],
    ...BASE,
  }
}

/** A round café table: a top on a post and a cross foot. Its `top` takes a parasol pole. */
export function cafeTable(): EntityDef {
  return {
    def: 'amen.cafe-table',
    parts: [
      cyl('top', 12, [0, 0.72, 0], [0.76, 0.04, 0.76], 'prop.amen.tabletop'),
      cyl('edge', 12, [0, 0.7, 0], [0.78, 0.02, 0.78], 'prop.med.chrome', nd),
      cyl('post', 6, [0, 0.05, 0], [0.07, 0.67, 0.07], 'prop.med.dark'),
      box('footX', [0, 0, 0], [0.62, 0.05, 0.08], 'prop.med.dark'),
      box('footZ', [0, 0, 0], [0.08, 0.05, 0.62], 'prop.med.dark'),
    ],
    anchors: { top: [0, 0.76, 0] },
    ...BASE,
  }
}

/** A bistro chair: four legs, a round seat, a bent-back rail. */
export function cafeChair(): EntityDef {
  return {
    def: 'amen.cafe-chair',
    parts: [
      ...corners(0.17, 0.16).map(([x, z], i) => box(`leg${i}`, [x, 0, z], [0.03, 0.45, 0.03], 'prop.amen.chairFrame')),
      cyl('seat', 12, [0, 0.45, 0], [0.42, 0.04, 0.42], 'prop.amen.cane'),
      box('postL', [-0.17, 0.49, 0.17], [0.03, 0.38, 0.03], 'prop.amen.chairFrame'),
      box('postR', [0.17, 0.49, 0.17], [0.03, 0.38, 0.03], 'prop.amen.chairFrame'),
      box('rail', [0, 0.78, 0.18], [0.38, 0.09, 0.03], 'prop.amen.chairFrame'),
    ],
    ...BASE,
  }
}

/**
 * The parasol's pole, standing in a table's `top` (thin: no collider). The canopy is its own kind (`amen.parasol`) on
 * the pole's `top`, so its 2.3 m disc stays above the body band and walls nothing.
 */
export function parasolPole(): EntityDef {
  return { def: 'amen.parasol-pole', parts: [cyl('pole', 6, [0, 0, 0], [0.045, 1.5, 0.045], 'prop.amen.chairFrame')], anchors: { top: [0, 1.5, 0] }, ...SMALL }
}

/** A striped parasol canopy (eight panels, alternating), a finial on top. Stands on its pole's `top`. */
export function parasolCanopy(): EntityDef {
  const parts: Part[] = [cyl('hub', 8, [0, 0, 0], [0.12, 0.12, 0.12], 'prop.amen.chairFrame')]
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    parts.push(box(`panel${k}`, [Math.cos(a) * 0.58, 0.02, Math.sin(a) * 0.58], [1.15, 0.03, 0.9], k % 2 ? 'prop.amen.canvas' : 'prop.amen.canvasB', { rot: [0, -a, 0] }))
  }
  parts.push(cyl('finial', 6, [0, 0.05, 0], [0.06, 0.16, 0.06], 'prop.amen.brass'))
  return { def: 'amen.parasol', parts, ...SMALL }
}

/** A chalk menu board on an A-frame. */
export function menuBoard(): EntityDef {
  return {
    def: 'amen.menu-board',
    parts: [
      box('frameF', [0, 0, -0.12], [0.6, 1.0, 0.04], 'prop.lodge.wood'),
      box('frameB', [0, 0, 0.12], [0.6, 1.0, 0.04], 'prop.lodge.wood'),
      box('slate', [0, 0.32, -0.145], [0.5, 0.6, 0.01], 'prop.amen.slate', nd),
      ...[0.76, 0.66, 0.56, 0.46].map((y, i) => box(`line${i}`, [-0.04 + (i % 2) * 0.05, y, -0.152], [0.32 - (i % 3) * 0.06, 0.02, 0.005], 'prop.med.paper', nd)),
    ],
    ...BASE,
  }
}

// ─── Retail: the gift shop ──────────────────────────────────────────────────────────────────────────────────────────

const GOODS = ['prop.amen.goodA', 'prop.amen.goodB', 'prop.amen.goodC', 'prop.amen.red', 'prop.amen.bottleA'] as const

/** A display table: a low table with boxed souvenirs, mugs and plush toys (zoo visitors). */
export function displayTable(): EntityDef {
  const parts: Part[] = [
    box('top', [0, 0.7, 0], [1.4, 0.05, 0.8], 'prop.lodge.wood'),
    box('skirt', [0, 0.1, 0], [1.3, 0.6, 0.7], 'prop.amen.counterB'),
    box('kick', [0, 0, 0], [1.24, 0.1, 0.64], 'prop.med.dark', nd),
  ]
  for (let k = 0; k < 6; k++) parts.push(box(`box${k}`, [-0.5 + (k % 3) * 0.5, 0.75, k < 3 ? -0.18 : 0.18], [0.24, 0.1 + (k % 2) * 0.06, 0.18], GOODS[k % 5], nd))
  for (let k = 0; k < 4; k++) parts.push(cyl(`mug${k}`, 8, [-0.6 + k * 0.4, 0.75, 0.02], [0.08, 0.1, 0.08], k % 2 ? 'prop.med.paper' : 'prop.amen.goodB', nd))
  // two plush toys: body, head, ears
  for (const [i, x] of [[0, -0.25], [1, 0.3]] as const) {
    parts.push(box(`plushBody${i}`, [x, 0.75, -0.02], [0.16, 0.14, 0.12], 'prop.amen.plush', nd))
    parts.push(box(`plushHead${i}`, [x, 0.89, -0.02], [0.13, 0.11, 0.11], 'prop.amen.plush', nd))
    parts.push(box(`plushEars${i}`, [x, 1.0, -0.02], [0.15, 0.04, 0.04], 'prop.amen.plushB', nd))
  }
  return { def: 'amen.display-table', parts, ...BASE }
}

/** A shop shelf against the wall: four shelves of boxed goods and folded shirts. */
export function shopShelf(): EntityDef {
  const parts: Part[] = [
    box('back', [0, 0, 0.2], [1.8, 1.9, 0.04], 'prop.amen.counterB'),
    box('sideL', [-0.88, 0, 0.02], [0.04, 1.9, 0.4], 'prop.lodge.wood'),
    box('sideR', [0.88, 0, 0.02], [0.04, 1.9, 0.4], 'prop.lodge.wood'),
    box('cap', [0, 1.9, 0.02], [1.84, 0.05, 0.42], 'prop.lodge.wood'),
  ]
  for (let s = 0; s < 4; s++) {
    const y = 0.15 + s * 0.45
    parts.push(box(`board${s}`, [0, y, 0.02], [1.72, 0.03, 0.38], 'prop.lodge.wood', nd))
    for (let k = 0; k < 5; k++) {
      const h = 0.14 + ((k + s * 2) % 3) * 0.06
      parts.push(box(`good${s}.${k}`, [-0.66 + k * 0.33, y + 0.03, 0.02], [0.24, h, 0.26], GOODS[(k + s) % 5], nd))
    }
  }
  return { def: 'amen.shop-shelf', parts, ...BASE }
}

/** The shop counter with a till, a card reader and a bag stand. */
export function shopCounter(): EntityDef {
  return {
    def: 'amen.shop-counter',
    parts: [
      box('body', [0, 0, 0.02], [1.6, 0.95, 0.56], 'prop.amen.counterB'),
      box('top', [0, 0.95, 0], [1.66, 0.05, 0.64], 'prop.lodge.wood'),
      box('kick', [0, 0, -0.24], [1.56, 0.1, 0.04], 'prop.med.dark', nd),
      box('till', [0.45, 1.0, 0.1], [0.32, 0.14, 0.28], 'prop.med.dark', nd),
      box('tillScreen', [0.45, 1.14, 0.15], [0.26, 0.15, 0.02], 'prop.amen.screen', unlit),
      box('reader', [0.05, 1.0, -0.1], [0.08, 0.04, 0.14], 'prop.med.dark', nd),
      box('bags', [-0.5, 1.0, 0.1], [0.36, 0.22, 0.12], 'prop.amen.goodC', nd),
    ],
    anchors: { top: [-0.2, 1.0, 0] },
    ...BASE,
  }
}

/** A postcard spinner: a post, four panels of cards. */
export function postcardRack(): EntityDef {
  const parts: Part[] = [cyl('foot', 8, [0, 0, 0], [0.44, 0.04, 0.44], 'prop.med.dark'), cyl('post', 6, [0, 0.04, 0], [0.04, 1.6, 0.04], 'prop.med.chrome')]
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2
    parts.push(box(`panel${k}`, [Math.cos(a) * 0.12, 0.6, Math.sin(a) * 0.12], [0.02, 0.9, 0.22], 'prop.med.chrome', { ...nd, rot: [0, -a, 0] }))
    for (let r = 0; r < 3; r++) parts.push(box(`card${k}.${r}`, [Math.cos(a) * 0.14, 0.66 + r * 0.28, Math.sin(a) * 0.14], [0.01, 0.15, 0.2], GOODS[(k + r) % 5], { ...nd, rot: [0, -a, 0] }))
  }
  return { def: 'amen.postcard-rack', parts, ...BASE }
}

/** A small 1920s-dressed news stand: scarce paper under a glass veil, with a few journals and a postcard spinner. */
export function newsStand(): EntityDef {
  // Part.at is the BASE point (types.ts): each y below is where the part rests, front faces toward −z.
  // Stack: plinth 0–0.10 → counter 0.10–0.96 → top 0.96–1.03 → case base 1.03–1.07 → paper under the veil 1.07–1.43;
  // posts 1.03–1.86 carry the header 1.86–2.26; header front face at z 0.13, its details sit on it.
  const face = 0.124 // z centre of a 0.012 detail lying on the header's front face (0.13)
  const parts: Part[] = [
    box('plinth', [0, 0, 0.02], [1.68, 0.1, 0.68], 'tmpl.deco.marbleDark'),
    shell('counter', [0, 0.1, 0.02], [1.6, 0.86, 0.6], 0.055, 'tmpl.deco.marble'),
    box('counterReveal', [0, 0.2, -0.286], [1.48, 0.68, 0.012], 'tmpl.deco.marbleDark', nd),
    box('counterPanel', [0, 0.24, -0.298], [1.38, 0.6, 0.012], 'tmpl.deco.marble', nd),
    box('counterInlay', [0, 0.12, -0.286], [1.48, 0.018, 0.012], 'tmpl.deco.brass', nd),
    box('top', [0, 0.96, 0], [1.72, 0.07, 0.72], 'tmpl.deco.stone'),
    box('caseBase', [-0.32, 1.03, -0.02], [0.9, 0.04, 0.5], 'tmpl.deco.marbleDark', nd),
    box('caseBack', [-0.32, 1.07, 0.2], [0.84, 0.36, 0.012], 'tmpl.recess', nd),
    box('caseShelf', [-0.32, 1.07, -0.02], [0.78, 0.012, 0.4], 'tmpl.deco.stone', nd),
    box('newspaperA', [-0.48, 1.082, -0.08], [0.3, 0.03, 0.24], 'tmpl.panelB', nd),
    box('newspaperFoldA', [-0.48, 1.112, -0.08], [0.012, 0.006, 0.24], 'tmpl.recess', nd),
    box('journal', [-0.16, 1.082, -0.02], [0.26, 0.05, 0.2], 'tmpl.deco.stone', { ...nd, rot: [0, 0.08, 0] }),
    // A single tinted pane over the case reads as the glass veil: the paper shows through it.
    box('veil', [-0.32, 1.07, -0.02], [0.86, 0.36, 0.46], 'tmpl.glass', { ...nd, shader: 'glass', opacity: 0.3 }),
    // A compact postcard panel standing on the counter's right end.
    box('postcardPanel', [0.55, 1.03, -0.04], [0.32, 0.44, 0.08], 'tmpl.deco.marbleDark'),
    ...[0, 1, 2].map((k) => box(`postcard${k}`, [0.55, 1.1 + k * 0.12, -0.086], [0.23, 0.09, 0.012], k === 1 ? 'tmpl.panelB' : 'tmpl.deco.stone', nd)),
    box('headerPostL', [-0.63, 1.03, 0.22], [0.06, 0.83, 0.06], 'tmpl.deco.marbleDark'),
    box('headerPostR', [0.63, 1.03, 0.22], [0.06, 0.83, 0.06], 'tmpl.deco.marbleDark'),
    shell('header', [0, 1.86, 0.22], [1.42, 0.4, 0.18], 0.04, 'tmpl.deco.marbleDark'),
    box('headerStep', [0, 2.26, 0.22], [1.12, 0.06, 0.2], 'tmpl.deco.marbleDark'),
    box('headerBrassEdge', [0, 1.92, face], [1.14, 0.02, 0.012], 'tmpl.deco.brass', nd),
    box('lightSlot', [0, 1.97, face], [0.76, 0.06, 0.012], 'tmpl.recess', nd),
    box('accentLine', [0, 1.987, face - 0.006], [0.68, 0.025, 0.012], 'tmpl.glow.cyan', { ...unlit, collide: false }),
  ]

  // No lettering: words are kept for fire doors (docs/ART-STYLE-OBJECTS.md §4). The 1920s counter recipe's brass stepped
  // emblem marks the header instead; the paper under the veil says what is sold.
  parts.push(
    box('emblemBase', [0, 2.06, face], [0.42, 0.025, 0.012], 'tmpl.deco.brass', nd),
    box('emblemMid', [0, 2.1, face], [0.28, 0.025, 0.012], 'tmpl.deco.brass', nd),
    box('emblemTop', [0, 2.14, face], [0.14, 0.025, 0.012], 'tmpl.deco.brass', nd),
  )
  return { def: 'amen.news-stand', parts, anchors: { top: [0, 1.03, 0] }, ...BASE }
}

// ─── Auditorium: the cinema ─────────────────────────────────────────────────────────────────────────────────────────

/** A row of `n` tip-up cinema seats on one beam, armrests between them. Long along x, facing −z. */
export function cinemaRow(n = 6): EntityDef {
  const pitch = 0.58
  const parts: Part[] = [box('beam', [0, 0, 0.05], [n * pitch + 0.1, 0.08, 0.5], 'prop.med.dark')]
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * pitch
    parts.push(box(`seat${i}`, [x, 0.38, -0.05], [0.5, 0.1, 0.48], 'prop.amen.velvet'))
    parts.push(box(`back${i}`, [x, 0.42, 0.2], [0.5, 0.6, 0.1], 'prop.amen.velvet'))
    parts.push(box(`backShell${i}`, [x, 0.4, 0.27], [0.52, 0.64, 0.04], 'prop.med.dark', nd))
  }
  for (let i = 0; i <= n; i++) {
    const x = (i - n / 2) * pitch
    parts.push(box(`arm${i}`, [x, 0.08, 0.02], [0.06, 0.6, 0.5], 'prop.med.dark'))
    parts.push(box(`armPad${i}`, [x, 0.68, 0.02], [0.08, 0.04, 0.46], 'prop.amen.leather', nd))
  }
  return { def: `amen.cinema-row.${n}`, parts, ...BASE }
}

/**
 * The cinema screen: a roll-down screen in a cassette, hung against the outer glass between two speaker columns. Its
 * lower edge is 1.1 m up; the bounds box stands on the floor (the speakers). Raising it for the sky (O65: "can open to
 * events like an eclipse") is a later mechanic `[proposal]`.
 */
export function cinemaScreen(): EntityDef {
  return {
    def: 'amen.cinema-screen',
    parts: [
      box('cassette', [0, 3.55, 0.05], [6.6, 0.22, 0.24], 'prop.med.dark'),
      box('screen', [0, 1.1, 0.06], [6.2, 2.45, 0.02], 'prop.amen.screenWhite', unlit),
      box('bar', [0, 1.06, 0.06], [6.3, 0.05, 0.04], 'prop.med.dark', nd),
      ...[-3.45, 3.45].map((x, i) => box(`speaker${i}`, [x, 0, 0], [0.5, 1.7, 0.4], 'prop.med.dark')),
      ...[-3.45, 3.45].flatMap((x, i) => [0.4, 0.9, 1.35].map((y, k) => cyl(`cone${i}.${k}`, 12, [x, y, -0.2], [0.3, 0.02, 0.3], 'prop.amen.felt', { ...nd, rot: [Math.PI / 2, 0, 0] }))),
    ],
    ...BASE,
  }
}

/** The projector on a stand at the back, its lens toward the screen (−z). */
export function cinemaProjector(): EntityDef {
  return {
    def: 'amen.projector',
    parts: [
      box('cabinet', [0, 0, 0], [0.6, 1.2, 0.6], 'prop.med.dark'),
      box('body', [0, 1.2, 0.02], [0.5, 0.3, 0.6], 'prop.amen.steel'),
      cyl('lens', 8, [0, 1.35, -0.28], [0.16, 0.08, 0.16], 'prop.med.dark', { ...nd, rot: [Math.PI / 2, 0, 0] }),
      box('glow', [0, 1.33, -0.33], [0.1, 0.06, 0.01], 'prop.amen.screenWhite', unlit),
      ...[-0.15, 0.15].map((x, i) => cyl(`reel${i}`, 12, [x, 1.5, 0.1], [0.36, 0.04, 0.36], 'prop.med.chrome', { ...nd, rot: [0, 0, Math.PI / 2] })),
    ],
    ...BASE,
  }
}

// ─── Security: the guard room ───────────────────────────────────────────────────────────────────────────────────────

/** A bank of four steel lockers with vents, handles and name cards. */
export function lockers(): EntityDef {
  const parts: Part[] = [box('body', [0, 0.1, 0.02], [1.6, 1.8, 0.48], 'prop.amen.locker'), box('plinth', [0, 0, 0.04], [1.56, 0.1, 0.44], 'prop.med.dark')]
  for (let i = 0; i < 4; i++) {
    const x = -0.6 + i * 0.4
    parts.push(box(`door${i}`, [x, 0.14, -0.225], [0.36, 1.72, 0.02], 'prop.amen.lockerB', nd))
    for (let v = 0; v < 3; v++) parts.push(box(`vent${i}.${v}`, [x, 1.6 - v * 0.05, -0.237], [0.22, 0.015, 0.005], 'prop.med.dark', nd))
    parts.push(box(`handle${i}`, [x + 0.13, 0.95, -0.24], [0.03, 0.14, 0.03], 'prop.med.chrome', nd))
    parts.push(box(`card${i}`, [x, 1.35, -0.237], [0.12, 0.06, 0.005], 'prop.med.paper', nd))
  }
  return { def: 'amen.lockers', parts, ...BASE }
}

/** A bank of three monitors (the station's cameras), for a desk top. 1.1 m wide: collides by the size rule. */
export function monitorBank(): EntityDef {
  const parts: Part[] = []
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.38
    const yaw = (1 - i) * 0.25
    parts.push(box(`stand${i}`, [x, 0, 0.05], [0.18, 0.02, 0.14], 'prop.med.dark', nd))
    parts.push(box(`neck${i}`, [x, 0.02, 0.08], [0.04, 0.2, 0.04], 'prop.med.dark', nd))
    parts.push(box(`bezel${i}`, [x, 0.18, 0.04], [0.36, 0.24, 0.03], 'prop.med.dark', { rot: [0, yaw, 0] }))
    parts.push(box(`feed${i}`, [x, 0.2, 0.024], [0.32, 0.2, 0.01], i === 1 ? 'prop.amen.feedB' : 'prop.amen.feed', { ...unlit, rot: [0, yaw, 0] }))
  }
  parts.push(box('keyboard', [0, 0, -0.18], [0.42, 0.02, 0.14], 'prop.med.dark', nd))
  return { def: 'amen.monitor-bank', parts, ...BASE }
}

/**
 * The isolator (owner O63, 2026-12-05: "needs dressing, including the isolator"): a holding cell in the security room,
 * glass on a steel frame with a bench inside, a locked door on its front, a red lamp on the roof. Read here as the
 * cell where a guard holds someone (the O11 escalation: caught, sedated) `[inferred]`. Solid: nobody walks into it.
 */
export function isolator(): EntityDef {
  const W = 2.2
  const D = 2.0
  const H = 2.5
  const glass = { ...nd, shader: 'glass' as const, opacity: 0.32 }
  return {
    def: 'amen.isolator',
    parts: [
      box('floor', [0, 0, 0], [W, 0.08, D], 'prop.amen.locker'),
      ...corners(W / 2 - 0.05, D / 2 - 0.05).map(([x, z], i) => box(`post${i}`, [x, 0.08, z], [0.1, H, 0.1], 'prop.amen.lockerB')),
      box('roof', [0, H + 0.08, 0], [W, 0.1, D], 'prop.amen.lockerB'),
      box('glassL', [-W / 2 + 0.05, 0.08, 0], [0.03, H, D - 0.1], 'prop.med.glass', glass),
      box('glassR', [W / 2 - 0.05, 0.08, 0], [0.03, H, D - 0.1], 'prop.med.glass', glass),
      box('back', [0, 0.08, D / 2 - 0.05], [W - 0.1, H, 0.04], 'prop.amen.padded'),
      box('glassF', [-0.55, 0.08, -D / 2 + 0.05], [W / 2 - 0.1, H, 0.03], 'prop.med.glass', glass),
      box('door', [0.5, 0.08, -D / 2 + 0.05], [0.9, H - 0.1, 0.05], 'prop.amen.lockerB'),
      box('doorPort', [0.5, 1.5, -D / 2 + 0.02], [0.3, 0.3, 0.01], 'prop.med.glass', { ...glass, opacity: 0.5 }),
      box('hatch', [0.5, 1.0, -D / 2 + 0.02], [0.4, 0.1, 0.01], 'prop.med.dark', nd),
      box('lock', [0.1, 1.05, -D / 2 + 0.01], [0.1, 0.18, 0.05], 'prop.med.dark', nd),
      box('lockLed', [0.1, 1.2, -D / 2 - 0.016], [0.04, 0.03, 0.01], 'prop.dock.lamp', unlit),
      box('bench', [0, 0.08, D / 2 - 0.35], [W - 0.4, 0.42, 0.5], 'prop.amen.padded'),
      cyl('lamp', 8, [0.7, H + 0.18, -0.6], [0.16, 0.12, 0.16], 'prop.dock.lamp', unlit),
    ],
    ...BASE,
  }
}

// ─── Lounges and the quiet room ─────────────────────────────────────────────────────────────────────────────────────

/** A three-seat sofa: a plinth, seat and back cushions, rolled arms. `slot` picks the upholstery. */
export function sofa(variant: 'a' | 'b' = 'a'): EntityDef {
  const up = variant === 'a' ? 'prop.amen.sofa' : 'prop.amen.sofaB'
  return {
    def: variant === 'a' ? 'amen.sofa' : 'amen.sofa.b',
    parts: [
      box('plinth', [0, 0, 0.02], [2.0, 0.12, 0.86], 'prop.med.dark'),
      box('base', [0, 0.12, 0.02], [1.9, 0.28, 0.82], up),
      ...[-0.6, 0, 0.6].map((x, i) => box(`cushion${i}`, [x, 0.4, -0.04], [0.58, 0.14, 0.66], up)),
      box('back', [0, 0.4, 0.34], [1.9, 0.5, 0.18], up),
      box('armL', [-0.95, 0.12, 0.02], [0.18, 0.5, 0.82], up),
      box('armR', [0.95, 0.12, 0.02], [0.18, 0.5, 0.82], up),
    ],
    ...BASE,
  }
}

/** An armchair: the sofa's language, one seat. */
export function armchair(variant: 'a' | 'b' = 'a'): EntityDef {
  const up = variant === 'a' ? 'prop.amen.sofa' : 'prop.amen.sofaB'
  return {
    def: variant === 'a' ? 'amen.armchair' : 'amen.armchair.b',
    parts: [
      box('plinth', [0, 0, 0.02], [0.86, 0.1, 0.82], 'prop.med.dark'),
      box('base', [0, 0.1, 0.02], [0.8, 0.3, 0.78], up),
      box('cushion', [0, 0.4, -0.04], [0.56, 0.12, 0.62], up),
      box('back', [0, 0.4, 0.32], [0.8, 0.52, 0.16], up),
      box('armL', [-0.34, 0.1, 0.02], [0.14, 0.5, 0.78], up),
      box('armR', [0.34, 0.1, 0.02], [0.14, 0.5, 0.78], up),
    ],
    ...BASE,
  }
}

/** A low table with a magazine and a bowl. */
export function lowTable(): EntityDef {
  return {
    def: 'amen.low-table',
    parts: [
      box('top', [0, 0.38, 0], [1.1, 0.04, 0.6], 'prop.lodge.wood'),
      ...corners(0.48, 0.24).map(([x, z], i) => box(`leg${i}`, [x, 0, z], [0.05, 0.38, 0.05], 'prop.lodge.frame')),
      box('shelf', [0, 0.1, 0], [1.0, 0.02, 0.5], 'prop.lodge.frame', nd),
      box('magazine', [-0.25, 0.42, 0.05], [0.22, 0.01, 0.28], 'prop.amen.goodA', { ...nd, rot: [0, 0.3, 0] }),
      cyl('bowl', 12, [0.25, 0.42, -0.05], [0.24, 0.06, 0.24], 'prop.lodge.ceramic', nd),
    ],
    anchors: { top: [0, 0.42, 0] },
    ...BASE,
  }
}

/** A floor lamp: a foot, a stem, a drum shade (slim: no collider). */
export function floorLamp(): EntityDef {
  return {
    def: 'amen.floor-lamp',
    parts: [
      cyl('foot', 12, [0, 0, 0], [0.3, 0.03, 0.3], 'prop.med.dark'),
      cyl('stem', 6, [0, 0.03, 0], [0.03, 1.45, 0.03], 'prop.amen.brass'),
      cyl('shade', 12, [0, 1.42, 0], [0.32, 0.3, 0.32], 'prop.amen.shade', { shader: 'unlit' }),
    ],
    ...SMALL,
  }
}

/** A plain bench with a back (the quiet room's pew), 1.8 m. */
export function pew(): EntityDef {
  return {
    def: 'amen.pew',
    parts: [
      box('sideL', [-0.86, 0, 0.05], [0.06, 0.9, 0.5], 'prop.lodge.wood'),
      box('sideR', [0.86, 0, 0.05], [0.06, 0.9, 0.5], 'prop.lodge.wood'),
      box('seat', [0, 0.42, -0.02], [1.7, 0.05, 0.4], 'prop.lodge.wood'),
      box('back', [0, 0.5, 0.24], [1.7, 0.4, 0.04], 'prop.lodge.wood'),
      box('kneeler', [0, 0.1, -0.36], [1.6, 0.08, 0.12], 'prop.amen.felt', nd),
    ],
    ...BASE,
  }
}

/** A plain lectern with a closed book. */
export function lectern(): EntityDef {
  return {
    def: 'amen.lectern',
    parts: [
      box('foot', [0, 0, 0], [0.5, 0.06, 0.4], 'prop.lodge.wood'),
      box('column', [0, 0.06, 0], [0.2, 1.0, 0.2], 'prop.lodge.wood'),
      box('desk', [0, 1.06, -0.04], [0.56, 0.05, 0.42], 'prop.lodge.wood', { rot: [-0.3, 0, 0] }),
      box('book', [0, 1.13, -0.04], [0.3, 0.04, 0.22], 'prop.lib.bookA', { ...nd, rot: [-0.3, 0, 0] }),
    ],
    ...BASE,
  }
}

/** A large planter with a small tree (lounges, the reception). */
export function planterTree(): EntityDef {
  return {
    def: 'amen.planter-tree',
    parts: [
      box('box', [0, 0, 0], [0.7, 0.55, 0.7], 'prop.amen.planter'),
      box('soil', [0, 0.55, 0], [0.62, 0.02, 0.62], 'prop.office.stem', nd),
      cyl('trunk', 6, [0, 0.55, 0], [0.08, 1.0, 0.08], 'prop.office.stem', nd),
      box('crownA', [0, 1.4, 0], [0.8, 0.6, 0.8], 'prop.office.leaf', nd),
      box('crownB', [0, 1.6, 0], [0.62, 0.55, 0.62], 'prop.office.leafB', { ...nd, rot: [0, Math.PI / 4, 0] }),
    ],
    ...BASE,
  }
}

// ─── Reception ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** A brass luggage trolley with a hanging rail and two cases on it. */
export function luggageTrolley(): EntityDef {
  return {
    def: 'amen.luggage-trolley',
    parts: [
      ...corners(0.5, 0.25).map(([x, z], i) => cyl(`wheel${i}`, 8, [x, 0, z], [0.1, 0.06, 0.1], 'prop.med.dark')),
      box('deck', [0, 0.1, 0], [1.1, 0.05, 0.58], 'prop.amen.carpet'),
      ...[-0.52, 0.52].map((x, i) => box(`upright${i}`, [x, 0.15, 0], [0.04, 1.6, 0.04], 'prop.amen.brass')),
      box('rail', [0, 1.75, 0], [1.08, 0.04, 0.04], 'prop.amen.brass'),
      box('caseA', [-0.2, 0.15, 0], [0.55, 0.7, 0.24], 'prop.amen.case'),
      box('caseB', [0.3, 0.15, 0.02], [0.4, 0.5, 0.22], 'prop.amen.caseB'),
    ],
    ...BASE,
  }
}

/** A key-card rack on the wall: a slim cabinet with rows of cards and a reader. */
export function keyRack(): EntityDef {
  const parts: Part[] = [box('cabinet', [0, 0.9, 0.02], [0.7, 0.8, 0.1], 'prop.lodge.wood'), box('stand', [0, 0, 0.04], [0.1, 0.9, 0.06], 'prop.lodge.frame')]
  for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) parts.push(box(`card${r}.${k}`, [-0.27 + k * 0.108, 1.0 + r * 0.16, -0.035], [0.07, 0.1, 0.01], (r + k) % 3 ? 'prop.med.paper' : 'prop.amen.goodA', nd))
  parts.push(box('reader', [0.25, 1.62, -0.04], [0.1, 0.06, 0.02], 'prop.amen.feed', unlit))
  return { def: 'amen.key-rack', parts, ...BASE }
}

// ─── Technical: the workshop and life support ───────────────────────────────────────────────────────────────────────

/** A workbench: a thick top on a steel frame, a vice, a drawer unit, tools on the top. */
export function workbench(): EntityDef {
  return {
    def: 'amen.workbench',
    parts: [
      box('top', [0, 0.86, 0], [2.0, 0.06, 0.8], 'prop.lodge.wood'),
      ...corners(0.95, 0.35).map(([x, z], i) => box(`leg${i}`, [x, 0, z], [0.06, 0.86, 0.06], 'prop.amen.steel')),
      box('drawers', [0.65, 0.2, 0], [0.6, 0.62, 0.66], 'prop.amen.red'),
      box('shelf', [0, 0.15, 0], [1.9, 0.03, 0.7], 'prop.amen.steel', nd),
      box('vice', [-0.85, 0.92, -0.32], [0.2, 0.14, 0.2], 'prop.med.dark', nd),
      box('drill', [-0.2, 0.92, 0.05], [0.28, 0.18, 0.08], 'prop.amen.red', { ...nd, rot: [0, 0.4, 0] }),
      box('spanner', [0.3, 0.92, -0.1], [0.24, 0.015, 0.04], 'prop.med.chrome', { ...nd, rot: [0, -0.5, 0] }),
      box('case', [0.6, 0.92, 0.15], [0.42, 0.12, 0.28], 'prop.amen.caseB', nd),
    ],
    ...BASE,
  }
}

/** A tool wall: a pegboard on two legs with tools hung on it (stands against the glass). */
export function toolWall(): EntityDef {
  const parts: Part[] = [
    box('board', [0, 0.9, 0.04], [1.8, 1.2, 0.04], 'prop.amen.pegboard'),
    box('legL', [-0.85, 0, 0.04], [0.06, 2.1, 0.08], 'prop.amen.steel'),
    box('legR', [0.85, 0, 0.04], [0.06, 2.1, 0.08], 'prop.amen.steel'),
  ]
  for (let k = 0; k < 9; k++) parts.push(box(`tool${k}`, [-0.7 + (k % 5) * 0.35, 1.2 + Math.floor(k / 5) * 0.45 - (k % 2) * 0.1, 0], [0.05 + (k % 3) * 0.04, 0.22 + (k % 4) * 0.06, 0.03], k % 3 ? 'prop.med.chrome' : 'prop.amen.red', nd))
  return { def: 'amen.tool-wall', parts, ...BASE }
}

/** A vertical tank (water / air), banded, on a ring foot, a gauge on its front. */
export function tank(): EntityDef {
  return {
    def: 'amen.tank',
    parts: [
      cyl('foot', 12, [0, 0, 0], [1.1, 0.12, 1.1], 'prop.med.dark'),
      cyl('body', 12, [0, 0.12, 0], [1.0, 2.0, 1.0], 'prop.amen.tank'),
      cyl('dome', 12, [0, 2.12, 0], [0.8, 0.12, 0.8], 'prop.amen.tank'),
      ...[0.5, 1.6].map((y, i) => cyl(`band${i}`, 12, [0, y, 0], [1.04, 0.06, 1.04], 'prop.amen.steel', nd)),
      cyl('gauge', 12, [0, 1.2, -0.52], [0.18, 0.03, 0.18], 'prop.med.paper', { ...nd, rot: [Math.PI / 2, 0, 0] }),
      box('pipe', [0, 2.24, 0], [0.12, 0.5, 0.12], 'prop.amen.steel', nd),
    ],
    ...BASE,
  }
}

/** A pipe run on stands: three pipes, valves with red wheels. Long along x. */
export function pipeRun(): EntityDef {
  const parts: Part[] = [...[-1.1, 1.1].map((x, i) => box(`stand${i}`, [x, 0, 0], [0.1, 1.25, 0.5], 'prop.amen.steel'))]
  for (let k = 0; k < 3; k++) {
    const y = 0.55 + k * 0.28
    parts.push(box(`pipe${k}`, [0, y, -0.12 + (k % 2) * 0.24], [2.4, 0.14, 0.14], k === 1 ? 'prop.amen.pipeB' : 'prop.amen.pipe'))
    parts.push(cyl(`valve${k}`, 8, [-0.4 + k * 0.4, y + 0.14, -0.12 + (k % 2) * 0.24], [0.06, 0.16, 0.06], 'prop.amen.steel', nd))
    parts.push(cyl(`wheel${k}`, 8, [-0.4 + k * 0.4, y + 0.3, -0.12 + (k % 2) * 0.24], [0.22, 0.03, 0.22], 'prop.amen.red', nd))
  }
  return { def: 'amen.pipe-run', parts, ...BASE }
}

/** A control console: a sloped desk with indicator lights and two screens. */
export function controlPanel(): EntityDef {
  const parts: Part[] = [
    box('body', [0, 0, 0.05], [1.4, 0.9, 0.6], 'prop.amen.steel'),
    box('desk', [0, 0.9, -0.02], [1.4, 0.06, 0.7], 'prop.med.dark', { rot: [-0.25, 0, 0] }),
    box('hood', [0, 0.96, 0.26], [1.4, 0.55, 0.12], 'prop.amen.steel'),
  ]
  for (let i = 0; i < 2; i++) parts.push(box(`screen${i}`, [-0.35 + i * 0.7, 1.05, 0.19], [0.5, 0.34, 0.02], 'prop.amen.feed', unlit))
  for (let k = 0; k < 10; k++) parts.push(box(`led${k}`, [-0.6 + k * 0.13, 0.98, -0.12], [0.04, 0.02, 0.04], k % 3 ? 'prop.tech.led' : 'prop.tech.ledAmber', unlit))
  return { def: 'amen.control-panel', parts, ...BASE }
}

// ─── Round 2 (owner playthrough 2026-12-05): O72, O75, O77, O82 ───────────────────────────────────────────────────

/**
 * An order counter (O75: "an order counter, not a bar desk"): a café's serving counter, 2.0 m, waist high, a glass
 * pastry case on its top at one end, a till and a card reader at the other, cups stacked by the machine's place. No
 * foot rail, no stools: you order and take your cup to a table.
 */
export function orderCounter(): EntityDef {
  const parts: Part[] = [
    box('body', [0, 0, 0.04], [2.0, 0.92, 0.6], 'prop.amen.counterB'),
    box('top', [0, 0.92, 0], [2.08, 0.05, 0.7], 'prop.amen.tabletop'),
    ...[-0.66, 0, 0.66].map((x, i) => box(`panel${i}`, [x, 0.16, -0.265], [0.6, 0.62, 0.02], 'prop.lodge.wood', nd)),
    box('kick', [0, 0, -0.26], [1.96, 0.1, 0.04], 'prop.med.dark', nd),
    // The pastry case: a steel base, a glass hood, two trays of cakes.
    box('caseBase', [-0.55, 0.97, 0], [0.8, 0.06, 0.5], 'prop.amen.steel', nd),
    box('caseGlass', [-0.55, 1.03, 0], [0.78, 0.36, 0.48], 'prop.med.glass', { ...nd, shader: 'glass', opacity: 0.3 }),
    ...[0, 1].flatMap((s) => [-0.8, -0.63, -0.46, -0.29].map((x, k) => cyl(`cake${s}.${k}`, 8, [x, 1.04 + s * 0.17, -0.08 + s * 0.14], [0.12, 0.06, 0.12], (s + k) % 2 ? 'prop.amen.goodB' : 'prop.med.coffee', nd))),
    box('tray', [-0.55, 1.2, 0], [0.72, 0.01, 0.44], 'prop.med.chrome', nd),
    box('till', [0.68, 0.97, 0.1], [0.3, 0.14, 0.26], 'prop.med.dark', nd),
    box('tillScreen', [0.68, 1.11, 0.15], [0.24, 0.14, 0.02], 'prop.amen.screen', unlit),
    box('reader', [0.62, 0.97, -0.22], [0.08, 0.05, 0.14], 'prop.med.dark', nd),
    ...[0, 1, 2].map((k) => cyl(`cups${k}`, 8, [0.2 + k * 0.1, 0.97, 0.2], [0.08, 0.22, 0.08], 'prop.med.paper', nd)),
    box('napkins', [0.32, 0.97, -0.2], [0.14, 0.08, 0.12], 'prop.med.paperB', nd),
  ]
  return { def: 'amen.order-counter', parts, anchors: { top: [0.05, 0.97, 0.05] }, ...BASE }
}

/** A suitcase pile (O72: "more baggage"): two hard cases stood on end and a holdall on a low stand. */
export function luggagePile(): EntityDef {
  return {
    def: 'amen.luggage-pile',
    parts: [
      box('stand', [0, 0, 0], [1.0, 0.18, 0.55], 'prop.lodge.frame'),
      box('caseA', [-0.28, 0.18, 0], [0.42, 0.66, 0.26], 'prop.amen.case'),
      box('handleA', [-0.28, 0.84, 0], [0.16, 0.05, 0.03], 'prop.med.dark', nd),
      box('caseB', [0.12, 0.18, 0.02], [0.34, 0.52, 0.24], 'prop.amen.caseB'),
      box('handleB', [0.12, 0.7, 0.02], [0.14, 0.05, 0.03], 'prop.med.dark', nd),
      cyl('holdall', 8, [0.38, 0.18, 0], [0.24, 0.28, 0.46], 'prop.amen.canvasB', { ...nd, rot: [Math.PI / 2, 0, 0] }),
    ],
    ...BASE,
  }
}

/**
 * An air scrubber (O77 / Q40: life support is the air and water plant): a tall cabinet with a fan housing on top, two
 * filter banks behind grilles, a duct up to the roof, a status light.
 */
export function scrubber(): EntityDef {
  const parts: Part[] = [
    box('cabinet', [0, 0, 0.02], [1.2, 2.0, 0.8], 'prop.amen.steel'),
    cyl('fan', 12, [0, 2.0, 0.02], [0.8, 0.3, 0.8], 'prop.amen.tank'),
    box('duct', [0, 2.3, 0.1], [0.4, 1.4, 0.4], 'prop.amen.pipe', nd),
    box('plinth', [0, 0, 0.02], [1.24, 0.1, 0.84], 'prop.med.dark', nd),
    box('status', [0.42, 1.78, -0.39], [0.12, 0.06, 0.02], 'prop.tech.led', unlit),
  ]
  for (let b = 0; b < 2; b++) {
    parts.push(box(`filter${b}`, [-0.28 + b * 0.56, 0.3, -0.38], [0.46, 1.3, 0.02], 'prop.amen.pegboard', nd))
    for (let k = 0; k < 6; k++) parts.push(box(`slat${b}.${k}`, [-0.28 + b * 0.56, 0.42 + k * 0.2, -0.4], [0.46, 0.03, 0.02], 'prop.med.dark', nd))
  }
  return { def: 'amen.scrubber', parts, ...BASE }
}

/** A camp cot (O77 / O78: the mechanic lives in his workshop): a steel frame, a thin mattress, a folded blanket, a pillow. */
export function cot(): EntityDef {
  return {
    def: 'amen.cot',
    parts: [
      ...corners(0.95, 0.36).map(([x, z], i) => box(`leg${i}`, [x, 0, z], [0.05, 0.36, 0.05], 'prop.amen.steel')),
      box('frame', [0, 0.36, 0], [2.0, 0.05, 0.8], 'prop.amen.steel'),
      box('mattress', [0, 0.41, 0], [1.9, 0.1, 0.74], 'prop.amen.canvas'),
      box('pillow', [-0.75, 0.51, 0], [0.34, 0.08, 0.5], 'prop.lodge.linen', nd),
      box('blanket', [0.45, 0.51, 0], [0.7, 0.07, 0.72], 'prop.amen.felt', nd),
      box('crate', [1.25, 0, 0.1], [0.4, 0.42, 0.4], 'prop.lodge.frame', nd),
    ],
    ...BASE,
  }
}

// ─── Deck 3: his observation room (O84) ────────────────────────────────────────────────────────────────────────────

/**
 * A telescope on a tripod (O84: the observation room, the pilot thread's view "the outside made vast", SCENARIO §4):
 * three splayed legs, a mount head, a long tube tipped up toward the glass, a finder scope and an eyepiece. Its front
 * (local −z) is where it looks.
 */
export function telescope(): EntityDef {
  const tilt = -0.35
  const parts: Part[] = [
    ...[0, 1, 2].map((k) => {
      const a = (k / 3) * Math.PI * 2
      return box(`leg${k}`, [Math.sin(a) * 0.32, 0, Math.cos(a) * 0.32], [0.05, 1.3, 0.05], 'prop.lodge.wood', { rot: [Math.cos(a) * -0.24, 0, Math.sin(a) * 0.24] })
    }),
    cyl('hub', 8, [0, 1.22, 0], [0.22, 0.1, 0.22], 'prop.med.dark'),
    box('head', [0, 1.32, 0], [0.16, 0.16, 0.2], 'prop.med.dark'),
    cyl('tube', 12, [0, 1.48, 0.25], [0.22, 1.5, 0.22], 'prop.amen.brass', { rot: [Math.PI / 2 + tilt, 0, 0] }),
    cyl('dew', 12, [0, 1.75, -0.47], [0.27, 0.3, 0.27], 'prop.med.dark', { ...nd, rot: [Math.PI / 2 + tilt, 0, 0] }),
    cyl('finder', 8, [0.16, 1.62, 0.05], [0.06, 0.45, 0.06], 'prop.med.dark', { ...nd, rot: [Math.PI / 2 + tilt, 0, 0] }),
    cyl('eyepiece', 8, [0, 1.36, 0.72], [0.07, 0.14, 0.07], 'prop.med.dark', nd),
  ]
  return { def: 'amen.telescope', parts, ...BASE }
}

/** A reclining lounger to watch the stars from (O84): a low frame, a long cushion with a raised back, a headrest. Faces −z. */
export function lounger(): EntityDef {
  return {
    def: 'amen.lounger',
    parts: [
      box('frame', [0, 0.12, 0.1], [0.7, 0.08, 1.9], 'prop.lodge.frame'),
      ...([[-0.3, -0.75], [0.3, -0.75], [-0.3, 0.95], [0.3, 0.95]] as const).map(([x, z], i) => box(`foot${i}`, [x, 0, z], [0.06, 0.12, 0.06], 'prop.med.dark')),
      box('seat', [0, 0.2, -0.25], [0.66, 0.12, 1.1], 'prop.amen.sofaB'),
      box('back', [0, 0.3, 0.6], [0.66, 0.12, 0.8], 'prop.amen.sofaB', { rot: [0.6, 0, 0] }),
      box('head', [0, 0.62, 0.86], [0.42, 0.1, 0.24], 'prop.lodge.linen', { ...nd, rot: [0.6, 0, 0] }),
    ],
    ...BASE,
  }
}

/** A star chart: a dark panel on two legs with the sky drawn in unlit dots and two constellation lines. */
export function starChart(): EntityDef {
  const parts: Part[] = [
    box('panel', [0, 0.7, 0.04], [1.6, 1.2, 0.05], 'prop.amen.felt'),
    box('frame', [0, 0.66, 0.06], [1.68, 1.28, 0.03], 'prop.amen.brass', nd),
    box('legL', [-0.7, 0, 0.05], [0.06, 0.72, 0.08], 'prop.lodge.wood'),
    box('legR', [0.7, 0, 0.05], [0.06, 0.72, 0.08], 'prop.lodge.wood'),
  ]
  for (let k = 0; k < 18; k++) {
    const x = -0.68 + ((k * 37) % 100) / 100 * 1.36
    const y = 0.78 + ((k * 61) % 100) / 100 * 1.0
    parts.push(box(`star${k}`, [x, y, 0.005], [0.03 + (k % 3) * 0.012, 0.03 + (k % 3) * 0.012, 0.01], k % 5 ? 'prop.med.paper' : 'prop.tech.ledAmber', unlit))
  }
  parts.push(box('lineA', [-0.25, 1.35, 0.0], [0.5, 0.01, 0.01], 'prop.med.paper', { ...unlit, rot: [0, 0, 0.5] }))
  parts.push(box('lineB', [0.3, 1.05, 0.0], [0.42, 0.01, 0.01], 'prop.med.paper', { ...unlit, rot: [0, 0, -0.4] }))
  return { def: 'amen.star-chart', parts, ...BASE }
}

// ─── The set ────────────────────────────────────────────────────────────────────────────────────────────────────────

export const AMENITY_BASE: readonly EntityDef[] = [
  barCounter(), barStool(), backBar(), coffeeMachine(), drinksFridge(), cafeTable(), cafeChair(), parasolPole(), parasolCanopy(), menuBoard(),
  displayTable(), shopShelf(), shopCounter(), postcardRack(), newsStand(),
  cinemaRow(6), cinemaRow(8), cinemaScreen(), cinemaProjector(),
  lockers(), monitorBank(), isolator(),
  sofa('a'), sofa('b'), armchair('a'), armchair('b'), lowTable(), floorLamp(), pew(), lectern(), planterTree(),
  luggageTrolley(), keyRack(),
  workbench(), toolWall(), tank(), pipeRun(), controlPanel(),
  orderCounter(), luggagePile(), scrubber(), cot(),
  telescope(), lounger(), starChart(),
]

/** Gallery entries (place `gate`: deck 1, the base floor round the main gate). */
export const AMENITY_PROPS: readonly { info: PropInfo; make: () => EntityDef }[] = [
  { info: { def: 'amen.bar-counter', title: 'Bar counter', place: 'gate', why: 'The bar and the minibar stage `counter` (plan §3 hospitality).' }, make: barCounter },
  { info: { def: 'amen.back-bar', title: 'Back bar', place: 'gate', why: 'A bar keeps bottles and glasses behind its counter.' }, make: backBar },
  { info: { def: 'amen.fridge', title: 'Drinks fridge', place: 'gate', why: 'Owner O61: the minibar is small premises with little storage.' }, make: drinksFridge },
  { info: { def: 'amen.cafe-table', title: 'Café table', place: 'gate', why: 'Owner O61: a couple of tables outside, a summer café.' }, make: cafeTable },
  { info: { def: 'amen.parasol', title: 'Parasol', place: 'gate', why: 'The summer-café feel (O61).' }, make: parasolCanopy },
  { info: { def: 'amen.display-table', title: 'Display table', place: 'gate', why: 'The gift shop sells to the zoo visitors (O62).' }, make: displayTable },
  { info: { def: 'amen.shop-shelf', title: 'Shop shelf', place: 'gate', why: 'The gift shop\'s goods along its glass (O62).' }, make: shopShelf },
  { info: { def: 'amen.news-stand', title: 'News stand', place: 'gate', why: 'Owner Q27: printed newspapers, journals and postcards, scarce and precious aboard the station.' }, make: newsStand },
  { info: { def: 'amen.cinema-row.8', title: 'Cinema seats', place: 'gate', why: 'Owner O65: a larger cinema than the private one for a dozen.' }, make: () => cinemaRow(8) },
  { info: { def: 'amen.cinema-screen', title: 'Cinema screen', place: 'gate', why: 'The cinema\'s screen, hung before the corner windows (O65).' }, make: cinemaScreen },
  { info: { def: 'amen.lockers', title: 'Lockers', place: 'gate', why: 'The guards\' lockers (plan §3 security).' }, make: lockers },
  { info: { def: 'amen.isolator', title: 'Isolator', place: 'gate', why: 'Owner O63: the security room needs its isolator.' }, make: isolator },
  { info: { def: 'amen.sofa', title: 'Sofa', place: 'observation', why: 'The lounges seat their visitors round low tables (plan §3 lounge).' }, make: () => sofa('a') },
  { info: { def: 'amen.pew', title: 'Pew', place: 'gate', why: 'The quiet room: benches facing one point (plan §3).' }, make: pew },
  { info: { def: 'amen.workbench', title: 'Workbench', place: 'route', why: 'The workshop: a bench, its tools (plan §3 technical).' }, make: workbench },
  { info: { def: 'amen.tank', title: 'Tank', place: 'route', why: 'Life support: tanks and pipes (plan §3 technical).' }, make: tank },
  { info: { def: 'amen.order-counter', title: 'Order counter', place: 'gate', why: 'Owner O75: the barista’s café takes orders at a counter, not a bar desk; the canteen too (O82).' }, make: orderCounter },
  { info: { def: 'amen.luggage-pile', title: 'Luggage pile', place: 'gate', why: 'Owner O72: the lounge by the lift needs more baggage.' }, make: luggagePile },
  { info: { def: 'amen.scrubber', title: 'Air scrubber', place: 'route', why: 'Owner O77 / Q40: life support is the air and water plant.' }, make: scrubber },
  { info: { def: 'amen.telescope', title: 'Telescope', place: 'observation', why: 'Owner O84: his observation room, the pilot thread view (SCENARIO 4).' }, make: telescope },
  { info: { def: 'amen.lounger', title: 'Lounger', place: 'observation', why: 'Owner O84: seats facing the window in the observation room.' }, make: lounger },
  { info: { def: 'amen.star-chart', title: 'Star chart', place: 'observation', why: 'Owner O84: the observation room names what is out there.' }, make: starChart },
  { info: { def: 'amen.cot', title: 'Camp cot', place: 'route', why: 'Owner O77 / O78: the mechanic lives in his workshop.' }, make: cot },
]
