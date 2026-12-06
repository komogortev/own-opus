/**
 * Venue runtime, dressings (EPISODES §3 Dressing, §3e): named sets of instanced boxes a volume wears.
 * `StationLayer` (via `VenueScene`) shows one dressing per volume slot and adds its colliding props
 * to the interior world (`VenueColliders`). A dressing never changes the sector's walls: it only
 * ADDS props, so the slice-1 walk test still covers the station's structure.
 *
 * Every shape, colour and position here is `[proposal]` (owner 2026-12-01: "decoration positions and
 * shapes get calibrated along the episodes' implementation"). The playback device is the one cassette player
 * (owner 2026-12-02), a separate object that moves between the quarters and the stage (`cassetteDevice.ts`).
 *
 * Placement rule: hall props keep clear of the AISLES (the deck 1 legs of `SECTOR_ROUTE`: the
 * main-gate lane, the cross-hall walk to both stair feet, the diagonal to the margin) and of the
 * stair flights' footprints. The physical check is the tour with each dressing on (tests).
 */
import { CONNECTIONS, SECTOR, SECTOR_ROUTE, deckFloorY, type SectorBox } from './sectorLayout'
import { PAVILIONS, doorOf, toWorld } from './pavilions'
import { paint } from '@/render/palette'
import { EXTRA_TREES, bandstandBoxes, chapelBoxes, grassTufts, inParkKeepout, treeAt, treeBoxes } from './hallPark'

export interface DressingBox extends SectorBox {
  color: number
  /** Set: drawn as glass (translucent, unlit) at this opacity. Still collides as its `collide` says. */
  opacity?: number
  /**
   * Set: at the base detail grade the room dresser draws a detailed def over this box (`station/rooms/lab.ts`), so the
   * venue does not draw it; it still collides and closes nav cells exactly as before. `?detail=prototype` draws it.
   */
  skinned?: boolean
}

export interface Dressing {
  id: string
  /** The volume slot it dresses. */
  volume: string
  boxes: readonly DressingBox[]
  note: string
}

const prop = (color: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, collide = true): DressingBox => ({
  kind: 'prop',
  center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
  half: [Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2],
  collide,
  walkable: false,
  color,
})

/** A box of footprint w × d centred at (x, z), from the floor y up h. */
const at = (color: number, x: number, z: number, w: number, d: number, y: number, h: number, collide = true) => prop(color, x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2, collide)

// ─── Aisles (hall) ───────────────────────────────────────────────────────────

const Y1 = deckFloorY(1)
/** Half-width of an aisle, m (two people pass; a body is 0.7 m wide). */
export const AISLE_HALF = 2

/** Deck 1 legs of the tour route inside or crossing the hall, [x0, z0, x1, z1]. */
export const HALL_AISLES: readonly [number, number, number, number][] = SECTOR_ROUTE.flatMap((w, i) => {
  const n = SECTOR_ROUTE[i + 1]
  return n && w.p[1] === Y1 && n.p[1] === Y1 ? [[w.p[0], w.p[2], n.p[0], n.p[2]] as [number, number, number, number]] : []
})

/** Stair footprints (the public flights with their flare, Q162) grown 1 m, plus a 3 m approach at the foot, m. */
const STAIR_KEEPOUT = CONNECTIONS.filter((c) => c.deck === 1).map((c) => ({ x0: c.x0 - (c.flare ?? 0) - 1, x1: c.x1 + (c.flare ?? 0) + 1, z0: c.z0 - 3, z1: c.z1 + 1 }))

function segDist(px: number, pz: number, [x0, z0, x1, z1]: readonly [number, number, number, number]): number {
  const dx = x1 - x0
  const dz = z1 - z0
  const L = dx * dx + dz * dz
  const t = L ? Math.max(0, Math.min(1, ((px - x0) * dx + (pz - z0) * dz) / L)) : 0
  return Math.hypot(px - (x0 + t * dx), pz - (z0 + t * dz))
}

/** True when a footprint of radius `r` at (x, z) on deck 1 keeps clear of every aisle and stair. */
export function clearOfAisles(x: number, z: number, r: number): boolean {
  if (HALL_AISLES.some((s) => segDist(x, z, s) < AISLE_HALF + r)) return false
  return !STAIR_KEEPOUT.some((k) => x + r > k.x0 && x - r < k.x1 && z + r > k.z0 && z - r < k.z1)
}

/** Grid points inside the hall (|x|, |z| ≤ `half`) at `step`, clear of the aisles for radius `r`. */
function hallGrid(step: number, r: number, half = SECTOR.balconyHalf - 1.5): [number, number][] {
  const out: [number, number][] = []
  for (let x = -half; x <= half + 1e-6; x += step) for (let z = -half; z <= half + 1e-6; z += step) if (clearOfAisles(x, z, r)) out.push([x, z])
  return out
}

