/**
 * Toy-mode station props (slice toy-assets) as Spec B entity defs: plain data, parametric where a place wants
 * variety, built by `EntityWorld` (batched per primitive and shader). Each fills a place SCENARIO §4b names and the
 * station does not furnish yet. Art: ART-PROFILE P1 (palette slots only, `render/palette.ts` `prop.*`), P2 (no accent),
 * P4 (hard edges: boxes and 6/8-sided cylinders; detail is extra primitives), P6 (mid-to-dark forms that read against
 * a lighter band). Front = local −z (Spec B anchors). Units m; every part's `at` is its base point.
 * Deterministic: no randomness (variety comes from the parameters and fixed patterns).
 *
 * `detail` (slice asset-quality, default on): micro-detail as instanced geometry (P4): trims, slats, bolts, labels,
 * latches. Each detail part uses a primitive its prop already batches, so it adds triangles but no draw call, and none
 * collides (the colliders are those of the toy-assets props). `detail: false` is the toy-assets prop as it shipped
 * (the gallery's "before").
 */
import type { EntityDef, Part, Vec3 } from '../types'
import type { PlaceId } from '@/render/haze'

const box = (name: string, at: Vec3, size: Vec3, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'box' }, at, size, slot, ...o })
const cyl = (name: string, segments: 6 | 8, at: Vec3, size: Vec3, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'cylinder', segments }, at, size, slot, ...o })

/** What a prop is for: shown in the gallery and kept with the def. */
export interface PropInfo {
  def: string
  title: string
  place: PlaceId
  /** Why the place needs it (SCENARIO §4b / STATION-PROGRAM). */
  why: string
}

// ─── Guard post ─────────────────────────────────────────────────────────────────────────────────────────────────────

export interface GuardPostOptions {
  /** The lift-arm barrier beside the booth (default true). */
  barrier?: boolean
  /** Micro-detail parts (default true). */
  detail?: boolean
}

/** A glazed guard booth with a counter, a roof lantern and an optional barrier arm. */
export function guardPost(o: GuardPostOptions = {}): EntityDef {
  const parts: Part[] = [
    box('plinth', [0, 0, 0], [1.9, 0.12, 1.9], 'prop.post.plinth'),
    box('body', [0, 0.12, 0], [1.6, 0.95, 1.6], 'prop.post.body'),
    box('counter', [0, 1.07, -0.88], [1.7, 0.06, 0.36], 'prop.post.counter'),
    box('glass', [0, 1.07, 0], [1.5, 1.15, 1.5], 'prop.post.glass', { shader: 'glass', opacity: 0.3 }),
    ...([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sz], i) => box(`pillar${i}`, [sx * 0.74, 1.07, sz * 0.74], [0.12, 1.15, 0.12], 'prop.post.frame')),
    box('roof', [0, 2.22, 0], [2.1, 0.14, 2.1], 'prop.post.roof'),
    box('roofCap', [0, 2.36, 0], [1.3, 0.12, 1.3], 'prop.post.roof'),
    cyl('lamp', 6, [0, 2.48, 0], [0.24, 0.22, 0.24], 'prop.post.lamp', { collide: false }),
  ]
  if (o.detail ?? true) {
    const d = { collide: false }
    parts.push(
      // skirting and a trim band under the glass; a fascia lip under the roof
      box('skirt', [0, 0.12, 0], [1.64, 0.08, 1.64], 'prop.post.frame', d),
      box('bodyTrim', [0, 0.99, 0], [1.64, 0.07, 1.64], 'prop.post.frame', d),
      box('fascia', [0, 2.18, 0], [2.14, 0.05, 2.14], 'prop.post.frame', d),
      // a mid rail round the glass (the glazing reads as panes)
      box('railF', [0, 1.62, -0.755], [1.5, 0.04, 0.04], 'prop.post.frame', d),
      box('railB', [0, 1.62, 0.755], [1.5, 0.04, 0.04], 'prop.post.frame', d),
      box('railL', [-0.755, 1.62, 0], [0.04, 0.04, 1.5], 'prop.post.frame', d),
      box('railR', [0.755, 1.62, 0], [0.04, 0.04, 1.5], 'prop.post.frame', d),
      // the door at the back (+z): two posts and a head
      box('doorPostL', [-0.32, 0.12, 0.8], [0.06, 2.06, 0.05], 'prop.post.frame', d),
      box('doorPostR', [0.32, 0.12, 0.8], [0.06, 2.06, 0.05], 'prop.post.frame', d),
      // vent slats on the body's flank (+x)
      ...[0.36, 0.48, 0.6].map((y, i) => box(`vent${i}`, [0.81, y, 0.25], [0.03, 0.04, 0.5], 'prop.post.frame', d)),
      // plinth bolts at the corners
      ...([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sz], i) => cyl(`bolt${i}`, 6, [sx * 0.88, 0.12, sz * 0.88], [0.07, 0.035, 0.07], 'prop.post.frame', d)),
    )
  }
  if (o.barrier ?? true) {
    const x = 1.35
    const z = -0.5
    parts.push(
      cyl('barrierPost', 8, [x, 0, z], [0.18, 1.0, 0.18], 'prop.post.frame'),
      box('barrierArm', [x + 1.25, 0.9, z], [2.4, 0.08, 0.08], 'prop.post.barrier', { collide: false }),
      // dark bands on the arm: detail as geometry, not texture (P4)
      ...[0.55, 1.15, 1.75].map((d, i) => box(`armBand${i}`, [x + d, 0.895, z], [0.2, 0.09, 0.09], 'prop.post.frame', { collide: false })),
    )
  }
  return {
    def: o.barrier ?? true ? 'prop.guard-post' : 'prop.guard-post.booth',
    parts,
    collider: { mode: 'parts' },
    instancing: 'batch',
    anchors: { window: [0, 1.6, -0.9] },
    note: '[proposal] toy-assets',
  }
}

