/**
 * Deck 1 at the base grade (scene detail grade, deck 1 slice, plan `docs/plans/scene-detail-grade.md` §3, §7 slice 5;
 * owner orders O61 O62 O63 O65, and round 2 O72 O75 O77 O81 O82, playthrough 2026-12-05): the reception and its
 * seating (seats 12, with luggage), the barista's café (an order counter and fridges inside, twelve tables of four
 * outside), the security room with the isolator, the gift shop, the cinema and the bar joined to it, the observation
 * lounge and its two side lounges, the quiet room, the music room (O97, round 3: the old workshop; the workshop and the
 * mechanic went to the underdeck, `underdeck.ts`) and life support (the air and water plant). The café left for deck 2
 * as the canteen (`deck2.ts`). The washrooms are `washrooms.ts`.
 *
 * Story anchors kept clear (and a path from the street door to each): the lift's door in the reception (the arrival
 * route; the desk beside it stays as built), the guard's post in front of the monitor desk, and the standing spots of
 * the people another session places by pavilion id (the clerk in the gift shop). The
 * reception's kiosk (the guard post by the gate, ledger Q27) is a station prop outside the room and is not touched.
 *
 * Every position is `[proposal]`.
 */
import type { Placement } from '@/entities'
import { PAVILIONS, doorOf, toLocal, toWorld } from '../pavilions'
import { SECTOR, deckFloorY } from '../sectorLayout'
import type { RoomSpec, StoryAnchor } from './types'

const pav = (id: string) => PAVILIONS.find((p) => p.id === id)!

/** A world spot as a story anchor in its room's fractions. */
function anchorAt(room: string, key: string, x: number, z: number, r: number): StoryAnchor {
  const p = pav(room)
  const [u, v] = toLocal(p, x, z)
  return { key, u: u / p.rx, v: v / p.rz, r }
}

/** World story spots on deck 1 (x, z). */
export const DECK1_SPOTS = {
  /** 1.2 m in front of the lift's door (deck 1, north face of the shaft): the arrival route's first step. */
  liftDoor: { room: 'rec', x: 0, z: SECTOR.lift.z1 + 1.2 },
  /** In front of the reception desk (the box beside the lift, `sectorLayout.ts`). */
  desk: { room: 'rec', x: 4.5, z: -60.6 },
  /** O76 (round 2): where the gift shop's clerk stands, beside the counter facing the door; another session places her here. */
  clerk: spotAt('gift', -0.8, -0.05),
  /** Q48 (owner 2026-12-05: "put the barista behind the order counter"): between the minibar's counter and its back glass. */
  barista: spotAt('mini', 0, -0.77),
} as const

/** How far the minibar's order counter stands off its back glass (Q48: room for the barista behind it), m. */
export const MINI_COUNTER_GAP = 1.4

/** A spot of `room` at fractions (u, v) of its semi-axes, as world (x, z). */
function spotAt(room: string, fu: number, fv: number): { room: string; x: number; z: number } {
  const p = pav(room)
  const [x, z] = toWorld(p, fu * p.rx, fv * p.rz)
  return { room, x: +x.toFixed(2), z: +z.toFixed(2) }
}

/** A story anchor on a `DECK1_SPOTS` spot. */
function spotAnchor(key: 'clerk', r: number): StoryAnchor {
  const s = DECK1_SPOTS[key]
  return anchorAt(s.room, key, s.x, s.z, r)
}

/** A seating group against the wall at `t`: a sofa, a low table before it, an armchair each side. */
const group = (k: string, t: number, variant: 'a' | 'b' = 'a', dx = 1.15) => {
  const arm = variant === 'a' ? 'amen.armchair' : 'amen.armchair.b'
  return [
    { key: `${k}-sofa`, def: variant === 'a' ? 'amen.sofa' : 'amen.sofa.b', at: 'wall' as const, t },
    { key: `${k}-table`, def: 'amen.low-table', at: 'by' as const, parent: `${k}-sofa`, anchor: 'base', out: 1.25, turn: 0 },
    { key: `${k}-arm-1`, def: arm, at: 'by' as const, parent: `${k}-table`, anchor: 'base', dx: -dx, out: 0, turn: Math.PI / 2 },
    { key: `${k}-arm-2`, def: arm, at: 'by' as const, parent: `${k}-table`, anchor: 'base', dx, out: 0, turn: -Math.PI / 2 },
  ]
}