// ─── The sets ────────────────────────────────────────────────────────────────

const Y2 = deckFloorY(2)

const LAB = PAVILIONS.find((p) => p.id === 'lab')!
/** A point in the lab pavilion's own frame (u along its long axis, v toward the core; its door is at v = +rz). */
const labAt = (u: number, v: number) => toWorld(LAB, u, v)
/** The lab bed's centre (v3.2: the bed bay on the lab's outer side, across from its street door), x, z `[proposal]`. */
export const LAB_BED = (() => {
  const [x, z] = labAt(0, -0.52 * LAB.rz)
  return { x, z }
})()

/** Where he wakes (the owner's "the lab bed"): at the foot of the bed, 2.3 m from its centre, facing it (`EPISODE_START`). */
export const LAB_START = { x: LAB_BED.x, z: LAB_BED.z - 2.3 }
/** The lab's street door (where the Opening lets him out), x, z. */
export const LAB_DOOR = (() => {
  const d = doorOf(LAB)!
  return { x: d.x, z: d.z }
})()
/**
 * The waking light (Opening pass L-A, 2026-12-04): the mood rig's one spotlight hung over the lab bed, straight down,
 * a narrow clinical cone on the bed and the people round it `[proposal]`.
 */
export const OPENING_SPOT = {
  at: [LAB_BED.x, Y2 + 3.4, LAB_BED.z + 0.2] as const,
  target: [LAB_BED.x, Y2, LAB_BED.z + 0.2] as const,
  angle: 0.62,
  penumbra: 0.6,
}

/**
 * Lab (room-ne-a, deck 2): bed, medical cabinet, monitor, IV pole, exam table, a curtain screen. Axis-aligned props in
 * the turned room. Opening pass S-A (2026-12-04): the curtain is drawn back, bunched at the bay's side: across the
 * front it stood 1 m behind his start and filled the first frame (the chase camera sits 3.8 m behind him).
 */
/** The lab's furniture centres, world x, z (shared with the room dresser's skins, `station/rooms/lab.ts`). */
export const LAB_LAYOUT = (() => {
  const { x: bx, z: bz } = LAB_BED
  const [cx, cz] = labAt(0.4 * LAB.rx, -0.25 * LAB.rz) // cabinet, toward the infirmary end
  const [ex, ez] = labAt(-0.42 * LAB.rx, 0.2 * LAB.rz) // exam table, off the door's axis
  return {
    bed: { x: bx, z: bz },
    monitor: { x: bx - 1.6, z: bz + 1.2 },
    ivPole: { x: bx + 1.3, z: bz - 0.6 },
    cabinet: { x: cx, z: cz },
    examTable: { x: ex, z: ez },
    curtain: { x: bx + 2.8, z: bz - 3.3 },
  }
})()

function lab(): DressingBox[] {
  const { x: bx, z: bz } = LAB_BED
  const { x: cx, z: cz } = LAB_LAYOUT.cabinet
  const { x: ex, z: ez } = LAB_LAYOUT.examTable
  const s = (b: DressingBox): DressingBox => ({ ...b, skinned: true })
  return [
    s(at(paint('lab.bed'), bx, bz, 1.0, 2.1, Y2, 0.6)), // bed
    s(at(paint('lab.pillow'), bx, bz + 0.75, 0.8, 0.4, Y2 + 0.6, 0.15, false)), // pillow
    s(at(paint('lab.blanket'), bx, bz - 0.3, 0.95, 1.3, Y2 + 0.6, 0.06, false)), // blanket
    s(at(paint('lab.monitorStand'), bx - 1.6, bz + 1.2, 0.4, 0.4, Y2, 1.4)), // monitor stand
    s(at(paint('lab.monitorScreen'), bx - 1.6, bz + 1.2, 0.6, 0.06, Y2 + 1.4, 0.4, false)), // monitor screen
    s(at(paint('lab.ivPole'), bx + 1.3, bz - 0.6, 0.1, 0.1, Y2, 2.0)), // IV pole
    s(at(paint('lab.cabinet'), cx, cz, 1.2, 1.2, Y2, 1.8)), // medical cabinet
    s(at(paint('lab.cross'), cx, cz - 0.62, 0.3, 0.05, Y2 + 1.3, 0.3, false)), // cross on the cabinet
    s(at(paint('lab.examTable'), ex, ez, 2.0, 0.9, Y2, 0.9)), // exam table
    s(prop(paint('lab.curtain'), bx + 2.55, bx + 3.05, Y2, Y2 + 2.0, bz - 3.5, bz - 3.1)), // curtain screen, drawn back to the bay's side (nearer the bed it seals the bed's far side off the NPC grid)
  ]
}

/** The hall's market stands (the street skin), x, z: the ones clear of the aisles stand. */
export const HALL_STALLS: readonly [number, number][] = ([[-14, -16], [8, -17], [14, 14], [-6, 16]] as [number, number][]).filter(([x, z]) => clearOfAisles(x, z, 1.6))

