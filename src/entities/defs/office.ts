/**
 * Office, archive / library and technical props (scene detail grade slice 4, plan `docs/plans/scene-detail-grade.md`
 * §3): the rest of deck 2 at the base grade: the offices (Doctor · historian · PR) and the locked office 3, the archive
 * and the library, the server room. The infirmary reuses the medical kinds (`medical.ts`).
 *
 * Shelving reuses the archive shelf (`stationProps.ts` `archiveShelf`); the library's is the same frame with books
 * (its record slots swapped), so both cost one batch with every other box. Colliders by the size rule. Front = local
 * −z. Units m. Every look and size is `[proposal]`.
 */
import type { EntityDef, Part, Vec3 } from '../types'
import type { PropInfo } from './stationProps'
import { archiveShelf } from './stationProps'

const box = (name: string, at: Vec3, size: Vec3, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'box' }, at, size, slot, ...o })
const cyl = (name: string, segments: 6 | 8 | 12, at: Vec3, size: Vec3, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'cylinder', segments }, at, size, slot, ...o })
const corners = (hx: number, hz: number) => ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sz]) => [sx * hx, sz * hz] as const)

const BASE = { collider: { mode: 'bounds' as const }, instancing: 'batch' as const, note: '[proposal] slice 4' }
const SMALL = { collider: { mode: 'none' as const }, instancing: 'batch' as const, note: '[proposal] slice 4' }

// ─── Office ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Four-drawer filing cabinet. */
export function officeFiling(): EntityDef {
  return {
    def: 'office.filing',
    parts: [
      box('body', [0, 0, 0], [0.47, 1.32, 0.62], 'prop.office.steel'),
      ...[0.06, 0.38, 0.7, 1.02].map((y, i) => box(`drawer${i}`, [0, y, -0.311], [0.42, 0.28, 0.01], 'prop.office.steelB')),
      ...[0.2, 0.52, 0.84, 1.16].map((y, i) => box(`pull${i}`, [0, y, -0.32], [0.12, 0.02, 0.02], 'prop.med.chrome')),
      ...[0.26, 0.58, 0.9, 1.22].map((y, i) => box(`label${i}`, [0, y, -0.318], [0.08, 0.035, 0.005], 'prop.med.paper')),
    ],
    ...BASE,
  }
}

/** Meeting / reading table: a top on four legs and a stretcher. */
export function officeTable(): EntityDef {
  return {
    def: 'office.table',
    parts: [
      box('top', [0, 0.72, 0], [1.6, 0.04, 0.9], 'prop.lodge.wood'),
      ...corners(0.72, 0.38).map(([x, z], i) => box(`leg${i}`, [x, 0, z], [0.06, 0.72, 0.06], 'prop.lodge.frame')),
      box('stretcher', [0, 0.18, 0], [1.38, 0.05, 0.05], 'prop.lodge.frame'),
    ],
    ...BASE,
  }
}

/** Coat stand with a coat on it. */
export function officeCoatStand(): EntityDef {
  return {
    def: 'office.coat-stand',
    parts: [
      ...[0, 1, 2, 3].map((i) => box(`foot${i}`, [0.13 * Math.cos((i * Math.PI) / 2), 0, 0.13 * Math.sin((i * Math.PI) / 2)], [0.06, 0.03, 0.06], 'prop.lodge.frame')),
      cyl('pole', 6, [0, 0, 0], [0.04, 1.75, 0.04], 'prop.lodge.frame'),
      ...[0, 1, 2].map((i) => box(`hook${i}`, [0.08 * Math.cos((i * 2 * Math.PI) / 3), 1.66, 0.08 * Math.sin((i * 2 * Math.PI) / 3)], [0.03, 0.03, 0.03], 'prop.med.chrome')),
      box('coat', [0.09, 0.95, 0], [0.12, 0.72, 0.36], 'prop.office.coat'),
    ],
    ...BASE, // hung with coats it is 0.36 m across: furniture by the size rule
  }
}

/** A plant in a pot: a tapered pot and a crown of leaves (three faceted caps). */
export function officePlant(): EntityDef {
  return {
    def: 'office.plant',
    parts: [
      cyl('pot', 8, [0, 0, 0], [0.34, 0.38, 0.34], 'prop.office.pot'),
      cyl('soil', 8, [0, 0.36, 0], [0.3, 0.02, 0.3], 'prop.med.dark'),
      cyl('stem', 6, [0, 0.38, 0], [0.04, 0.4, 0.04], 'prop.office.stem'),
      { name: 'crown', prim: { kind: 'cone', segments: 8 }, at: [0, 0.62, 0], size: [0.62, 0.5, 0.62], slot: 'prop.office.leaf' },
      { name: 'crownB', prim: { kind: 'cone', segments: 8 }, at: [0.06, 0.88, -0.04], size: [0.44, 0.4, 0.44], slot: 'prop.office.leafB' },
    ],
    ...BASE,
  }
}

