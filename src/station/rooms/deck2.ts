/**
 * The rest of deck 2 at the base grade (scene detail grade slice 4, plan `docs/plans/scene-detail-grade.md` §3, §7):
 * the infirmary, the offices (Doctor · historian · PR), the locked office 3, the archive, the library, the server room.
 *
 * Story anchors kept clear (and a path from the street door to each): the Doctor's and the PR's office spots and the
 * historian's archive spot (`episodes/personnel.ts` `OFFICE`, copied here as numbers: station is below episodes,
 * import direction M0; `deck2.test.ts` checks they still match), and the archive's tour point (`sectorLayout.ts`).
 * The archive's **third shelf** (the historian's thread: "the archive index skips a shelf, the third one") is the
 * third from the street door, item key `third-shelf`.
 *
 * Every position is `[proposal]`.
 */
import { PAVILIONS, toLocal } from '../pavilions'
import type { RoomSpec, StoryAnchor } from './types'

const pav = (id: string) => PAVILIONS.find((p) => p.id === id)!

/** Staff spots and tour points inside these rooms (world x, z). */
export const DECK2_SPOTS = {
  director: { room: 'off', x: 21, z: -39 },
  pr: { room: 'off', x: 23, z: -40.5 },
  historian: { room: 'arch', x: 33, z: -33 },
  archiveTour: { room: 'arch', x: 31, z: -31 },
} as const

/** A world spot as a story anchor in its room's fractions. */
function anchor(key: keyof typeof DECK2_SPOTS, r: number): StoryAnchor {
  const s = DECK2_SPOTS[key]
  const p = pav(s.room)
  const [u, v] = toLocal(p, s.x, s.z)
  return { key, u: u / p.rx, v: v / p.rz, r }
}

/** A floor item `d` m from a spot toward the room's −u end, its front facing the spot (clear of the path to the PR). */
function deskBeside(key: keyof typeof DECK2_SPOTS, d: number): { u: number; v: number } {
  const s = DECK2_SPOTS[key]
  const p = pav(s.room)
  const [u, v] = toLocal(p, s.x, s.z)
  return { u: (u - d) / p.rx, v: v / p.rz }
}

/** A floor item `d` m from a spot toward the room's +u end, its front facing the spot. */
function deskBesidePlus(key: keyof typeof DECK2_SPOTS, d: number): { u: number; v: number } {
  const s = DECK2_SPOTS[key]
  const p = pav(s.room)
  const [u, v] = toLocal(p, s.x, s.z)
  return { u: (u + d) / p.rx, v: v / p.rz }
}

/**
 * O48 (playthrough 2026-12-05: "desk positions need work"): the walk from the street door to the window is the room's
 * aisle (the staff spots stand in it, and the dresser keeps a straight 1.2 m path to each); the two desks stand either
 * side of it, parallel to it, each facing its owner across the aisle: the Doctor's on the −u side of her spot, the
 * PR's on the +u side of his. Before, his desk stood between him and the window with his back to the door.
 */
const docDesk = deskBeside('director', 1.05)
const prDesk = deskBesidePlus('pr', 1.05)

export const INF_SPEC: RoomSpec = {
  archetype: 'medical',
  items: [
    { key: 'bed-1', def: 'med.ward-bed', at: 'wall', t: 0.42 },
    { key: 'side-1', def: 'lodge.bedside', at: 'by', parent: 'bed-1', anchor: 'base', dx: 0.82, out: -0.75, turn: 0 },
    { key: 'drip-1', def: 'med.drip', at: 'by', parent: 'bed-1', anchor: 'base', dx: -0.75, out: -0.6, turn: 0 },
    { key: 'bed-2', def: 'med.ward-bed', at: 'wall', t: 0.58 },
    { key: 'side-2', def: 'lodge.bedside', at: 'by', parent: 'bed-2', anchor: 'base', dx: -0.82, out: -0.75, turn: 0 },
    { key: 'screen', def: 'lodge.partition', at: 'floor', u: 0, v: -0.55, yaw: Math.PI / 2 },
    { key: 'visitor', def: 'lodge.chair', at: 'by', parent: 'bed-2', anchor: 'base', dx: 0.95, out: 0.2, turn: -Math.PI / 2 },
    { key: 'shelf', def: 'med.shelf', at: 'wall', t: -0.32 },
    { key: 'trolley', def: 'med.trolley', at: 'wall', t: 0.1, gap: 0.1 },
    { key: 'dish', def: 'med.dish', at: 'on', parent: 'trolley', anchor: 'top', dx: -0.1 },
    { key: 'bin', def: 'med.bin', at: 'wall', t: -0.16 },
  ],
}