/**
 * A drink stand (O70, Q38 settled 2026-12-05: "the stands by the garden ... should offer drinks"): on the counter two
 * juice dispensers (a steel foot, a coloured tank, a tap), stacks of cups, a card reader (cashless, nobody serves); a
 * menu panel hangs from the awning's front edge. Nothing on the counter collides (the counter does) `[proposal]`.
 */
function drinkStand(x: number, z: number): DressingBox[] {
  const top = Y1 + 1.1
  const out: DressingBox[] = []
  for (const [dx, juice] of [[-0.75, 'street.juice'], [-0.2, 'street.juiceB']] as const) {
    out.push(at(paint('street.dispenser'), x + dx, z, 0.34, 0.34, top, 0.14, false)) // foot
    out.push(at(paint(juice), x + dx, z, 0.3, 0.3, top + 0.14, 0.42, false)) // tank
    out.push(at(paint('street.dispenser'), x + dx, z, 0.32, 0.32, top + 0.56, 0.04, false)) // lid
    out.push(at(paint('street.dispenser'), x + dx, z - 0.2, 0.05, 0.08, top + 0.18, 0.05, false)) // tap
  }
  for (const [dx, dz] of [[0.3, -0.2], [0.42, -0.2], [0.36, 0.0]]) out.push(at(paint('street.cup'), x + dx, z + dz, 0.09, 0.09, top, 0.26, false)) // cups
  out.push(at(paint('street.reader'), x + 0.85, z - 0.3, 0.12, 0.16, top, 0.06, false)) // card reader (cashless)
  out.push(at(paint('street.menu'), x, z - 1.0, 1.8, 0.04, Y1 + 1.95, 0.42, false)) // menu panel under the awning
  return out
}

/**
 * The hall's green (O69, round 2: "the whole patch of the hall floor, the midsection, could be green too"): 1 m turf
 * tiles over the hall's middle, flat on the floor, never colliding, laid only where a tile keeps clear of every aisle
 * and stair approach, so the walkways stay the stone floor `[proposal]`.
 */
export const HALL_GREEN = { half: 19, tile: 1 }
function hallGreen(): DressingBox[] {
  const { half, tile } = HALL_GREEN
  const out: DressingBox[] = []
  const tiles: [number, number][] = []
  for (let x = -half + tile / 2; x < half; x += tile)
    for (let z = -half + tile / 2; z < half; z += tile) if (clearOfAisles(x, z, tile / 2)) (out.push(at(paint('street.grass'), x, z, tile, tile, Y1, 0.02, false)), tiles.push([x, z]))
  // Interior round 2: tufts of grass on the turf, not under the park's buildings or the fountain (`hallPark.ts`).
  out.push(...grassTufts(tiles, (x, z) => inParkKeepout(x, z, -1.2) || Math.hypot(x - HALL_FOUNTAIN.x, z - HALL_FOUNTAIN.z) < HALL_FOUNTAIN.r + 1.2))
  return out
}

/** Street (atrium-hall, the hall's everyday skin): the garden (green floor, trees, planters, benches, a fountain) and its drink stands. */
function street(): DressingBox[] {
  const out: DressingBox[] = [...hallGreen()]
  const stalls = HALL_STALLS
  for (const [x, z] of stalls) {
    out.push(at(paint('street.counter'), x, z, 2.4, 1.6, Y1, 1.1)) // counter
    out.push(at(paint('street.awning'), x, z, 2.8, 2.0, Y1 + 2.4, 0.15, false)) // awning
    for (const sx of [-1.15, 1.15]) out.push(at(paint('street.awningPost'), x + sx, z, 0.1, 0.1, Y1 + 1.1, 1.3, false)) // awning posts
    out.push(...drinkStand(x, z))
  }
  out.push(...fountain(HALL_FOUNTAIN.x, HALL_FOUNTAIN.z))
  // Interior round 2 (Q161): the chapel and the bandstand (`hallPark.ts`); the grid's props keep clear of them.
  out.push(...chapelBoxes(), ...bandstandBoxes())
  const trees: [number, number][] = []
  for (const [x, z] of hallGrid(6, 0.8)) {
    if (stalls.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 4)) continue
    if (Math.hypot(x - HALL_FOUNTAIN.x, z - HALL_FOUNTAIN.z) < HALL_FOUNTAIN.r + 1.2) continue
    if (inParkKeepout(x, z, 0.8)) continue
    const k = Math.abs(Math.round(x * 7 + z * 3)) % 3
    if (k === 0) out.push(at(paint('street.planter'), x, z, 1.2, 1.2, Y1, 0.8)) // planter
    else if (k === 1) out.push(at(paint('street.bench'), x, z, 2.0, 0.6, Y1, 0.45)) // bench
    else trees.push([x, z]) // O55 (2026-12-05): the 4 m lamp posts ("pylons") became the garden's trees (O25)
  }
  // Extra trees (tall in the void), where they keep clear of the aisles, the fountain, the stands and the buildings.
  for (const [x, z] of EXTRA_TREES) {
    if (!clearOfAisles(x, z, 1) || inParkKeepout(x, z, 1) || Math.hypot(x - HALL_FOUNTAIN.x, z - HALL_FOUNTAIN.z) < HALL_FOUNTAIN.r + 2) continue
    if (stalls.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 3.5) || trees.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 4)) continue
    trees.push([x, z])
  }
  for (const [x, z] of trees) out.push(...treeBoxes(treeAt(x, z))) // interior round 2: trunk, crown of clusters; tall in the void
  return out
}