// ─── Archive shelf ──────────────────────────────────────────────────────────────────────────────────────────────────

export interface ArchiveShelfOptions {
  /** Bays across, 0.9 m each (default 3). */
  bays?: number
  /** Shelf levels (default 4). */
  levels?: number
  /** Micro-detail parts (default true). */
  detail?: boolean
}

/** Box widths and heights the archive's tape boxes and binders cycle through (a fixed pattern, P4 detail). */
const ITEM_W = [0.09, 0.06, 0.11, 0.07, 0.13, 0.05, 0.08, 0.1] as const
const ITEM_H = [0.3, 0.26, 0.33, 0.22, 0.28, 0.31] as const
const ITEM_SLOTS = ['prop.archive.boxA', 'prop.archive.boxB', 'prop.archive.boxC'] as const

/** Open shelving with uprights, boards, a back panel and boxed records of varied size; some gaps, one lying stack. */
export function archiveShelf(o: ArchiveShelfOptions = {}): EntityDef {
  const bays = o.bays ?? 3
  const levels = o.levels ?? 4
  const bayW = 0.9
  const D = 0.4
  const pitch = 0.42
  const W = bays * bayW
  const H = 0.08 + levels * pitch
  const x0 = -W / 2
  const parts: Part[] = [
    box('kick', [0, 0, 0], [W, 0.08, D - 0.02], 'prop.archive.frame'),
    box('back', [0, 0, D / 2 - 0.015], [W, H, 0.03], 'prop.archive.back'),
    box('cap', [0, H, 0], [W + 0.06, 0.04, D + 0.04], 'prop.archive.frame'),
  ]
  for (let i = 0; i <= bays; i++) parts.push(box(`upright${i}`, [x0 + i * bayW, 0, 0], [0.05, H, D], 'prop.archive.frame'))
  const detail = o.detail ?? true
  for (let l = 0; l < levels; l++) {
    const y = 0.08 + l * pitch
    parts.push(box(`board${l}`, [0, y, 0], [W, 0.03, D], 'prop.archive.board', { collide: false }))
    // a front lip on each board (detail)
    if (detail) parts.push(box(`lip${l}`, [0, y - 0.02, -D / 2 + 0.01], [W, 0.05, 0.02], 'prop.archive.frame', { collide: false }))
    for (let b = 0; b < bays; b++) {
      const seed = b * 7 + l * 3
      const left = x0 + b * bayW + 0.05
      // one cell in five holds a lying stack instead of standing boxes
      if (seed % 5 === 2) {
        for (let k = 0; k < 3; k++) parts.push(box(`stack${l}.${b}.${k}`, [left + 0.25, y + 0.03 + k * 0.06, -0.02], [0.4 - k * 0.04, 0.055, 0.3], ITEM_SLOTS[(seed + k) % 3], { collide: false }))
        continue
      }
      let x = left
      const fill = 0.82 - (seed % 4) * 0.12 // leave a gap at the end of some cells
      for (let k = 0; x < left + fill; k++) {
        const w = ITEM_W[(seed + k) % ITEM_W.length]
        if (x + w > left + fill) break
        const h = ITEM_H[(seed + 2 * k) % ITEM_H.length]
        parts.push(box(`item${l}.${b}.${k}`, [x + w / 2, y + 0.03, -0.02], [w - 0.008, h, 0.3], ITEM_SLOTS[(seed + k) % 3], { collide: false }))
        // a spine label on every other record (detail)
        if (detail && k % 2 === 0) parts.push(box(`label${l}.${b}.${k}`, [x + w / 2, y + 0.03 + h * 0.62, -0.175], [w * 0.62, 0.045, 0.01], 'prop.archive.label', { collide: false }))
        x += w
      }
    }
  }
  return {
    def: `prop.archive-shelf.${bays}x${levels}`,
    parts,
    collider: { mode: 'bounds' },
    instancing: 'batch',
    note: '[proposal] toy-assets',
  }
}

