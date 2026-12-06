/**
 * Guest lodging and shower props (scene detail grade slice 2, plan `docs/plans/scene-detail-grade.md` §3): his
 * quarters (room 201, `his`) and his shower (`hisw`) at the base grade; the seven lodgings reuse them in slice 3.
 *  - **skins**: his bed and the cassette player's side table, drawn over the boxes the episodes own
 *    (`episodes/dayCycle.ts` `QUARTERS_BED`, `episodes/cassetteDevice.ts` `QUARTERS_TABLE`), which keep colliding,
 *    keep the bed's prompt and carry the cassette player at the same height. A skin never collides.
 *  - **base**: what a lodging holds for its purpose (owner O19: bed, shower, a desk that is not a PC, a chair):
 *    bedside table and lamp, writing desk with a notebook and a book, chair, wardrobe; in the shower room a shower
 *    cabin, a basin under a mirror, a towel rail, a bench, a bath mat. Colliders by the size rule.
 *
 * Art: P1 palette slots only (`prop.lodge.*`, the lab's `prop.med.*` where a part is the same material), P2 no accent,
 * P4 detail as geometry. Front = local −z. Units m. Every look and size is `[proposal]`.
 */
import type { EntityDef, Part, Vec3 } from '../types'
import type { PropInfo } from './stationProps'

const box = (name: string, at: Vec3, size: Vec3, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'box' }, at, size, slot, ...o })
const cyl = (name: string, segments: 6 | 8 | 12, at: Vec3, size: Vec3, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'cylinder', segments }, at, size, slot, ...o })
const corners = (hx: number, hz: number) => ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sz]) => [sx * hx, sz * hz] as const)

const SKIN = { collider: { mode: 'none' as const }, instancing: 'batch' as const }
const BASE = { collider: { mode: 'bounds' as const }, instancing: 'batch' as const, note: '[proposal] slice 2' }
const SMALL = { collider: { mode: 'none' as const }, instancing: 'batch' as const, note: '[proposal] slice 2' }

// ─── Skins (the episodes' boxes) ────────────────────────────────────────────────────────────────────────────────────

/** His bed over the 1.1 × 2.1 × 0.55 box (long along z, the head at +z): plinth, mattress, duvet, pillow, headboard. */
export function lodgeBed(): EntityDef {
  return {
    def: 'lodge.bed',
    parts: [
      box('plinth', [0, 0, 0], [1.04, 0.22, 2.04], 'prop.lodge.frame'),
      box('kick', [0, 0, 0], [0.94, 0.06, 1.94], 'prop.med.dark'),
      box('mattress', [0, 0.22, -0.02], [1.0, 0.2, 1.96], 'prop.lodge.linen'),
      box('duvet', [0, 0.4, -0.3], [1.06, 0.1, 1.42], 'prop.lodge.duvet'),
      box('duvetFold', [0, 0.42, 0.43], [1.06, 0.08, 0.14], 'prop.lodge.linen'),
      box('pillow', [0, 0.42, 0.78], [0.72, 0.12, 0.34], 'prop.lodge.linen'),
      box('headboard', [0, 0, 1.03], [1.1, 0.55, 0.04], 'prop.lodge.wood'),
      box('headCap', [0, 0.5, 1.03], [1.1, 0.05, 0.05], 'prop.lodge.frame'),
    ],
    ...SKIN,
    note: '[proposal] skin over episodes/dayCycle QUARTERS_BED',
  }
}

/** The cassette player's side table over the 1.2 × 0.7 × 0.75 box: top at 0.75 (the player stands on it), a shelf, legs. */
export function lodgeCassetteTable(): EntityDef {
  return {
    def: 'lodge.cassette-table',
    parts: [
      box('top', [0, 0.71, 0], [1.2, 0.04, 0.7], 'prop.lodge.wood'),
      box('apron', [0, 0.62, 0], [1.1, 0.09, 0.6], 'prop.lodge.frame'),
      ...corners(0.55, 0.3).map(([x, z], i) => box(`leg${i}`, [x, 0, z], [0.05, 0.62, 0.05], 'prop.lodge.frame')),
      box('shelf', [0, 0.16, 0], [1.1, 0.03, 0.6], 'prop.lodge.wood'),
      box('tapes', [-0.3, 0.19, 0.05], [0.3, 0.08, 0.11], 'prop.med.dark'),
    ],
    ...SKIN,
    note: '[proposal] skin over episodes/cassetteDevice QUARTERS_TABLE; the cassette player stands on its top at 0.75',
  }
}