/** The trees the street skin plants (x, z), for tests and the nav check. */
export function hallTrees(): ParkTreeSpot[] {
  return street().filter((b) => b.color === paint('street.trunk') && b.collide).map((b) => [b.center[0], b.center[2]] as ParkTreeSpot)
}
type ParkTreeSpot = [number, number]

/**
 * The hall garden's fountain (O56, playthrough 2026-12-05; O25 2026-12-04 "the posts there -> a garden: small fountain,
 * benches"): an octagonal stone basin with water and a two-tier column, in the clear triangle between the hall's
 * diagonal and the cross walk, `[proposal]`. Its rim collides; the water and the column top do not.
 */
export const HALL_FOUNTAIN = { x: -7, z: -1, r: 1.7 }
/** An eight-sided ring of boxes: `n` sides of a regular octagon of apothem `a`, each `t` thick, `h` tall from `y`. */
function octagon(color: number, x: number, z: number, a: number, t: number, y: number, h: number, collide: boolean): DressingBox[] {
  const side = 2 * (a + t / 2) * Math.tan(Math.PI / 8) + 0.02
  return Array.from({ length: 8 }, (_, i) => {
    const th = (i * Math.PI) / 4
    const b = at(color, x + Math.cos(th) * (a + t / 2), z + Math.sin(th) * (a + t / 2), t, side, y, h, collide)
    return { ...b, rotY: -th }
  })
}
function fountain(x: number, z: number): DressingBox[] {
  const { r } = HALL_FOUNTAIN
  return [
    ...octagon(paint('street.stone'), x, z, r - 0.3, 0.3, Y1, 0.5, true), // the basin's rim
    // The water: four squares at 22.5° steps whose union covers the basin and whose corners stay under the rim
    // (half-side h: corners h√2 ≤ the rim's outer apothem r; the union's narrowest reach h / cos 33.75° ≥ its inner one).
    ...[0, 1, 2, 3].map((i) => ({ ...at(paint('street.water'), x, z, (2 * r) / Math.SQRT2, (2 * r) / Math.SQRT2, Y1, 0.38, false), rotY: (i * Math.PI) / 8, opacity: 0.75 })),
    at(paint('street.stone'), x, z, 0.5, 0.5, Y1, 1.3, true), // column
    { ...at(paint('street.stone'), x, z, 1.1, 1.1, Y1 + 1.0, 0.12, false), rotY: Math.PI / 8 }, // lower bowl
    { ...at(paint('street.water'), x, z, 0.12, 0.12, Y1 + 1.3, 0.55, false), opacity: 0.75 }, // the jet
    { ...at(paint('street.stone'), x, z, 0.55, 0.55, Y1 + 1.55, 0.1, false), rotY: Math.PI / 8 }, // upper bowl
  ]
}

/** The dismiss-guests button at the reception (owner 2026-12-02: "a button to make the visitors leave early"), x, z `[proposal]`.
 * Scene pass S-A (2026-12-04): moved off the diagonal aisle he starts on (it stood 1.9 m from its line, where the walkers
 * pass; a visitor stood on it), 3.3 m straight ahead of his start, and it collides now. */
export const RECEPTION_BUTTON = { x: -6.4, z: 6.7 }
/**
 * Scene pass S-A (2026-12-04, `docs/research/reception-assessment-2026-12-04.md`): tall cocktail tables in a loose
 * scatter (a jittered 5.2 m lattice) instead of a grid of low cubes; guests stand round them on a ring (`tableSpots`).
 * A table keeps its ring clear of the aisles (`TABLE_CLEAR`) and of the buffet and the button `[proposal]`.
 */