export const OFF_SPEC: RoomSpec = {
  archetype: 'office',
  story: [anchor('director', 0.6), anchor('pr', 0.6)],
  items: [
    // The Doctor's desk on the aisle's −u side, facing her spot (O48).
    { key: 'doc-desk', def: 'med.desk', at: 'floor', u: docDesk.u, v: docDesk.v, yaw: -Math.PI / 2 },
    { key: 'doc-computer', def: 'med.computer', at: 'on', parent: 'doc-desk', anchor: 'top', dx: -0.2, dz: 0.08 },
    { key: 'doc-papers', def: 'med.papers', at: 'on', parent: 'doc-desk', anchor: 'top', dx: 0.35, yaw: 0.2 },
    { key: 'doc-frame', def: 'office.frame', at: 'on', parent: 'doc-desk', anchor: 'top', dx: 0.55, dz: 0.22, yaw: -0.4 },
    // The PR's desk on the aisle's +u side, facing his spot (O48).
    { key: 'pr-desk', def: 'med.desk', at: 'floor', u: prDesk.u, v: prDesk.v, yaw: Math.PI / 2 },
    { key: 'pr-computer', def: 'med.computer', at: 'on', parent: 'pr-desk', anchor: 'top', dx: 0.1, dz: 0.08 },
    { key: 'pr-plant', def: 'office.plant', at: 'wall', t: 0.36 },
    // The historian's desk (he works in the archive; this is where he writes).
    { key: 'his-desk', def: 'lodge.desk', at: 'wall', t: 0.56 },
    { key: 'his-chair', def: 'lodge.chair', at: 'by', parent: 'his-desk', out: 0.3 },
    { key: 'his-books', def: 'lodge.book', at: 'on', parent: 'his-desk', anchor: 'top', dx: -0.35, yaw: 0.2 },
    { key: 'his-notes', def: 'lodge.notebook', at: 'on', parent: 'his-desk', anchor: 'top', dx: 0.1 },
    // Shared: filing cabinets by the door, a meeting table, a coat stand.
    { key: 'filing-1', def: 'office.filing', at: 'wall', t: 0.15 },
    { key: 'filing-2', def: 'office.filing', at: 'wall', t: 0.18 },
    { key: 'table', def: 'office.table', at: 'floor', u: -0.45, v: 0.05, yaw: 0 },
    { key: 'table-chair-1', def: 'lodge.chair', at: 'by', parent: 'table', anchor: 'base', dx: -0.4, out: 0.75, turn: Math.PI },
    { key: 'table-chair-2', def: 'lodge.chair', at: 'by', parent: 'table', anchor: 'base', dx: 0.4, out: 0.75, turn: Math.PI },
    { key: 'table-chair-3', def: 'lodge.chair', at: 'by', parent: 'table', anchor: 'base', dx: 0, out: -0.75, turn: 0 },
    { key: 'coats', def: 'office.coat-stand', at: 'wall', t: -0.12 },
  ],
}