// ─── Viewing scope ──────────────────────────────────────────────────────────────────────────────────────────────────

export interface ViewingScopeOptions {
  /** Tube elevation above the horizon, degrees (default 20). */
  tiltDeg?: number
  /** Micro-detail parts (default true). */
  detail?: boolean
}

/** A pedestal telescope: faceted base, column, yoke, a tilted tube with a hood, lens and eyepiece. */
export function viewingScope(o: ViewingScopeOptions = {}): EntityDef {
  const t = ((o.tiltDeg ?? 20) * Math.PI) / 180
  // A cylinder's axis is +y; turning it by a about x points it at (0, cos a, sin a). Forward-up = (0, sin t, −cos t).
  const fwd = Math.atan2(-Math.cos(t), Math.sin(t))
  const back = Math.atan2(Math.cos(t), -Math.sin(t))
  const pivot: Vec3 = [0, 1.26, 0.3]
  const along = (d: number): Vec3 => [0, pivot[1] + Math.sin(t) * d, pivot[2] - Math.cos(t) * d]
  const nd = { collide: false }
  const detail: Part[] = !(o.detail ?? true)
    ? []
    : [
        // six bolts round the base, two rings on the tube, a focus knob and the yoke's pivot bolts
        ...[0, 1, 2, 3, 4, 5].map((k) => cyl(`bolt${k}`, 6, [Math.cos((k * Math.PI) / 3 + 0.3) * 0.29, 0.08, Math.sin((k * Math.PI) / 3 + 0.3) * 0.29], [0.05, 0.03, 0.05], 'prop.scope.trim', nd)),
        ...[0.22, 0.5].map((d, i) => cyl(`ring${i}`, 8, along(d), [0.205, 0.035, 0.205], 'prop.scope.trim', { ...nd, rot: [fwd, 0, 0] })),
        cyl('knob', 8, [0.09, pivot[1] + 0.06, pivot[2] - 0.12], [0.07, 0.06, 0.07], 'prop.scope.trim', { ...nd, rot: [0, 0, -Math.PI / 2] }),
        cyl('pivotR', 6, [0.18, pivot[1] - 0.02, pivot[2]], [0.06, 0.025, 0.06], 'prop.scope.base', { ...nd, rot: [0, 0, -Math.PI / 2] }),
        cyl('pivotL', 6, [-0.18, pivot[1] - 0.02, pivot[2]], [0.06, 0.025, 0.06], 'prop.scope.base', { ...nd, rot: [0, 0, Math.PI / 2] }),
      ]
  return {
    def: 'prop.viewing-scope',
    parts: [
      ...detail,
      cyl('base', 8, [0, 0, 0], [0.7, 0.08, 0.7], 'prop.scope.base'),
      cyl('step', 8, [0, 0.08, 0], [0.46, 0.06, 0.46], 'prop.scope.trim'),
      cyl('column', 6, [0, 0.14, 0], [0.12, 1.0, 0.12], 'prop.scope.body'),
      cyl('collar', 8, [0, 1.1, 0], [0.2, 0.08, 0.2], 'prop.scope.trim'),
      box('yoke', [0, 1.18, 0], [0.36, 0.06, 0.12], 'prop.scope.trim'),
      box('yokeL', [-0.16, 1.18, 0.05], [0.04, 0.22, 0.42], 'prop.scope.trim'),
      box('yokeR', [0.16, 1.18, 0.05], [0.04, 0.22, 0.42], 'prop.scope.trim'),
      cyl('tube', 8, pivot, [0.18, 0.92, 0.18], 'prop.scope.body', { rot: [fwd, 0, 0] }),
      cyl('hood', 8, along(0.8), [0.25, 0.2, 0.25], 'prop.scope.trim', { rot: [fwd, 0, 0] }),
      cyl('lens', 8, along(0.99), [0.19, 0.015, 0.19], 'prop.scope.lens', { rot: [fwd, 0, 0], collide: false }),
      cyl('eyepiece', 6, pivot, [0.07, 0.18, 0.07], 'prop.scope.lens', { rot: [back, 0, 0], collide: false }),
    ],
    collider: { mode: 'bounds' },
    instancing: 'batch',
    anchors: { eyepiece: [0, pivot[1] - Math.sin(t) * 0.18, pivot[2] + Math.cos(t) * 0.18] },
    note: '[proposal] toy-assets',
  }
}