// ─── Reception and its seating ──────────────────────────────────────────────

export const REC_SPEC: RoomSpec = {
  archetype: 'reception',
  story: [anchorAt('rec', 'lift-door', DECK1_SPOTS.liftDoor.x, DECK1_SPOTS.liftDoor.z, 1.2), anchorAt('rec', 'desk', DECK1_SPOTS.desk.x, DECK1_SPOTS.desk.z, 0.8)],
  items: [
    { key: 'key-rack', def: 'amen.key-rack', at: 'wall', t: 0.36 },
    { key: 'trolley', def: 'amen.luggage-trolley', at: 'wall', t: -0.3, gap: 0.2 },
    { key: 'tree-1', def: 'amen.planter-tree', at: 'wall', t: 0.12 },
    { key: 'tree-2', def: 'amen.planter-tree', at: 'wall', t: -0.12 },
    { key: 'tree-3', def: 'amen.planter-tree', at: 'wall', t: 0.6 },
    { key: 'lamp', def: 'amen.floor-lamp', at: 'wall', t: -0.42 },
  ],
}

/**
 * The lounge by the lift (O72, round 2: "more sofas and baggage; it should seat 10-12"): two seating groups (a sofa,
 * a low table, two armchairs: five seats each) and a third sofa between them, 13 → 12 with one armchair left out of
 * the second group; luggage trolleys and suitcase piles along the glass.
 */
export const SEAT_SPEC: RoomSpec = {
  archetype: 'lounge',
  items: [
    ...group('g1', 0.5),
    ...group('g2', 0.2, 'b').filter((i) => i.key !== 'g2-arm-2'),
    { key: 'sofa-3', def: 'amen.sofa', at: 'wall', t: 0 },
    { key: 'trolley-1', def: 'amen.luggage-trolley', at: 'wall', t: 0.34, gap: 0.2 },
    { key: 'trolley-2', def: 'amen.luggage-trolley', at: 'wall', t: 0.66, gap: 0.2 },
    { key: 'cases-1', def: 'amen.luggage-pile', at: 'wall', t: 0.06, gap: 0.1 },
    { key: 'cases-2', def: 'amen.luggage-pile', at: 'wall', t: 0.94, gap: 0.1 },
    { key: 'lamp', def: 'amen.floor-lamp', at: 'wall', t: 0.42 },
  ],
}

// ─── The barista's café (O61; O75 round 2: it grows) ─────────────────────────

/**
 * Inside (O75: "an order counter, not a bar desk, and a fridge"): the order counter with the coffee machine on it, two
 * drinks fridges, the menu board. The barista stands behind the counter (Q48), on `DECK1_SPOTS.barista`. Not a story
 * anchor: the solver keeps a straight walk from the door to each anchor, which refuses any counter in front of it
 * ("on the path to barista"); `crew.test.ts` checks the spot stays open floor instead.
 */
export const MINI_SPEC: RoomSpec = {
  archetype: 'hospitality',
  items: [
    { key: 'counter', def: 'amen.order-counter', at: 'wall', t: 0.5, gap: MINI_COUNTER_GAP },
    { key: 'coffee', def: 'amen.coffee-machine', at: 'on', parent: 'counter', anchor: 'top', dx: 0.05 },
    { key: 'fridge-1', def: 'amen.fridge', at: 'wall', t: 0.32 },
    { key: 'fridge-2', def: 'amen.fridge', at: 'wall', t: 0.68 },
  ],
}

/**
 * The café's tables outside (O61; O75: "rotate it slightly; 10-12 tables, a crowd of 50-60 expected"): twelve tables
 * of four in a grid of three by four on the common floor before its door, the grid turned `TERRACE_TURN` off the
 * door's axis (away from the main-gate lane), every second one under a parasol, and the menu board by the door. World
 * yaw follows the turn, so a table's chairs stand square to their table.
 */
export const TERRACE_TURN = -0.2
const TERRACE_COLS = [-6.4, -2.8, 0.8] as const
const TERRACE_ROWS = [3.9, 7.5, 11.1, 14.7] as const