export const RECEPTION_TABLE = { skirt: 0.6, top: 0.85, height: 1.04, ring: 0.8 }
/** Clearance of a table's centre from an aisle edge: its ring plus a body and a margin, m. */
const TABLE_CLEAR = RECEPTION_TABLE.ring + 0.6
const BUFFET = { x: -6, z: 18.5, w: 8, d: 1.0 }
/** A stable pseudo-random in [0, 1) per lattice cell. */
const cellRnd = (i: number, j: number, k: number) => {
  const v = Math.sin(i * 12.9898 + j * 78.233 + k * 37.719) * 43758.5453
  return v - Math.floor(v)
}
export const RECEPTION_TABLES: readonly { x: number; z: number }[] = (() => {
  const out: { x: number; z: number }[] = []
  const half = SECTOR.balconyHalf - 1.5
  const step = 5.2
  for (let i = 0; -half + 1 + i * step <= half; i++)
    for (let j = 0; -half + 1 + j * step <= half; j++) {
      const x = -half + 1 + i * step + (cellRnd(i, j, 0) - 0.5) * 2.4
      const z = -half + 1 + j * step + (cellRnd(i, j, 1) - 0.5) * 2.4
      if (Math.abs(x) > half - 0.5 || Math.abs(z) > half - 0.5 || !clearOfAisles(x, z, TABLE_CLEAR)) continue
      if (Math.abs(x - BUFFET.x) < BUFFET.w / 2 + 1.6 && z > BUFFET.z - BUFFET.d / 2 - 2.2) continue
      if (Math.hypot(x - RECEPTION_BUTTON.x, z - RECEPTION_BUTTON.z) < 3.5) continue // its ring stays out of the button's reach
      out.push({ x, z })
    }
  return out
})()
/** `n` standing spots on a table's ring, the first at `from` rad (0 = +x), x, z. */
export function tableSpots(t: { x: number; z: number }, n: number, from = 0): [number, number][] {
  return Array.from({ length: n }, (_, k) => {
    const a = from + (k * 2 * Math.PI) / n
    return [t.x + Math.cos(a) * RECEPTION_TABLE.ring, t.z + Math.sin(a) * RECEPTION_TABLE.ring] as [number, number]
  })
}
/** The diagonal aisle he starts on (the deck 1 leg through his start point), [x0, z0, x1, z1]. */
const START_AISLE = HALL_AISLES.reduce((best, s) => (segDist(-6.25, 10, s) < segDist(-6.25, 10, best) ? s : best))
/**
 * The five tables the guests with a question hold (S-A): of the tables beside his aisle (within 5 m of its edge),
 * five spread along it from his start; each asker stands on the aisle side of the ring, `spot` `[proposal]`.
 */
export const RECEPTION_ASK: readonly { table: { x: number; z: number }; spot: [number, number] }[] = (() => {
  const [x0, z0, x1, z1] = START_AISLE
  const L = Math.hypot(x1 - x0, z1 - z0)
  const ux = (x1 - x0) / L
  const uz = (z1 - z0) / L
  const along = (t: { x: number; z: number }) => (t.x - x0) * ux + (t.z - z0) * uz
  const near = RECEPTION_TABLES.filter((t) => segDist(t.x, t.z, START_AISLE) < AISLE_HALF + 5).sort((a, b) => along(a) - along(b))
  const n = Math.min(5, near.length)
  const picked = Array.from({ length: n }, (_, k) => near[Math.round((k * (near.length - 1)) / Math.max(1, n - 1))])
  return picked.map((table) => {
    // The ring point nearest the aisle's line.
    const t = Math.max(0, Math.min(L, along(table)))
    const ax = x0 + ux * t - table.x
    const az = z0 + uz * t - table.z
    return { table, spot: tableSpots(table, 1, Math.atan2(az, ax))[0] }
  })
})()
/** The buffet's front, where the light falls and the Doctor stands, x, z. */
export const RECEPTION_BUFFET_FRONT = { x: BUFFET.x, z: BUFFET.z - BUFFET.d / 2 - 1.2 }
/** Reception (atrium-hall): cocktail tables with glasses, a dressed buffet, the dismiss button. */
function reception(): DressingBox[] {
  const out: DressingBox[] = []
  const T = RECEPTION_TABLE
  RECEPTION_TABLES.forEach((t, n) => {
    // boxes[0] is a table's skirt (colliding): the start-point test plants a point inside it.
    out.push(at(paint('reception.table'), t.x, t.z, T.skirt, T.skirt, Y1, T.height)) // the covered post
    out.push(at(paint('reception.cloth'), t.x, t.z, T.top, T.top, Y1 + T.height, 0.04)) // the top
    const k = 2 + (n % 2)
    for (let g = 0; g < k; g++) {
      const a = cellRnd(n, g, 2) * 2 * Math.PI
      const gx = t.x + Math.cos(a) * 0.24
      const gz = t.z + Math.sin(a) * 0.24
      out.push(at(paint(g % 2 ? 'reception.wine' : 'reception.glass'), gx, gz, 0.07, 0.07, Y1 + T.height + 0.04, 0.16, false)) // a glass
    }
  })
  const B = BUFFET
  if (clearOfAisles(B.x, B.z, 1)) {
    out.push(at(paint('reception.buffet'), B.x, B.z, B.w, B.d, Y1, 0.95)) // buffet counter
    out.push(at(paint('reception.buffetCloth'), B.x, B.z, B.w + 0.2, B.d + 0.2, Y1 + 0.95, 0.03, false)) // its cloth
    out.push(prop(paint('reception.buffetCloth'), B.x - B.w / 2 - 0.1, B.x + B.w / 2 + 0.1, Y1 + 0.35, Y1 + 0.98, B.z - B.d / 2 - 0.12, B.z - B.d / 2 - 0.1, false)) // the drape on its front
    for (let i = 0; i < 7; i++) {
      const x = B.x - B.w / 2 + 0.6 + i * ((B.w - 1.2) / 6)
      out.push(at(paint('reception.plate'), x, B.z - 0.15, 0.32, 0.32, Y1 + 0.98, 0.025, false)) // a plate
      out.push(at(paint(i % 2 ? 'reception.wine' : 'reception.glass'), x, B.z + 0.28, 0.07, 0.07, Y1 + 0.98, 0.16, false)) // a glass
    }
  }
  // The dismiss button last (RECEPTION_BUTTON_CAP): a post with a red top beside the aisle; the post collides.
  out.push(at(paint('button.pedestal'), RECEPTION_BUTTON.x, RECEPTION_BUTTON.z, 0.2, 0.2, Y1, 1.0))
  out.push(at(paint('button.cap'), RECEPTION_BUTTON.x, RECEPTION_BUTTON.z, 0.35, 0.35, Y1 + 1.0, 0.1, false))
  return out
}
/** Index of the dismiss button's cap among the Reception dressing's boxes (the scene lights it on yes). */
export const RECEPTION_BUTTON_CAP = reception().length - 1