/** A framed photo standing on a desk (someone's own thing). */
export function officeFrame(): EntityDef {
  return { def: 'office.frame', parts: [box('frame', [0, 0, 0], [0.16, 0.2, 0.02], 'prop.lodge.frame', { rot: [-0.2, 0, 0] }), box('photo', [0, 0.02, -0.012], [0.12, 0.15, 0.005], 'prop.office.photo', { rot: [-0.2, 0, 0] })], ...SMALL }
}

/** A storage box (office 3's packed-up desk). */
export function officeBox(): EntityDef {
  return { def: 'office.box', parts: [box('box', [0, 0, 0], [0.5, 0.32, 0.38], 'prop.office.card'), box('lid', [0, 0.32, 0], [0.52, 0.04, 0.4], 'prop.office.cardB')], ...BASE }
}

// ─── Archive / library ──────────────────────────────────────────────────────────────────────────────────────────────

/** The library's shelf: the archive shelf's frame with books in the record slots. */
export function libraryShelf(): EntityDef {
  const a = archiveShelf()
  const swap: Record<string, string> = { 'prop.archive.boxA': 'prop.lib.bookA', 'prop.archive.boxB': 'prop.lib.bookB', 'prop.archive.boxC': 'prop.lib.bookC' }
  return { ...a, def: 'lib.shelf', parts: a.parts.map((q) => ({ ...q, slot: swap[q.slot] ?? q.slot })), note: '[proposal] slice 4: archiveShelf with books' }
}

/** Listening booth: a three-sided cubicle with a seat, a desk shelf and a cassette deck with headphones. Open front. */
export function archiveBooth(): EntityDef {
  return {
    def: 'archive.booth',
    parts: [
      box('back', [0, 0, 0.47], [1.2, 2.0, 0.06], 'prop.office.panel'),
      box('sideL', [-0.57, 0, 0.02], [0.06, 2.0, 0.96], 'prop.office.panel'),
      box('sideR', [0.57, 0, 0.02], [0.06, 2.0, 0.96], 'prop.office.panel'),
      box('roof', [0, 2.0, 0.02], [1.2, 0.05, 0.96], 'prop.office.panel'),
      box('felt', [0, 0.9, 0.43], [1.06, 0.8, 0.02], 'prop.office.felt'),
      box('shelf', [0, 0.74, 0.25], [1.06, 0.04, 0.4], 'prop.lodge.wood'),
      box('deck', [0, 0.78, 0.28], [0.36, 0.08, 0.22], 'prop.med.dark'),
      box('window', [0, 0.82, 0.168], [0.14, 0.04, 0.01], 'prop.office.amber', { shader: 'unlit' }),
      box('phones', [0.3, 0.78, 0.3], [0.16, 0.06, 0.14], 'prop.med.dark'),
      box('stool', [0, 0, -0.1], [0.38, 0.46, 0.36], 'prop.lodge.duvet'),
    ],
    ...BASE,
  }
}

/** Book trolley: two sloped shelves of books on casters. */
export function archiveTrolley(): EntityDef {
  return {
    def: 'archive.trolley',
    parts: [
      ...corners(0.38, 0.18).map(([x, z], i) => cyl(`caster${i}`, 6, [x, 0, z], [0.06, 0.06, 0.06], 'prop.med.dark')),
      box('base', [0, 0.06, 0], [0.84, 0.05, 0.42], 'prop.lodge.frame'),
      box('spine', [0, 0.11, 0], [0.84, 0.7, 0.03], 'prop.lodge.frame'),
      box('shelfA', [0, 0.32, -0.1], [0.82, 0.03, 0.2], 'prop.lodge.wood', { rot: [0.25, 0, 0] }),
      box('shelfB', [0, 0.32, 0.1], [0.82, 0.03, 0.2], 'prop.lodge.wood', { rot: [-0.25, 0, 0] }),
      ...[-0.3, -0.12, 0.06, 0.24].map((x, i) => box(`book${i}`, [x, 0.35, -0.1], [0.12, 0.24, 0.17], i % 2 ? 'prop.lib.bookA' : 'prop.lib.bookC')),
      ...[-0.24, 0.0, 0.2].map((x, i) => box(`bookB${i}`, [x, 0.35, 0.1], [0.14, 0.22, 0.17], 'prop.lib.bookB')),
      box('handle', [0.44, 0.7, 0], [0.03, 0.03, 0.4], 'prop.med.chrome'),
    ],
    ...BASE,
  }
}

/** A library ladder leaning on a shelf (its feet on the floor, its top against the shelf's cap). */
export function archiveLadder(): EntityDef {
  return {
    def: 'archive.ladder',
    parts: [
      // The lean as four stepped rail segments (a rotated part would widen the footprint to its bounding sphere).
      ...[0, 1, 2, 3].flatMap((k) => [-0.22, 0.22].map((x) => box(`rail${x < 0 ? 'L' : 'R'}${k}`, [x, k * 0.475, (k + 0.5) * 0.475 * 0.22], [0.05, 0.48, 0.05], 'prop.lodge.wood'))),
      ...[0.3, 0.65, 1.0, 1.35, 1.7].map((y, i) => box(`rung${i}`, [0, y, y * 0.22], [0.44, 0.04, 0.04], 'prop.lodge.frame')),
    ],
    ...BASE,
  }
}