function terrace(): Placement[] {
  const p = pav('mini')
  const d = doorOf(p)!
  const L = Math.hypot(...d.out)
  const n0: [number, number] = [d.out[0] / L, d.out[1] / L]
  const c = Math.cos(TERRACE_TURN)
  const sn = Math.sin(TERRACE_TURN)
  const n: [number, number] = [n0[0] * c - n0[1] * sn, n0[0] * sn + n0[1] * c] // out of the door, turned
  const t: [number, number] = [n[1], -n[0]] // across, toward the minibar's +u side
  const y = deckFloorY(1)
  const at = (u: number, v: number): [number, number] => [d.x + n[0] * v + t[0] * u, d.z + n[1] * v + t[1] * u]
  const yaw = Math.atan2(t[0], t[1]) - Math.PI / 2 // a table's local x along `t`
  const out: Placement[] = []
  let i = 0
  for (const v of TERRACE_ROWS)
    for (const u of TERRACE_COLS) {
      i++
      const [x, z] = at(u, v)
      out.push({ id: `room:mini-terrace:table-${i}`, def: 'amen.cafe-table', at: [x, y, z], yaw })
      if (i % 2) {
        out.push({ id: `room:mini-terrace:pole-${i}`, def: 'amen.parasol-pole', at: [x, y + 0.76, z], yaw })
        out.push({ id: `room:mini-terrace:parasol-${i}`, def: 'amen.parasol', at: [x, y + 2.26, z], yaw: yaw + i * 0.4 })
      }
      // Four chairs, one per side, each facing the table.
      ;([[-0.72, 0, Math.PI / 2], [0.72, 0, -Math.PI / 2], [0, -0.72, 0], [0, 0.72, Math.PI]] as const).forEach(([dx, dz, f], k) => {
        const [cx, cz] = at(u + dx, v + dz)
        out.push({ id: `room:mini-terrace:chair-${i}${'abcd'[k]}`, def: 'amen.cafe-chair', at: [cx, y, cz], yaw: yaw + f })
      })
    }
  const [mx, mz] = at(-3.6, 1.0)
  out.push({ id: 'room:mini-terrace:menu', def: 'amen.menu-board', at: [mx, y, mz], yaw: Math.atan2(-n0[0], -n0[1]) })
  return out
}

/** World placements outside the rooms (base grade), with their collider group: the minibar's terrace. */
export const OUTDOOR_PLACEMENTS: readonly Placement[] = terrace()
export const OUTDOOR_GROUP = 'room:mini-terrace'

// ─── Security (O63) ──────────────────────────────────────────────────────────

export const GUARD_SPEC: RoomSpec = {
  archetype: 'security',
  items: [
    { key: 'desk', def: 'med.desk', at: 'wall', t: 0.5 },
    { key: 'monitors', def: 'amen.monitor-bank', at: 'on', parent: 'desk', anchor: 'top', dz: 0.05 },
    { key: 'chair', def: 'med.chair', at: 'by', parent: 'desk', out: 0.35 },
    { key: 'isolator', def: 'amen.isolator', at: 'wall', t: 0.27 },
    { key: 'lockers-1', def: 'amen.lockers', at: 'wall', t: -0.27 },
    { key: 'lockers-2', def: 'amen.lockers', at: 'wall', t: -0.38 },
    { key: 'bench', def: 'lodge.bench', at: 'by', parent: 'lockers-1', anchor: 'base', out: 1.1, turn: 0 },
    { key: 'coats', def: 'office.coat-stand', at: 'wall', t: 0.13 },
  ],
}

// ─── Gift shop (O62) ─────────────────────────────────────────────────────────

export const GIFT_SPEC: RoomSpec = {
  archetype: 'retail',
  story: [spotAnchor('clerk', 0.8)],
  items: [
    { key: 'counter', def: 'amen.shop-counter', at: 'wall', t: 0.2 },
    { key: 'shelf-1', def: 'amen.shop-shelf', at: 'wall', t: 0.38 },
    { key: 'shelf-2', def: 'amen.shop-shelf', at: 'wall', t: 0.5 },
    { key: 'shelf-3', def: 'amen.shop-shelf', at: 'wall', t: 0.62 },
    { key: 'shelf-4', def: 'amen.shop-shelf', at: 'wall', t: -0.3 },
    { key: 'table-1', def: 'amen.display-table', at: 'floor', u: -0.3, v: 0, yaw: 0 },
    { key: 'table-2', def: 'amen.display-table', at: 'floor', u: 0.3, v: -0.05, yaw: 0 },
    { key: 'cards', def: 'amen.postcard-rack', at: 'floor', u: 0, v: 0.35 },
    { key: 'plant', def: 'office.plant', at: 'wall', t: -0.15 },
  ],
}