/**
 * The evening light (L-A): the mood rig's one spotlight hung under the deck 2 slab over the aisle by the buffet, so the
 * buffet, his start and the first asking table are the brightest floor on deck 1 `[proposal]`.
 */
export const RECEPTION_SPOT = {
  at: [-6.25, Y1 + 5.2, 12.5] as const,
  target: [-6.25, Y1, 13.5] as const,
  angle: 0.78,
  penumbra: 0.55,
}

/** Stage floor height and the plinth the cassette player stands on at the concert (EPISODES §4i). */
export const STAGE_Y = Y1 + 0.8
export const STAGE_PLINTH = { x: 2, z: 14.6, top: STAGE_Y + 0.9 }

/**
 * Concert (atrium-hall): a stage on the north half of the hall facing south, speaker stacks, and a plinth at
 * the front of the stage. The device is NOT part of the dressing: the one cassette player (owner 2026-12-02)
 * is carried from the quarters onto this plinth (`src/episodes/cassetteDevice.ts`).
 */
function concert(): DressingBox[] {
  const sy = STAGE_Y
  return [
    prop(paint('concert.stage'), -6, 10, Y1, sy, 13, 19), // stage
    prop(paint('concert.backdrop'), -6, 10, sy, sy + 4.5, 19, 19.3), // backdrop
    at(paint('concert.speaker'), -5.2, 13.8, 1.2, 1.2, sy, 2.4), // speaker stack west
    at(paint('concert.speaker'), 9.2, 13.8, 1.2, 1.2, sy, 2.4), // speaker stack east
    at(paint('concert.plinth'), STAGE_PLINTH.x, STAGE_PLINTH.z, 0.9, 0.9, sy, STAGE_PLINTH.top - sy), // device plinth (the cassette player stands here)
    ...CONCERT_BENCHES.flatMap(benchBoxes),
  ]
}

// ─── The seated house (scene pass 2026-12-03, owner pick S-A) ───────────────────

/** Bench seat height, m: a seated body's hips rest here (`NpcPawn.seated`, `CrowdView`). */
export const SEAT_H = 0.45
/** One seat's width along a bench, m. */
export const SEAT_W = 0.8
/** Where the seated face: the plinth (rows fan slightly toward the device). */
export const STAGE_FOCUS: readonly [number, number] = [STAGE_PLINTH.x, STAGE_PLINTH.z]

export interface Bench {
  x: number
  z: number
  seats: number
  /** The personnel's front row (named seats, not the public's). */
  staff?: boolean
}

/** The staff's front row: three seats centred on the plinth, the Doctor in the middle (`STAFF_SEATS`). */
const STAFF_BENCH: Bench = { x: STAGE_PLINTH.x, z: 11.4, seats: 3, staff: true }
/** Public rows behind it, front first, 1.5 m apart; benches of 4 where the aisles and stairs leave room `[proposal]`. */
const PUBLIC_ROWS = [9.6, 8.1, 6.6, 5.1, 3.6, 2.1, 0.6, -0.9]
const BENCH_XS = Array.from({ length: 10 }, (_, i) => -16.2 + i * 3.6)