export const OFF3_SPEC: RoomSpec = {
  archetype: 'office',
  items: [
    { key: 'desk', def: 'med.desk', at: 'wall', t: 0.5 },
    { key: 'chair', def: 'med.chair', at: 'by', parent: 'desk', out: 0.35 },
    { key: 'box-1', def: 'office.box', at: 'wall', t: 0.32 },
    { key: 'box-2', def: 'office.box', at: 'on', parent: 'box-1', anchor: 'top', yaw: 0.2 },
    { key: 'box-3', def: 'office.box', at: 'wall', t: 0.68 },
    { key: 'filing', def: 'office.filing', at: 'wall', t: -0.15 },
  ],
}

export const ARCH_SPEC: RoomSpec = {
  archetype: 'archive',
  story: [anchor('historian', 0.7), anchor('archiveTour', 0.8)],
  items: [
    // Shelves, counted from the street door: two in the near row, the third in the far row, the fourth on the wall.
    // Four, not five: on the 1 m crowd grid a fifth (or the table between the rows) walls off a pocket (slice 4).
    { key: 'shelf-1', def: 'prop.archive-shelf.3x4', at: 'floor', u: 0.35, v: 0.05, yaw: Math.PI },
    { key: 'shelf-2', def: 'prop.archive-shelf.3x4', at: 'floor', u: -0.36, v: -0.05, yaw: Math.PI },
    { key: 'third-shelf', def: 'prop.archive-shelf.3x4', at: 'floor', u: 0.2, v: -0.55, yaw: Math.PI },
    { key: 'shelf-4', def: 'prop.archive-shelf.3x4', at: 'wall', t: -0.27 },
    { key: 'ladder', def: 'archive.ladder', at: 'by', parent: 'third-shelf', anchor: 'base', dx: -0.9, out: 0.45, turn: Math.PI },
    { key: 'booth', def: 'archive.booth', at: 'wall', t: 0.36 },
    { key: 'table', def: 'office.table', at: 'floor', u: -0.35, v: -0.45, yaw: 0 },
    { key: 'table-chair', def: 'lodge.chair', at: 'by', parent: 'table', anchor: 'base', dx: 0, out: 0.75, turn: Math.PI },
    { key: 'table-lamp', def: 'med.desk-lamp', at: 'on', parent: 'table', anchor: 'top', dx: -0.5, dz: 0.2 },
    { key: 'trolley', def: 'archive.trolley', at: 'wall', t: -0.15, gap: 0.1 },
  ],
}

export const LIB_SPEC: RoomSpec = {
  archetype: 'archive',
  items: [
    // Shelves round the outer arc.
    ...[0.3, 0.38, 0.46, 0.54, 0.62, 0.7].map((t, i) => ({ key: `wall-shelf-${i + 1}`, def: 'lib.shelf', at: 'wall' as const, t })),
    // A free-standing double row in the middle.
    { key: 'row-1', def: 'lib.shelf', at: 'floor', u: -0.16, v: -0.3, yaw: Math.PI },
    { key: 'row-2', def: 'lib.shelf', at: 'floor', u: 0.16, v: -0.3, yaw: Math.PI },
    { key: 'ladder', def: 'archive.ladder', at: 'by', parent: 'row-1', anchor: 'base', dx: 0.9, out: 0.45, turn: Math.PI },
    // Reading tables toward the door, two chairs and a lamp each.
    { key: 'table-1', def: 'office.table', at: 'floor', u: -0.4, v: 0.3, yaw: 0 },
    { key: 'chair-1a', def: 'lodge.chair', at: 'by', parent: 'table-1', anchor: 'base', dx: -0.4, out: 0.75, turn: Math.PI },
    { key: 'chair-1b', def: 'lodge.chair', at: 'by', parent: 'table-1', anchor: 'base', dx: 0.4, out: -0.75, turn: 0 },
    { key: 'lamp-1', def: 'med.desk-lamp', at: 'on', parent: 'table-1', anchor: 'top', dx: 0.5 },
    // O95 / Q51 `[assumed]`: the public PC on the second reading table's place, the large printer beside it (props only;
    // forging a key card there is Q26). Desk, computer, chair and printer (four colliders) take the table and its two
    // chairs (three) and the second plant's place in the 400 cap (Q49).
    { key: 'pc-desk', def: 'med.desk', at: 'floor', u: 0.36, v: 0.3, yaw: 0 },
    { key: 'pc', def: 'med.computer', at: 'on', parent: 'pc-desk', anchor: 'top', dx: -0.15, dz: 0.08 },
    { key: 'pc-chair', def: 'med.chair', at: 'by', parent: 'pc-desk', out: 0.35 },
    { key: 'printer', def: 'office.printer-large', at: 'by', parent: 'pc-desk', anchor: 'base', dx: 1.35, out: 0.05, turn: 0 },
    { key: 'trolley', def: 'archive.trolley', at: 'floor', u: 0, v: -0.62, yaw: 0.3 },
    { key: 'plant-1', def: 'office.plant', at: 'wall', t: 0.18 }, // its pair (t −0.18) gave way to the printer's collider (Q49 cap)
  ],
}