// ─── Cinema (O65: larger, in the corner) ─────────────────────────────────────

/** Rows of seats: two blocks of six either side of a central aisle, `CINE_ROWS` deep, facing the screen on the outer wall. */
export const CINE_ROWS = 5
const CINE_ROW_V = [-0.5, -0.36, -0.22, -0.08, 0.06] as const

export const CINE_SPEC: RoomSpec = {
  archetype: 'auditorium',
  items: [
    { key: 'screen', def: 'amen.cinema-screen', at: 'wall', t: 0.5 },
    ...CINE_ROW_V.slice(0, CINE_ROWS).flatMap((v, r) => [
      { key: `row-${r + 1}-l`, def: 'amen.cinema-row.6', at: 'floor' as const, u: -0.23, v, yaw: 0 },
      { key: `row-${r + 1}-r`, def: 'amen.cinema-row.6', at: 'floor' as const, u: 0.23, v, yaw: 0 },
    ]),
    { key: 'projector', def: 'amen.projector', at: 'floor', u: 0.25, v: 0.45, yaw: 0 },
    { key: 'plant-1', def: 'amen.planter-tree', at: 'wall', t: 0.15 },
    { key: 'plant-2', def: 'amen.planter-tree', at: 'wall', t: 0.35 }, // O81: the +u street side is the bar's lens now
  ],
}

// ─── Bar (O81: attached to the cinema; the café is the deck 2 canteen, O82) ──

export const BAR_SPEC: RoomSpec = {
  archetype: 'hospitality',
  items: [
    { key: 'back-bar', def: 'amen.back-bar', at: 'wall', t: 0.5 },
    { key: 'counter', def: 'amen.bar-counter', at: 'by', parent: 'back-bar', anchor: 'base', out: 1.5, turn: 0 },
    ...[-0.9, -0.3, 0.3, 0.9].map((dx, i) => ({ key: `stool-${i + 1}`, def: 'amen.bar-stool', at: 'by' as const, parent: 'counter', out: 0.75, dx })),
    { key: 'table-1', def: 'amen.cafe-table', at: 'floor', u: -0.55, v: 0.1, yaw: 0 },
    { key: 'chair-1a', def: 'amen.cafe-chair', at: 'by', parent: 'table-1', anchor: 'base', dx: -0.72, out: 0, turn: Math.PI / 2 },
    { key: 'chair-1b', def: 'amen.cafe-chair', at: 'by', parent: 'table-1', anchor: 'base', dx: 0.72, out: 0, turn: -Math.PI / 2 },
    { key: 'table-2', def: 'amen.cafe-table', at: 'floor', u: 0.55, v: 0.1, yaw: 0 },
    { key: 'chair-2a', def: 'amen.cafe-chair', at: 'by', parent: 'table-2', anchor: 'base', dx: -0.72, out: 0, turn: Math.PI / 2 },
    { key: 'chair-2b', def: 'amen.cafe-chair', at: 'by', parent: 'table-2', anchor: 'base', dx: 0.72, out: 0, turn: -Math.PI / 2 },
    { key: 'arm-1', def: 'amen.armchair.b', at: 'wall', t: 0.15 }, // O81: the −u end is the inner door to the cinema now
    { key: 'arm-2', def: 'amen.armchair.b', at: 'wall', t: -0.25 },
    { key: 'lamp', def: 'amen.floor-lamp', at: 'wall', t: -0.32 },
  ],
}

// ─── Observation lounge and its two side lounges; the quiet room ─────────────

export const OBS_SPEC: RoomSpec = {
  archetype: 'lounge',
  items: [
    ...group('g1', 0.5),
    { key: 'scope-1', def: 'prop.viewing-scope', at: 'wall', t: 0.44 },
    { key: 'scope-2', def: 'prop.viewing-scope', at: 'wall', t: 0.56 },
    ...group('g2', 0.08, 'b'),
    { key: 'lamp-1', def: 'amen.floor-lamp', at: 'wall', t: 0.14 },
    { key: 'lamp-2', def: 'amen.floor-lamp', at: 'wall', t: 0.86 },
  ],
}