// ─── Cargo stack ────────────────────────────────────────────────────────────────────────────────────────────────────

export interface CargoStackOptions {
  /** 1 = crates on a pallet with a case on top; 2 adds a second small crate on the first (default 1). */
  tier?: 1 | 2
  /** Micro-detail parts (default true). */
  detail?: boolean
}

/** Crates with banding on a slatted pallet, a strapped small crate and a metal case on top. */
export function cargoStack(o: CargoStackOptions = {}): EntityDef {
  const deck = 0.13
  const parts: Part[] = [
    ...[-0.45, 0, 0.45].map((z, i) => box(`runner${i}`, [0, 0, z], [1.6, 0.1, 0.1], 'prop.cargo.pallet')),
    ...[-0.7, -0.35, 0, 0.35, 0.7].map((x, i) => box(`deck${i}`, [x, 0.1, 0], [0.18, 0.03, 1.1], 'prop.cargo.pallet')),
    box('crateBig', [-0.3, deck, 0], [0.9, 0.8, 0.9], 'prop.cargo.crate'),
    box('bandBig0', [-0.3, deck + 0.12, 0], [0.93, 0.07, 0.93], 'prop.cargo.slat', { collide: false }),
    box('bandBig1', [-0.3, deck + 0.6, 0], [0.93, 0.07, 0.93], 'prop.cargo.slat', { collide: false }),
    box('crateSmall', [0.45, deck, 0.15], [0.55, 0.5, 0.6], 'prop.cargo.crate'),
    box('bandSmall', [0.45, deck + 0.2, 0.15], [0.58, 0.07, 0.63], 'prop.cargo.slat', { collide: false }),
    box('strap', [0.45, deck, 0.15], [0.06, 0.52, 0.64], 'prop.cargo.strap', { collide: false }),
    box('case', [-0.3, deck + 0.8, -0.05], [0.7, 0.32, 0.45], 'prop.cargo.case', { rot: [0, 0.25, 0] }),
    box('caseHandle', [-0.3, deck + 1.12, -0.05], [0.22, 0.05, 0.04], 'prop.cargo.strap', { rot: [0, 0.25, 0], collide: false }),
  ]
  if (o.detail ?? true) {
    const d = { collide: false }
    // corner battens on both crates, a diagonal brace on the big crate's front, latches on the case (rotated with it)
    const corners = (name: string, cx: number, cz: number, hx: number, hz: number, h: number) =>
      ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sz], i) => box(`${name}${i}`, [cx + sx * hx, deck, cz + sz * hz], [0.07, h, 0.07], 'prop.cargo.slat', d))
    const caseAt = (x: number, z: number): Vec3 => {
      const [c, s] = [Math.cos(0.25), Math.sin(0.25)]
      return [-0.3 + x * c + z * s, deck + 0.95, -0.05 - x * s + z * c]
    }
    parts.push(
      ...corners('battenBig', -0.3, 0, 0.43, 0.43, 0.8),
      ...corners('battenSmall', 0.45, 0.15, 0.255, 0.285, 0.5),
      box('brace', [-0.3, deck + 0.375, -0.465], [0.94, 0.06, 0.03], 'prop.cargo.slat', { ...d, rot: [0, 0, 0.43] }),
      box('latchL', caseAt(-0.2, -0.235), [0.06, 0.08, 0.03], 'prop.cargo.strap', { ...d, rot: [0, 0.25, 0] }),
      box('latchR', caseAt(0.2, -0.235), [0.06, 0.08, 0.03], 'prop.cargo.strap', { ...d, rot: [0, 0.25, 0] }),
    )
  }
  if ((o.tier ?? 1) === 2) {
    parts.push(
      box('crateTop', [0.42, deck + 0.5, 0.12], [0.45, 0.4, 0.5], 'prop.cargo.crate', { rot: [0, -0.15, 0] }),
      box('bandTop', [0.42, deck + 0.66, 0.12], [0.48, 0.06, 0.53], 'prop.cargo.slat', { rot: [0, -0.15, 0], collide: false }),
    )
  }
  return {
    def: `prop.cargo-stack.${o.tier ?? 1}`,
    parts,
    collider: { mode: 'bounds' },
    instancing: 'batch',
    note: '[proposal] toy-assets',
  }
}