// ─── Base grade ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Bedside table: a drawer box on a plinth; the lamp stands on `top`. */
export function lodgeBedside(): EntityDef {
  return {
    def: 'lodge.bedside',
    parts: [
      box('plinth', [0, 0, 0], [0.42, 0.06, 0.36], 'prop.med.dark'),
      box('body', [0, 0.06, 0], [0.45, 0.46, 0.4], 'prop.lodge.wood'),
      box('drawer', [0, 0.32, -0.201], [0.39, 0.16, 0.01], 'prop.lodge.frame'),
      box('pull', [0, 0.39, -0.21], [0.12, 0.02, 0.02], 'prop.med.chrome'),
      box('top', [0, 0.52, 0], [0.47, 0.03, 0.42], 'prop.lodge.frame'),
    ],
    ...BASE,
  }
}

/** Bedside lamp: round foot, a short stem, a drum shade. */
export function lodgeBedLamp(): EntityDef {
  return {
    def: 'lodge.bed-lamp',
    parts: [cyl('foot', 8, [0, 0, 0], [0.13, 0.03, 0.13], 'prop.med.dark'), cyl('stem', 6, [0, 0.03, 0], [0.025, 0.2, 0.025], 'prop.med.chrome'), cyl('shade', 8, [0, 0.2, 0], [0.22, 0.17, 0.22], 'prop.lodge.shade')],
    ...SMALL,
  }
}

/** Writing desk (owner O19: a desk, not a PC): a top on two side panels, a shallow drawer, a back rail. */
export function lodgeDesk(): EntityDef {
  return {
    def: 'lodge.desk',
    parts: [
      box('top', [0, 0.72, 0], [1.2, 0.04, 0.6], 'prop.lodge.wood'),
      box('sideL', [-0.57, 0, 0], [0.04, 0.72, 0.56], 'prop.lodge.frame'),
      box('sideR', [0.57, 0, 0], [0.04, 0.72, 0.56], 'prop.lodge.frame'),
      box('drawer', [0.25, 0.6, -0.02], [0.5, 0.11, 0.5], 'prop.lodge.frame'),
      box('pull', [0.25, 0.64, -0.28], [0.12, 0.02, 0.02], 'prop.med.chrome'),
      box('rail', [0, 0.3, 0.26], [1.1, 0.06, 0.03], 'prop.lodge.frame'),
    ],
    ...BASE,
  }
}

/** Desk chair: four legs, a seat with a cushion, a slatted back. Faces −z. */
export function lodgeChair(): EntityDef {
  return {
    def: 'lodge.chair',
    parts: [
      ...corners(0.19, 0.18).map(([x, z], i) => box(`leg${i}`, [x, 0, z], [0.04, 0.44, 0.04], 'prop.lodge.frame')),
      box('seat', [0, 0.44, 0], [0.44, 0.04, 0.42], 'prop.lodge.wood'),
      box('cushion', [0, 0.48, -0.01], [0.38, 0.04, 0.36], 'prop.lodge.duvet'),
      box('postL', [-0.19, 0.48, 0.19], [0.04, 0.42, 0.04], 'prop.lodge.frame'),
      box('postR', [0.19, 0.48, 0.19], [0.04, 0.42, 0.04], 'prop.lodge.frame'),
      ...[0.62, 0.76].map((y, i) => box(`slat${i}`, [0, y, 0.19], [0.36, 0.06, 0.02], 'prop.lodge.wood')),
    ],
    ...BASE,
  }
}

/** An open notebook with a pen across it. */
export function lodgeNotebook(): EntityDef {
  return {
    def: 'lodge.notebook',
    parts: [box('cover', [0, 0, 0], [0.3, 0.012, 0.22], 'prop.lodge.cover'), box('pages', [0, 0.012, 0], [0.28, 0.008, 0.2], 'prop.med.paper'), box('pen', [0.06, 0.02, 0], [0.012, 0.012, 0.15], 'prop.med.dark', { rot: [0, 0.5, 0] })],
    ...SMALL,
  }
}

/** A closed book. */
export function lodgeBook(): EntityDef {
  return { def: 'lodge.book', parts: [box('cover', [0, 0, 0], [0.16, 0.04, 0.23], 'prop.lodge.cover2'), box('pages', [0.008, 0.004, 0], [0.145, 0.032, 0.22], 'prop.med.paper')], ...SMALL }
}