export const SRV_SPEC: RoomSpec = {
  archetype: 'technical',
  items: [
    { key: 'racks-1', def: 'tech.rack-row', at: 'floor', u: 0, v: -0.05, yaw: Math.PI },
    { key: 'racks-2', def: 'tech.rack-row', at: 'floor', u: 0, v: -0.55, yaw: Math.PI },
    { key: 'console', def: 'med.desk', at: 'wall', t: 0.3 },
    { key: 'console-screen', def: 'med.computer', at: 'on', parent: 'console', anchor: 'top', dx: -0.1, dz: 0.08 },
    { key: 'console-chair', def: 'med.chair', at: 'by', parent: 'console', out: 0.35 },
    { key: 'filing', def: 'office.filing', at: 'wall', t: -0.3 },
  ],
}

/**
 * The canteen (O82, Q37 settled 2026-12-05: the plaza café leaves deck 1, "much smaller, on the second floor as a
 * canteen"): an order counter with the coffee machine on it, a drinks fridge and the menu board along the glass, five
 * tables of two for the staff and the residents' visitors, a planter. `[proposal]`.
 */
export const CANTEEN_SPEC: RoomSpec = {
  archetype: 'hospitality',
  items: [
    { key: 'counter', def: 'amen.order-counter', at: 'wall', t: 0.5 },
    { key: 'coffee', def: 'amen.coffee-machine', at: 'on', parent: 'counter', anchor: 'top', dx: 0.05 },
    { key: 'fridge', def: 'amen.fridge', at: 'wall', t: 0.36 },
    { key: 'menu', def: 'amen.menu-board', at: 'wall', t: 0.64, gap: 0.3 },
    ...([[-0.5, 0.05], [0, -0.05], [0.5, 0.05], [-0.25, 0.42], [0.25, 0.42]] as const).flatMap(([u, v], i) => [
      { key: `table-${i + 1}`, def: 'amen.cafe-table', at: 'floor' as const, u, v, yaw: 0 },
      { key: `chair-${i + 1}a`, def: 'amen.cafe-chair', at: 'by' as const, parent: `table-${i + 1}`, anchor: 'base', dx: -0.72, out: 0, turn: Math.PI / 2 },
      { key: `chair-${i + 1}b`, def: 'amen.cafe-chair', at: 'by' as const, parent: `table-${i + 1}`, anchor: 'base', dx: 0.72, out: 0, turn: -Math.PI / 2 },
    ]),
    { key: 'plant', def: 'amen.planter-tree', at: 'wall', t: -0.3 },
  ],
}

export const DECK2_SPECS: Readonly<Record<string, RoomSpec>> = { inf: INF_SPEC, off: OFF_SPEC, off3: OFF3_SPEC, arch: ARCH_SPEC, lib: LIB_SPEC, srv: SRV_SPEC, cafe: CANTEEN_SPEC }