// ─── Dock door ──────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The station's door to the outside (owner O59, 2026-12-05: "the station needs a connector to the outer world, a door
 * that reads as outside"): a heavy airlock door set against a wall, shut. Two leaves meeting behind a raised seal, a
 * round port in each, a deep frame with a hazard-striped sill and header, a red status light, a release panel on the
 * jamb and handrails beside it. It never opens: the wall behind it stays solid. Back = local +z (against the wall),
 * front = −z. 4.2 m wide, 3.6 m high, 0.5 m deep `[proposal]`.
 */
export function dockDoor(): EntityDef {
  const W = 4.2
  const H = 3.6
  const nd = { collide: false }
  const parts: Part[] = [
    // the frame: jambs, header and a raised sill (the sill collides with the rest: one bounds box)
    box('jambL', [-W / 2 + 0.25, 0, 0], [0.5, H, 0.5], 'prop.dock.frame'),
    box('jambR', [W / 2 - 0.25, 0, 0], [0.5, H, 0.5], 'prop.dock.frame'),
    box('header', [0, H - 0.5, 0], [W, 0.5, 0.5], 'prop.dock.frame'),
    box('sill', [0, 0, -0.05], [W - 1, 0.12, 0.4], 'prop.dock.frame'),
    // the leaves, shut, a little behind the frame's face
    box('leafL', [-0.8, 0.12, 0.1], [1.6, H - 0.62, 0.2], 'prop.dock.leaf'),
    box('leafR', [0.8, 0.12, 0.1], [1.6, H - 0.62, 0.2], 'prop.dock.leaf'),
    box('seal', [0, 0.12, -0.02], [0.12, H - 0.62, 0.06], 'prop.dock.seal', nd),
    // the ports glow: light from beyond the door (it reads as outside even in the spawn room's dim back)
    ...[-0.8, 0.8].map((x, i) => cyl(`port${i}`, 8, [x, 1.75, -0.01], [0.42, 0.04, 0.42], 'prop.dock.port', { ...nd, rot: [Math.PI / 2, 0, 0], shader: 'unlit' })),
    ...[-0.8, 0.8].map((x, i) => cyl(`portRim${i}`, 8, [x, 1.75, -0.005], [0.52, 0.03, 0.52], 'prop.dock.frame', { ...nd, rot: [Math.PI / 2, 0, 0] })),
    // hazard stripes on the header and the sill (alternating slots; the yellow ones lit, as safety markings are)
    ...Array.from({ length: 8 }, (_, k) => box(`stripeH${k}`, [-W / 2 + 0.6 + k * 0.43 + 0.2, H - 0.38, -0.255], [0.38, 0.26, 0.01], k % 2 ? 'prop.dock.stripeB' : 'prop.dock.stripe', k % 2 ? nd : { ...nd, shader: 'unlit' })),
    // a light strip under the header, washing the leaves
    box('glow', [0, H - 0.56, -0.2], [W - 1.2, 0.05, 0.08], 'prop.dock.glow', { ...nd, shader: 'unlit' }),
    ...Array.from({ length: 6 }, (_, k) => box(`stripeS${k}`, [-1.35 + k * 0.54 + 0.2, 0.12, -0.255], [0.48, 0.01, 0.12], k % 2 ? 'prop.dock.stripeB' : 'prop.dock.stripe', nd)),
    // the status light (red: closed to the outside) and the release panel on the right jamb
    box('lightBox', [0, H - 0.08, -0.2], [0.5, 0.18, 0.16], 'prop.dock.frame', nd),
    box('light', [0, H - 0.05, -0.285], [0.38, 0.1, 0.02], 'prop.dock.lamp', { ...nd, shader: 'unlit' }),
    box('panel', [W / 2 - 0.25, 1.15, -0.26], [0.3, 0.42, 0.03], 'prop.dock.panel', nd),
    box('panelLed', [W / 2 - 0.25, 1.45, -0.28], [0.08, 0.05, 0.01], 'prop.dock.lamp', { ...nd, shader: 'unlit' }),
    // handrails on both jambs
    ...[-1, 1].map((s, i) => box(`rail${i}`, [s * (W / 2 - 0.25), 0.9, -0.32], [0.05, 1.1, 0.05], 'prop.dock.seal', nd)),
  ]
  return { def: 'prop.dock-door', parts, collider: { mode: 'bounds' }, instancing: 'batch', note: '[proposal] O59' }
}