/** Wardrobe: two doors, a plinth, a cornice, two pulls. */
export function lodgeWardrobe(): EntityDef {
  return {
    def: 'lodge.wardrobe',
    parts: [
      box('plinth', [0, 0, 0], [0.98, 0.08, 0.56], 'prop.med.dark'),
      box('body', [0, 0.08, 0], [1.0, 1.84, 0.6], 'prop.lodge.wood'),
      box('doorL', [-0.25, 0.12, -0.301], [0.48, 1.76, 0.01], 'prop.lodge.frame'),
      box('doorR', [0.25, 0.12, -0.301], [0.48, 1.76, 0.01], 'prop.lodge.frame'),
      box('pullL', [-0.04, 0.9, -0.31], [0.02, 0.22, 0.02], 'prop.med.chrome'),
      box('pullR', [0.04, 0.9, -0.31], [0.02, 0.22, 0.02], 'prop.med.chrome'),
      box('cornice', [0, 1.92, 0], [1.04, 0.05, 0.64], 'prop.lodge.frame'),
    ],
    ...BASE,
  }
}

/**
 * Shower cabin: a tray, a back wall with the head and mixer, frosted sides and a frosted door with a handle (owner O52,
 * 2026-12-05: "better privacy in the showers"; it was two clear glass sides and an open front). The frost runs from
 * the tray to 1.95 m; a clear strip above lets the steam read.
 */
export function lodgeShower(): EntityDef {
  return {
    def: 'lodge.shower',
    parts: [
      box('tray', [0, 0, 0], [0.95, 0.1, 0.95], 'prop.lodge.ceramic'),
      box('drain', [0, 0.1, 0], [0.12, 0.005, 0.12], 'prop.med.chrome'),
      box('back', [0, 0.1, 0.45], [0.95, 2.0, 0.05], 'prop.lodge.tile'),
      box('sideL', [-0.46, 0.1, 0.02], [0.03, 1.85, 0.86], 'prop.lodge.frost'),
      box('sideR', [0.46, 0.1, 0.02], [0.03, 1.85, 0.86], 'prop.lodge.frost'),
      box('door', [0, 0.1, -0.44], [0.89, 1.85, 0.03], 'prop.lodge.frost'),
      box('frameTop', [0, 1.95, -0.44], [0.95, 0.04, 0.04], 'prop.med.chrome', { collide: false }),
      box('handle', [0.3, 1.0, -0.47], [0.03, 0.3, 0.03], 'prop.med.chrome', { collide: false }),
      box('riser', [0.25, 0.9, 0.41], [0.03, 1.05, 0.03], 'prop.med.chrome'),
      cyl('head', 8, [0.25, 1.95, 0.33], [0.16, 0.03, 0.16], 'prop.med.chrome'),
      box('mixer', [0.25, 1.05, 0.41], [0.12, 0.08, 0.04], 'prop.med.chrome'),
    ],
    ...BASE,
  }
}

/** Basin on a vanity cupboard, a mirror and a light above it. */
export function lodgeVanity(): EntityDef {
  return {
    def: 'lodge.vanity',
    parts: [
      box('cupboard', [0, 0.1, 0.02], [0.8, 0.72, 0.46], 'prop.lodge.frame'),
      box('kick', [0, 0, 0.04], [0.74, 0.1, 0.42], 'prop.med.dark'),
      box('worktop', [0, 0.82, 0], [0.84, 0.04, 0.5], 'prop.lodge.ceramic'),
      cyl('basin', 12, [0, 0.86, -0.02], [0.4, 0.05, 0.3], 'prop.lodge.ceramic'),
      box('tap', [0, 0.86, 0.17], [0.03, 0.14, 0.03], 'prop.med.chrome'),
      box('spout', [0, 0.98, 0.12], [0.03, 0.02, 0.1], 'prop.med.chrome'),
      box('mirror', [0, 1.1, 0.23], [0.66, 0.7, 0.02], 'prop.lodge.mirror'),
      box('light', [0, 1.84, 0.21], [0.5, 0.05, 0.06], 'prop.lodge.light', { shader: 'unlit' }),
    ],
    anchors: { top: [-0.3, 0.86, 0.1] },
    ...BASE,
  }
}