/** A bench of `seats` at (x, z) keeps clear of the aisles along its whole length. */
function benchClear(x: number, z: number, seats: number): boolean {
  const half = (seats * SEAT_W) / 2
  return [-half, 0, half].every((dx) => clearOfAisles(x + dx, z, 0.45))
}

/** Public seats built: the Concert's largest house (`venues.ts` headcount 50–70) and a bench to spare `[proposal]`. */
export const HOUSE_SEATS = 72

/** Benches front row first, centre-out within a row, until the house is seated (no empty pews filling the back). */
export const CONCERT_BENCHES: readonly Bench[] = (() => {
  const all = PUBLIC_ROWS.flatMap((z) => BENCH_XS.filter((x) => benchClear(x, z, 4)).map((x): Bench => ({ x, z, seats: 4 })))
  all.sort((a, b) => b.z - a.z || Math.abs(a.x - STAGE_PLINTH.x) - Math.abs(b.x - STAGE_PLINTH.x))
  return [STAFF_BENCH, ...all.slice(0, Math.ceil(HOUSE_SEATS / 4))]
})()

/** A bench's two boxes: the seat, and the back on its south side (behind the sitter; it hides the row behind's knees). */
function benchBoxes(b: Bench): DressingBox[] {
  const w = b.seats * SEAT_W
  // Not colliding: the seated public stands its body on the seat, and the hall's aisles stay the walk (props never block them).
  return [at(paint('concert.bench'), b.x, b.z, w, 0.45, Y1, SEAT_H, false), at(paint('concert.benchBack'), b.x, b.z - 0.26, w, 0.08, Y1 + SEAT_H, 0.45, false)]
}

/** Seat points (feet on deck 1) of a bench, west to east. */
function seatsOf(b: Bench): [number, number, number][] {
  return Array.from({ length: b.seats }, (_, i) => [b.x + (i - (b.seats - 1) / 2) * SEAT_W, Y1, b.z])
}

/** The public's seats, front rows first and centre-out within a row, so a smaller house fills the front. */
export const CONCERT_SEATS: readonly [number, number, number][] = CONCERT_BENCHES.filter((b) => !b.staff)
  .flatMap(seatsOf)
  .sort((a, b) => b[2] - a[2] || Math.abs(a[0] - STAGE_PLINTH.x) - Math.abs(b[0] - STAGE_PLINTH.x))

/**
 * The light on him at the Concert (`render/episodeMood.ts`): hung over the front rows, aimed at the plinth `[proposal]`.
 * Under the deck 2 slab (deck 1 is 6 m high): no light casts shadows here, so a lamp above the slab would light the
 * balcony band through it (seen in the pane 2026-12-03 at y + 9). The cone's top edge stays below the backdrop's top.
 */
export const CONCERT_SPOT = {
  at: [STAGE_PLINTH.x, Y1 + 5, 6] as const,
  target: [STAGE_PLINTH.x, STAGE_Y + 1, STAGE_PLINTH.z + 0.4] as const,
  angle: 0.24,
  penumbra: 0.6,
}

/** The personnel's front-row seats: west, centre (the Doctor), east. */
export const STAFF_SEATS = seatsOf(STAFF_BENCH)

/**
 * Zoo (atrium-hall, owner 2026-12-02): opaque walls round the hall's central area, so he is held inside, seen from
 * the top floor, and cannot talk with the visitors who pass through deck 1 outside them. They stand on the atrium
 * footprint (|x|, |z| ≤ 12 m, the floor the top floor looks down on), not the whole hall: the stairs 1→2 rise inside
 * the hall at |x| 16–19, and walls round the hall would shut the visitors' way up. Deck height (6 m, up to the
 * deck 2 slab edge), 0.3 m thick outside the core, no door: he is placed inside when the episode starts `[proposal]`.
 */
export const ZOO_CORE = { half: SECTOR.atriumHalf, wall: 0.3, height: SECTOR.pitch }
/** The stop-arrivals button inside the walls (owner 2026-12-02): pedestal x, z `[proposal]`. */
export const ZOO_BUTTON = { x: 6, z: 6 }
/**
 * Scene pass 2026-12-04 (owner pick S-A): the glass reads as a vitrine. A dark frame on its outer face (a sill, a rail at
 * hand height, a post every ~4 m) and a floor line 1 m outside it ("stay behind the line"). None of it
 * collides (the glass does); all of it joins the dressing's solid mesh, so no draw call is added `[proposal]`.
 */
export const ZOO_FRAME = { post: 0.14, sill: 0.22, rail: 0.08, railY: 1.1, postEvery: 4.1, line: 0.12, lineGap: 1.0, glassOpacity: 0.26 }
/**
 * The exhibit light over the core (L-A): the mood rig's one spotlight, hung under the deck 2 slab over the centre and
 * opened to the glass, so the inside of the box is the brightest floor on deck 1 `[proposal]`.
 */