const SIDE_LOUNGE: RoomSpec = {
  archetype: 'lounge',
  mirror: true,
  items: [...group('g', 0.5), { key: 'tree', def: 'amen.planter-tree', at: 'wall', t: 0.3 }, { key: 'lamp', def: 'amen.floor-lamp', at: 'wall', t: 0.66 }],
}

export const QUIET_SPEC: RoomSpec = {
  archetype: 'lounge',
  items: [
    { key: 'lectern', def: 'amen.lectern', at: 'wall', t: 0.5 },
    ...[-0.32, -0.08].flatMap((v, r) => [
      { key: `pew-${r + 1}-l`, def: 'amen.pew', at: 'floor' as const, u: -0.17, v, yaw: 0 },
      { key: `pew-${r + 1}-r`, def: 'amen.pew', at: 'floor' as const, u: 0.17, v, yaw: 0 },
    ]),
    { key: 'tree-1', def: 'amen.planter-tree', at: 'wall', t: 0.36 },
    { key: 'tree-2', def: 'amen.planter-tree', at: 'wall', t: 0.64 },
  ],
}

// ─── Workshop and life support ───────────────────────────────────────────────

/**
 * O97 (round 3) / Q52 `[assumed]`: the workshop became the music room for his profession (a composer). The kit O77 / Q40
 * gave it (benches, tools, his cot) moved with the mechanic to the underdeck (O98, `underdeck.ts`). Here: an upright
 * piano with its stool on the far wall, tubular chimes, a violin on its stand and a snare drum facing the door, a music
 * stand, a floor lamp. Each instrument plays on the interact key (`episodes/musicRoom.ts`); where he stands to play is
 * `musicRoom.ts` (in front of each, kept open floor by the test). Small instruments carry no collider (size rule, Q49).
 */
export const MUSIC_SPEC: RoomSpec = {
  archetype: 'music',
  items: [
    { key: 'piano', def: 'music.piano', at: 'wall', t: 0.5 },
    { key: 'stool', def: 'music.piano-stool', at: 'by', parent: 'piano', out: 0.45 },
    { key: 'chimes', def: 'music.chimes', at: 'wall', t: 0.3 },
    { key: 'violin', def: 'music.violin', at: 'floor', u: -0.32, v: -0.05, yaw: Math.PI },
    { key: 'sheets', def: 'music.stand', at: 'floor', u: -0.55, v: -0.1, yaw: Math.PI },
    { key: 'drum', def: 'music.drum', at: 'floor', u: 0.32, v: -0.05, yaw: Math.PI },
    { key: 'lamp', def: 'amen.floor-lamp', at: 'wall', t: -0.3 },
  ],
}

export const LIFE_SPEC: RoomSpec = {
  archetype: 'technical',
  items: [
    { key: 'tank-1', def: 'amen.tank', at: 'wall', t: 0.42 },
    { key: 'tank-2', def: 'amen.tank', at: 'wall', t: 0.5 },
    { key: 'tank-3', def: 'amen.tank', at: 'wall', t: 0.58 },
    { key: 'scrubber-1', def: 'amen.scrubber', at: 'wall', t: -0.15 },
    { key: 'scrubber-2', def: 'amen.scrubber', at: 'wall', t: -0.35 },
    { key: 'pipes-1', def: 'amen.pipe-run', at: 'floor', u: -0.1, v: -0.05, yaw: 0 },
    { key: 'pipes-2', def: 'amen.pipe-run', at: 'floor', u: 0.25, v: -0.05, yaw: 0 },
    { key: 'pipes-3', def: 'amen.pipe-run', at: 'wall', t: -0.25 },
    { key: 'console', def: 'amen.control-panel', at: 'wall', t: 0.33 },
  ],
}

export const DECK1_SPECS: Readonly<Record<string, RoomSpec>> = {
  rec: REC_SPEC,
  seat: SEAT_SPEC,
  mini: MINI_SPEC,
  guard: GUARD_SPEC,
  gift: GIFT_SPEC,
  cine: CINE_SPEC,
  bar: BAR_SPEC,
  obs: OBS_SPEC,
  obsw: SIDE_LOUNGE,
  obse: SIDE_LOUNGE,
  quiet: QUIET_SPEC,
  work: MUSIC_SPEC,
  life: LIFE_SPEC,
}