/** Heated towel rail on the wall, a towel over it. */
export function lodgeTowelRail(): EntityDef {
  return {
    def: 'lodge.towel-rail',
    parts: [
      box('postL', [-0.27, 0.2, 0.03], [0.03, 1.0, 0.03], 'prop.med.chrome'),
      box('postR', [0.27, 0.2, 0.03], [0.03, 1.0, 0.03], 'prop.med.chrome'),
      ...[0.4, 0.65, 0.9, 1.15].map((y, i) => box(`bar${i}`, [0, y, 0.03], [0.54, 0.02, 0.02], 'prop.med.chrome')),
      box('towel', [0, 0.72, 0.01], [0.42, 0.5, 0.05], 'prop.lodge.towel'),
    ],
    ...BASE,
  }
}

/** Slatted bench, a folded towel on `top`. */
export function lodgeBench(): EntityDef {
  return {
    def: 'lodge.bench',
    parts: [
      box('legL', [-0.42, 0, 0], [0.05, 0.42, 0.34], 'prop.lodge.frame'),
      box('legR', [0.42, 0, 0], [0.05, 0.42, 0.34], 'prop.lodge.frame'),
      ...[-0.12, 0, 0.12].map((z, i) => box(`slat${i}`, [0, 0.42, z], [0.96, 0.03, 0.09], 'prop.lodge.wood')),
    ],
    anchors: { top: [0.25, 0.45, 0] },
    ...BASE,
  }
}

/** A folded towel. */
export function lodgeTowel(): EntityDef {
  return { def: 'lodge.towel', parts: [box('fold', [0, 0, 0], [0.32, 0.08, 0.24], 'prop.lodge.towel'), box('edge', [0, 0.08, -0.08], [0.32, 0.01, 0.06], 'prop.lodge.linen')], ...SMALL }
}

/** Bath mat on the floor in front of the shower. */
export function lodgeBathMat(): EntityDef {
  return { def: 'lodge.bath-mat', parts: [box('mat', [0, 0, 0], [0.8, 0.015, 0.5], 'prop.lodge.towel')], ...SMALL }
}

// ─── Guest lodgings (slice 3): the seven hotel rooms nobody lives in ────────────────────────────────────────────────

/** A guest bed, made up: the same frame as his, colliding (no box under it), its duvet in one of a pair of slots; a towel set lies on `top`. */
export function lodgeGuestBed(variant: 'a' | 'b' = 'a'): EntityDef {
  const bed = lodgeBed()
  return {
    def: variant === 'a' ? 'lodge.guest-bed' : 'lodge.guest-bed.b',
    parts: bed.parts.map((q) => (q.slot === 'prop.lodge.duvet' && variant === 'b' ? { ...q, slot: 'prop.lodge.duvetB' } : q)),
    anchors: { top: [0, 0.5, -0.55] },
    ...BASE,
    note: '[proposal] slice 3; seeded duvet slot (plan §3: bed colour slot)',
  }
}

/** A frosted screen that hides the wash corner from the room: a panel in a frame on two feet. Long along x. */
export function lodgePartition(): EntityDef {
  return {
    def: 'lodge.partition',
    parts: [
      box('footL', [-0.62, 0, 0], [0.06, 0.04, 0.4], 'prop.lodge.frame'),
      box('footR', [0.62, 0, 0], [0.06, 0.04, 0.4], 'prop.lodge.frame'),
      box('postL', [-0.65, 0.04, 0], [0.05, 1.86, 0.05], 'prop.lodge.frame'),
      box('postR', [0.65, 0.04, 0], [0.05, 1.86, 0.05], 'prop.lodge.frame'),
      box('rail', [0, 1.86, 0], [1.35, 0.05, 0.05], 'prop.lodge.frame'),
      box('panel', [0, 0.12, 0], [1.25, 1.72, 0.03], 'prop.lodge.frost'),
    ],
    ...BASE,
  }
}

/** Luggage rack: a folding frame with webbing straps, empty. */
export function lodgeLuggageRack(): EntityDef {
  return {
    def: 'lodge.luggage-rack',
    parts: [
      ...corners(0.3, 0.17).map(([x, z], i) => box(`leg${i}`, [x, 0, z], [0.03, 0.5, 0.03], 'prop.lodge.frame')),
      box('railF', [0, 0.48, -0.17], [0.64, 0.03, 0.03], 'prop.lodge.frame'),
      box('railB', [0, 0.48, 0.17], [0.64, 0.03, 0.03], 'prop.lodge.frame'),
      ...[-0.18, 0, 0.18].map((x, i) => box(`strap${i}`, [x, 0.49, 0], [0.06, 0.01, 0.34], 'prop.lodge.cover')),
    ],
    ...BASE,
  }
}