// ─── Technical ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** A row of four server racks with blinking status lights and a cable tray above them. Long along x. */
export function techRackRow(): EntityDef {
  const parts: Part[] = []
  for (let i = 0; i < 4; i++) {
    const x = -0.9 + i * 0.6
    parts.push(box(`rack${i}`, [x, 0, 0], [0.58, 2.0, 1.0], 'prop.tech.rack'))
    parts.push(box(`door${i}`, [x, 0.05, -0.501], [0.52, 1.88, 0.01], 'prop.tech.mesh'))
    for (let k = 0; k < 6; k++) parts.push(box(`led${i}.${k}`, [x - 0.18 + (k % 3) * 0.06, 1.55 - Math.floor(k / 3) * 0.5 - i * 0.07, -0.507], [0.025, 0.02, 0.005], (i + k) % 4 === 0 ? 'prop.tech.ledAmber' : 'prop.tech.led', { shader: 'unlit' }))
  }
  parts.push(box('tray', [0, 2.35, 0], [2.5, 0.08, 0.36], 'prop.tech.tray'))
  for (let i = 0; i < 4; i++) parts.push(box(`drop${i}`, [-0.9 + i * 0.6, 2.0, 0.1], [0.08, 0.35, 0.08], 'prop.med.dark'))
  return { def: 'tech.rack-row', parts, ...BASE }
}

// ─── The set ────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * A large floor-standing printer / copier (O95, ledger Q51 `[assumed]`: beside the library's public PC; Q26 makes it
 * the key-card forging station later): a cabinet with paper trays, the scanner lid on top, a control panel, an output
 * tray. Props only.
 */
export function printerLarge(): EntityDef {
  return {
    def: 'office.printer-large',
    parts: [
      box('body', [0, 0.1, 0.02], [1.0, 1.0, 0.66], 'prop.office.steel'),
      box('plinth', [0, 0, 0.03], [0.96, 0.1, 0.62], 'prop.med.dark'),
      ...[0.16, 0.38].map((y, i) => box(`tray${i}`, [0, y, -0.315], [0.86, 0.18, 0.02], 'prop.office.steelB', { collide: false })),
      ...[0.25, 0.47].map((y, i) => box(`pull${i}`, [0, y, -0.33], [0.3, 0.02, 0.02], 'prop.med.chrome', { collide: false })),
      box('lid', [0, 1.1, 0.02], [0.92, 0.08, 0.6], 'prop.med.dark'),
      box('panel', [0.28, 1.1, -0.22], [0.3, 0.06, 0.16], 'prop.med.dark', { collide: false }),
      box('screen', [0.28, 1.16, -0.22], [0.2, 0.01, 0.1], 'prop.amen.screen', { collide: false, shader: 'unlit' }),
      box('out', [-0.62, 0.7, 0.02], [0.26, 0.03, 0.4], 'prop.office.steelB', { collide: false }),
      box('paper', [-0.6, 0.73, 0.02], [0.21, 0.03, 0.3], 'prop.med.paper', { collide: false }),
    ],
    ...BASE,
  }
}

export const OFFICE_BASE: readonly EntityDef[] = [
  printerLarge(),
  officeFiling(), officeTable(), officeCoatStand(), officePlant(), officeFrame(), officeBox(),
  archiveShelf(), libraryShelf(), archiveBooth(), archiveTrolley(), archiveLadder(), techRackRow(),
]

export const OFFICE_PROPS: readonly { info: PropInfo; make: () => EntityDef }[] = [
  { info: { def: 'office.printer-large', title: 'Large printer', place: 'archive', why: 'Owner O95 / Q51: the library’s public PC has a large printer beside it (the forging station of Q26).' }, make: printerLarge },
  { info: { def: 'office.filing', title: 'Filing cabinet', place: 'office', why: 'The offices keep files (plan §3: filing cabinets).' }, make: officeFiling },
  { info: { def: 'office.table', title: 'Meeting / reading table', place: 'office', why: 'The offices meet round a table; the archive and the library read at one.' }, make: officeTable },
  { info: { def: 'office.plant', title: 'Office plant', place: 'office', why: 'A shared office keeps a plant.' }, make: officePlant },
  { info: { def: 'office.coat-stand', title: 'Coat stand', place: 'office', why: 'Three people work here; a coat stand by the door.' }, make: officeCoatStand },
  { info: { def: 'lib.shelf', title: 'Library shelf', place: 'archive', why: 'The library stages `shelves`; the archive\'s frame with books.' }, make: libraryShelf },
  { info: { def: 'archive.booth', title: 'Listening booth', place: 'archive', why: 'The archive needs "shelves / listening booth" (SCENARIO §4b).' }, make: archiveBooth },
  { info: { def: 'archive.trolley', title: 'Book trolley', place: 'archive', why: 'Records and books on their way back to a shelf.' }, make: archiveTrolley },
  { info: { def: 'tech.rack-row', title: 'Server racks', place: 'server', why: 'The server room: racks in rows, status lights, a cable tray (plan §3).' }, make: techRackRow },
]