// ─── The set ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** `make(o)`: the set's own options; `o.detail` false gives the toy-assets prop without micro-detail. */
export const STATION_PROPS: readonly { info: PropInfo; make: (o?: { detail?: boolean }) => EntityDef }[] = [
  {
    info: { def: 'prop.guard-post', title: 'Guard post', place: 'gate', why: 'SCENARIO §4b: the gate needs "a post beside it" where the guard sits; the main gate has a patrol stop but no post.' },
    make: (o) => guardPost({ ...o }),
  },
  {
    info: { def: 'prop.archive-shelf.3x4', title: 'Archive shelf', place: 'archive', why: 'The archive (room-se-a) stages `shelves` (pavilions.ts) and the place needs "shelves / listening booth"; nothing furnishes it yet.' },
    make: (o) => archiveShelf({ ...o }),
  },
  {
    info: { def: 'prop.viewing-scope', title: 'Viewing scope', place: 'observation', why: 'The observation deck is "the outside made vast" (outside motifs); a scope gives the window a thing to use and a silhouette against it.' },
    make: (o) => viewingScope({ ...o }),
  },
  {
    info: { def: 'prop.cargo-stack.2', title: 'Cargo stack', place: 'route', why: 'The public route brings visitors and supplies in from the lift; cargo marks the arrival side as a working dock.' },
    make: (o) => cargoStack({ tier: 2, ...o }),
  },
  {
    info: { def: 'prop.dock-door', title: 'Dock door', place: 'route', why: 'Owner O59: the spawn room under the base floor was a dead end; the station needs a door that reads as its connection to the outside (shut, not walkable beyond).' },
    make: () => dockDoor(),
  },
]