/** A rug, in one of a pair of slots. */
export function lodgeRug(variant: 'a' | 'b' = 'a'): EntityDef {
  const slot = variant === 'a' ? 'prop.lodge.rug' : 'prop.lodge.rugB'
  return {
    def: variant === 'a' ? 'lodge.rug' : 'lodge.rug.b',
    parts: [box('rug', [0, 0, 0], [1.8, 0.012, 1.2], slot), box('border', [0, 0.012, 0], [1.6, 0.002, 1.0], 'prop.lodge.linen')],
    ...SMALL,
  }
}

/** The towels a made-up bed carries, folded on its foot. */
export function lodgeTowelSet(): EntityDef {
  return { def: 'lodge.towel-set', parts: [box('large', [0, 0, 0], [0.42, 0.06, 0.3], 'prop.lodge.towel'), box('small', [0.02, 0.06, 0.02], [0.32, 0.05, 0.22], 'prop.lodge.linen')], ...SMALL }
}

export const LODGING_BASE: readonly EntityDef[] = [lodgeGuestBed('a'), lodgeGuestBed('b'), lodgePartition(), lodgeLuggageRack(), lodgeRug('a'), lodgeRug('b'), lodgeTowelSet()]

// ─── The set ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Skins: drawn over the episodes' boxes (they keep colliding). Exempt from the size rule for that reason. */
export const LODGE_SKINS: readonly EntityDef[] = [lodgeBed(), lodgeCassetteTable()]

export const LODGE_BASE: readonly EntityDef[] = [
  lodgeBedside(), lodgeBedLamp(), lodgeDesk(), lodgeChair(), lodgeNotebook(), lodgeBook(), lodgeWardrobe(),
  lodgeShower(), lodgeVanity(), lodgeTowelRail(), lodgeBench(), lodgeTowel(), lodgeBathMat(),
]

/** Gallery entries. */
export const LODGE_PROPS: readonly { info: PropInfo; make: () => EntityDef }[] = [
  { info: { def: 'lodge.bed', title: 'His bed (skin)', place: 'quarters', why: 'He sleeps here each night; the box read as a block (plan §7 slice 2, the P1 gap).' }, make: lodgeBed },
  { info: { def: 'lodge.cassette-table', title: 'Cassette table (skin)', place: 'quarters', why: 'The cassette player stands on it; a table, not a crate.' }, make: lodgeCassetteTable },
  { info: { def: 'lodge.desk', title: 'Writing desk', place: 'quarters', why: 'Owner O19: a desk, not a PC.' }, make: lodgeDesk },
  { info: { def: 'lodge.chair', title: 'Desk chair', place: 'quarters', why: 'Owner O19: a chair.' }, make: lodgeChair },
  { info: { def: 'lodge.wardrobe', title: 'Wardrobe', place: 'quarters', why: 'A lodging keeps clothes.' }, make: lodgeWardrobe },
  { info: { def: 'lodge.bedside', title: 'Bedside table', place: 'quarters', why: 'A bed has a table and a lamp beside it.' }, make: lodgeBedside },
  { info: { def: 'lodge.shower', title: 'Shower cabin', place: 'quarters', why: 'Owner O19: a shower (his shower room).' }, make: lodgeShower },
  { info: { def: 'lodge.vanity', title: 'Basin and mirror', place: 'quarters', why: 'A shower room has a basin under a mirror.' }, make: lodgeVanity },
  { info: { def: 'lodge.guest-bed', title: 'Guest bed, made up', place: 'quarters', why: 'The seven lodgings are hotel rooms nobody lives in: made up and empty (plan §3).' }, make: () => lodgeGuestBed('a') },
  { info: { def: 'lodge.partition', title: 'Frosted partition', place: 'quarters', why: 'A lodging\'s wash corner is screened from the room (plan §3).' }, make: lodgePartition },
  { info: { def: 'lodge.luggage-rack', title: 'Luggage rack', place: 'quarters', why: 'A hotel room keeps a rack for a guest\'s case.' }, make: lodgeLuggageRack },
]