export const ZOO_SPOT = {
  at: [0, Y1 + SECTOR.pitch - 0.6, 0] as const,
  target: [0, Y1, 0] as const,
  angle: 1.16,
  penumbra: 0.25,
}
/** Index of the button's cap among the Zoo dressing's solid boxes (the scene lights it on yes). */
export const ZOO_BUTTON_CAP = 1
function zoo(): DressingBox[] {
  const a = ZOO_CORE.half
  const o = a + ZOO_CORE.wall
  const y1 = Y1 + ZOO_CORE.height
  const F = ZOO_FRAME
  // Glass (owner 2026-12-02: "so visitors are visible"), like the lobby's pavilion but a touch denser.
  const c = paint('zoo.glass')
  const glass = (b: DressingBox): DressingBox => ({ ...b, opacity: F.glassOpacity })
  const fc = paint('zoo.frame')
  const lc = paint('zoo.line')
  // One side's frame, along x (z = ±side) or along z (x = ±side), on the glass's outer face.
  const side = (alongX: boolean, sgn: number): DressingBox[] => {
    const out: DressingBox[] = []
    const band = (y0: number, h: number, t: number) =>
      alongX ? prop(fc, -o, o, y0, y0 + h, sgn > 0 ? o - t : -o, sgn > 0 ? o : -o + t, false) : prop(fc, sgn > 0 ? o - t : -o, sgn > 0 ? o : -o + t, y0, y0 + h, -a, a, false)
    out.push(band(Y1, F.sill, ZOO_CORE.wall + 0.04), band(Y1 + F.railY, F.rail, ZOO_CORE.wall + 0.06))
    const n = Math.ceil((2 * o) / F.postEvery)
    for (let i = 0; i <= n; i++) {
      const u = -o + (2 * o * i) / n
      const w = F.post / 2
      out.push(alongX ? prop(fc, u - w, u + w, Y1, y1, sgn > 0 ? o - ZOO_CORE.wall - 0.04 : -o - 0.02, sgn > 0 ? o + 0.02 : -o + ZOO_CORE.wall + 0.04, false) : prop(fc, sgn > 0 ? o - ZOO_CORE.wall - 0.04 : -o - 0.02, sgn > 0 ? o + 0.02 : -o + ZOO_CORE.wall + 0.04, Y1, y1, u - w, u + w, false))
    }
    // The floor line outside the glass: a thin strip, just over the floor.
    const l0 = o + F.lineGap
    const l1 = l0 + F.line
    const L = l1
    out.push(alongX ? prop(lc, -L, L, Y1, Y1 + 0.012, sgn > 0 ? l0 : -l1, sgn > 0 ? l1 : -l0, false) : prop(lc, sgn > 0 ? l0 : -l1, sgn > 0 ? l1 : -l0, Y1, Y1 + 0.012, -l0, l0, false))
    return out
  }
  return [
    at(paint('button.pedestal'), ZOO_BUTTON.x, ZOO_BUTTON.z, 0.6, 0.6, Y1, 1.0), // button pedestal
    at(paint('button.cap'), ZOO_BUTTON.x, ZOO_BUTTON.z, 0.4, 0.4, Y1 + 1.0, 0.12, false), // the button (ZOO_BUTTON_CAP)
    ...side(true, 1),
    ...side(true, -1),
    ...side(false, 1),
    ...side(false, -1),
    glass(prop(c, -o, o, Y1, y1, a, o)), // north
    glass(prop(c, -o, o, Y1, y1, -o, -a)), // south
    glass(prop(c, a, o, Y1, y1, -a, a)), // east
    glass(prop(c, -o, -a, Y1, y1, -a, a)), // west
  ]
}

export const DRESSINGS: Readonly<Record<string, Dressing>> = Object.fromEntries(
  [
    { id: 'lab', volume: 'room-ne-a', boxes: lab(), note: 'bed bay + medical props [proposal]' },
    { id: 'street', volume: 'atrium-hall', boxes: street(), note: 'the hall’s everyday skin [proposal]' },
    { id: 'reception', volume: 'atrium-hall', boxes: reception(), note: 'cocktail tables + buffet + dismiss button [proposal]' },
    { id: 'concert', volume: 'atrium-hall', boxes: concert(), note: 'stage + plinth for the cassette player [proposal]' },
    { id: 'zoo', volume: 'atrium-hall', boxes: zoo(), note: 'walls round the atrium core; he is inside, the public watches from the top floor (owner 2026-12-02)' },
  ].map((d) => [d.id, d]),
)

/** What each slot wears when no episode asks for anything else `[proposal]`: the lab stays furnished, the hall is a street. */
export const DRESSING_DEFAULTS: Readonly<Record<string, string | null>> = {
  'room-ne-a': 'lab',
  'atrium-hall': 'street',
}
