/**
 * Station-a, sector 1: one city block of station volumes, as plain data in STATION-LOCAL metres
 * (origin = deck 0 floor at the sector centre, +Y = up under artificial gravity).
 *
 * Layout v3.2 (owner 2026-12-03: "3.2 is working base"; plan `docs/plans/layout-v3.py` + `.svg`, build brief
 * `docs/plans/layout-v3-build-brief.md`). The core of v2 stays: 4 levels at a 6 m pitch (floor tops y = 0, 6,
 * 12, 18; roof slab at 24), the 24 × 24 m atrium through decks 2–3, the hall under it, the balcony band, the four
 * flights of stairs, the lift and the spawn room. What changed: every room is a free-standing glass PAVILION
 * (`pavilions.ts`, ported from the generator: upright ellipses, long axis round the core, twisted ±14° floor to
 * roof), placed by the map with a 4 m window corridor all round each deck and the map's lanes kept clear.
 *  - deck 0  the SPAWN ROOM under the reception (20 × 18 m); the lift takes visitors up (`Lift.ts`); west of it, through
 *            a technical door, the UNDERDECK WORKSHOP (O98: the mechanic and the machines).
 *  - deck 1  the base floor, 100 × 100 m (Q126 shrink; 150 × 150 m before): the HOTEL RECEPTION round the lift top (it replaces the v2 lobby in
 *            place; its north door is the main gate), amenities (seating, guard lockers, gift shop, the minibar
 *            beside it, the cinema in the south-east corner, bar, café, observation lounge, quiet room) and the
 *            workshop + life support (owner orders O61, O64, O65, 2026-12-05: the arcade is gone).
 *  - deck 2  his quarters + shower, 7 lodgings, the lab + apparatus + infirmary, the library, the archive
 *            (still `room-se-a`) + offices, the server room and the locked office 3, on an open deck.
 *  - deck 3  the terrace round the atrium (the Zoo audience, a 2.4 m glass screen at the void; its ceiling
 *            turns transparent by a switch, `kind: 'roof'`), the terrace bar, his observation room, the roof garden.
 * Two washroom risers stand at the same (x, z) on every deck: (40, 14) and (−26, −24).
 * Decks 1–3 have a window strip (0.8–4.9 m, framed screens since Q140) on every facet of their round hull (`roundHull.ts`: a 16-sided prism, apothem
 * 72 m on decks 1–3 since the Q126 shrink (deck 1 was 108 m), the station shape's; owner 2026-12-05). The square slabs keep their rooms; a skirt
 * per facet rounds each out to its hull.
 *
 * One list of boxes feeds the Rapier colliders (`collide`), the instanced visuals (by `kind`; pavilion walls are
 * drawn twisted by `pavilionMesh.ts` instead) and the fall-through detector (`walkable`). `SECTOR_ROUTE` is a
 * tour over every walkable deck and every connection, used by the exit test and by the scene's scripted tour.
 */

import { hullApothem } from '@/universe/stationShape'
import { roundHullWalls, roundSkirts } from './roundHull'
import { ELEVATOR_HOLE, elevatorBoxes } from './elevatorShaft'
import { DOOR_W, LANES, N, PAVILION_HEIGHT, doorOf, innerDoor, innerDoorOf, insidePavilion, overlapping, ownsShared, pavilionsFrom, toWorld, wallTangentAt, type GlassClass, type Pavilion, type PavilionRow } from './pavilions'

/** `frost`: frosted glass walls (the lab block, owner 2026-12-02): solid to bodies, sight and the camera, drawn translucent blue-green. */
/** `xray`: the passages' see-through walls and ceilings (`passages.ts` `SKIN`, owner 2026-12-07). */
export type BoxKind = 'floor' | 'roof' | 'hull' | 'wall' | 'rail' | 'step' | 'ramp' | 'glass' | 'frost' | 'frame' | 'light' | 'prop' | 'gate' | 'xray'

export interface SectorBox {
  kind: BoxKind
  center: [number, number, number]
  half: [number, number, number]
  /** Rotation about the box's X axis, radians (ramps). */
  rotX?: number
  collide: boolean
  /** A surface the body stands on (fall-through detector). */
  walkable: boolean
  /** Gate id (venue layer): drawn here, collides only while the director keeps it closed (`venueGates`). */
  gate?: string
  /** Rotation about the box's Y axis, radians (pavilion walls; never together with `rotX`). */
  rotY?: number
  /** A full rotation (x, y, z, w), for boxes off the station's axes (the heeled Tern's walk colliders); wins over rotX/rotY. */
  quat?: [number, number, number, number]
  /** Collides, never drawn: something else draws what stands there (the collar hatches' threshold, `collarHatch.ts`). */
  hidden?: boolean
  /** The pavilion whose wall this is (drawn by `pavilionMesh.ts`, not instanced). */
  pavilion?: string
  /** A locked door's fixed leaf (office 3): solid and on the nav grid; drawn by the sliding doors (`DoorView`), not instanced. */
  doorLeaf?: string
}

/** The box's rotation as a quaternion (x, y, z, w): about X (`rotX`, ramps) or about Y (`rotY`, pavilion walls). */
export function boxQuat(b: SectorBox): { x: number; y: number; z: number; w: number } {
  if (b.quat) return { x: b.quat[0], y: b.quat[1], z: b.quat[2], w: b.quat[3] }
  if (b.rotX) return { x: Math.sin(b.rotX / 2), y: 0, z: 0, w: Math.cos(b.rotX / 2) }
  if (b.rotY) return { x: 0, y: Math.sin(b.rotY / 2), z: 0, w: Math.cos(b.rotY / 2) }
  return { x: 0, y: 0, z: 0, w: 1 }
}

/** Axis-aligned footprint of the box (a `rotY` box's bounding rectangle). */
export function boxFootprint(b: SectorBox): Rect {
  const [cx, , cz] = b.center
  const [hx, , hz] = b.half
  const r = b.rotY ?? 0
  const ex = Math.abs(Math.cos(r)) * hx + Math.abs(Math.sin(r)) * hz
  const ez = Math.abs(Math.sin(r)) * hx + Math.abs(Math.cos(r)) * hz
  return { x0: cx - ex, x1: cx + ex, z0: cz - ez, z1: cz + ez }
}

/** Distance in plan from (x, z) to the box's footprint (0 inside), honouring `rotY`. */
export function boxPlanDistance(b: SectorBox, x: number, z: number): number {
  const r = b.rotY ?? 0
  const dx = x - b.center[0]
  const dz = z - b.center[2]
  // Local frame: three's Y rotation by r maps local x to (cos r, −sin r) in (x, z).
  const lx = dx * Math.cos(r) - dz * Math.sin(r)
  const lz = dx * Math.sin(r) + dz * Math.cos(r)
  const ox = Math.max(0, Math.abs(lx) - b.half[0])
  const oz = Math.max(0, Math.abs(lz) - b.half[2])
  return Math.hypot(ox, oz)
}

export interface Rect {
  x0: number
  x1: number
  z0: number
  z1: number
}


function receptionBounds(): Rect {
  const r = pavilionsFrom().find((p) => p.id === 'rec')!
  return { x0: r.x - r.rx, x1: r.x + r.rx, z0: r.z - r.rz, z1: r.z + r.rz }
}

export const SECTOR = {
  /** Half-size of decks 2–3 (100 × 100 m). */
  half: 50,
  /**
   * Half-size of the base floor, deck 1: 100 × 100 m like decks 2–3 since Q126 (owner 2026-12-05: "B one drum 72 m";
   * it was 150 × 150 m in the 108 m wide drum). Code reads it through `squareHalfAt`, so a wider base floor still builds.
   */
  baseHalf: 50,
  decks: 4,
  pitch: 6,
  slab: 0.4,
  /** Atrium half-size (24 × 24 m void through decks 2 and 3). */
  atriumHalf: 12,
  /** Deck 2: the balcony band round the atrium out to here, |x| or |z| (open: no ring wall). */
  balconyHalf: 20,
  wall: 0.3,
  rail: { height: 1.1, thick: 0.1 },
  /** The window screens (Q140): mirrors `WINDOW` in `universe/stationShape.ts` and the frame in `roundHull.ts`. */
  window: { sill: 0.8, head: 4.9, mullionEvery: 14 },
  step: { rise: 0.25, run: 0.35, count: 24 },
  rampDeg: 15,
  /** Deck 0 spawn room (under the reception). */
  spawnRoom: { x0: -10, x1: 10, z0: -68, z1: -50 } as Rect,
  /**
   * Deck 0 underdeck workshop (owner order O98, 2026-12-05: "the mechanic and the machines move to the underdeck … a
   * technical door at the bottom of the lift"): west of the spawn room, sharing its west wall `[proposal]`.
   */
  underdeck: { x0: -24, x1: -10, z0: -66, z1: -52 } as Rect,
  /**
   * Deck 1 hotel reception round the lift top (v3.2; it replaces the v2 lobby in place and keeps its volume id
   * `lobby`): the bounding rectangle of its ellipse. `z1` is its north tip, where the main door (the main gate) is.
   */
  lobby: receptionBounds(),
  /** Lift shaft (decks 0–1; the ride is `Lift.ts`). */
  lift: { x0: -2, x1: 2, z0: -64, z1: -60 } as Rect,
  /** Glass screen at the deck 3 atrium edge, m (above the 1.23 m jump; transparent to sight). */
  screenHeight: 2.4,
} as const

/** The underdeck's technical door (O98): a 2.5 m gap in the spawn room's west wall, beside the lift `[proposal]`. */
export const UNDERDECK_DOOR = { x: -10, z: -61, width: 2.5 } as const

/**
 * The dock door's opening in the spawn room's south wall (O59; opened 2026-12-07, owner: "The tunnels, passages through
 * deck to a docking station … needs to be navigable"): centre x and clear width, the sliding door `dock` in it
 * (`doors.ts`), the vestibule and the −z spoke beyond (`passages.ts`). The prop's frame (`stationProps.ts`) dresses it.
 */
export const DOCK_DOOR_GAP = { x: 6.5, width: 3.2 } as const

/**
 * The spawn room's north door onto the underdeck cross (owner 2026-12-07: "Underdeck should be aligned with the 4
 * corridors from docks … we can enter either of 4 passages"): on the room's axis, the sliding door `cross`
 * (`doors.ts`), 8 steps up beyond it to the cross's floor (`passages.ts`).
 */
export const CROSS_DOOR_GAP = { x: 0, width: 3.2 } as const

/** Lift door width on the shaft's north face, m (both decks). */
export const LIFT_DOOR = 3.2
/**
 * Decks where the shaft also opens south, the same width (owner 2026-12-08: "make elevator both sides doors on
 * underdock floor"): on deck 0 the south door faces the spawn room's south strip and the dock door in its wall.
 */
export const LIFT_REAR_DECKS: readonly number[] = [0]

/**
 * The apothem of deck `d`'s round hull, m (`universe/stationShape.ts`; −1 on deck 0, which has no hull: the spawn room is
 * inside the structure). The square slabs (±`baseHalf`, ±`half`) stay; skirts round them out to it.
 */
export const hullApothemAt = (d: number) => hullApothem(d)

/**
 * Half-width of deck `d`'s square slab, m (−1 on deck 0). Past it there is only the window ring (the skirts' open floor
 * out to the round hull), so a room at this edge faces the window strip across it, as it faced the square hull before.
 */
export const squareHalfAt = (d: number) => (d <= 0 ? -1 : d === 1 ? SECTOR.baseHalf : SECTOR.half)

export const deckFloorY = (d: number) => d * SECTOR.pitch
/** Clear height under the next slab. */
const deckClear = SECTOR.pitch - SECTOR.slab

/** `outer` minus `holes`, as a list of axis-aligned rectangles (strip decomposition, merged). */
export function rectMinus(outer: Rect, holes: Rect[]): Rect[] {
  const hs = holes
    .map((h) => ({ x0: Math.max(h.x0, outer.x0), x1: Math.min(h.x1, outer.x1), z0: Math.max(h.z0, outer.z0), z1: Math.min(h.z1, outer.z1) }))
    .filter((h) => h.x1 > h.x0 && h.z1 > h.z0)
  const xs = [...new Set([outer.x0, outer.x1, ...hs.flatMap((h) => [h.x0, h.x1])])].sort((a, b) => a - b)
  const out: Rect[] = []
  let prev: { x0: number; x1: number; spans: [number, number][] } | null = null
  const flush = () => {
    if (prev) for (const [z0, z1] of prev.spans) out.push({ x0: prev.x0, x1: prev.x1, z0, z1 })
  }
  for (let i = 0; i < xs.length - 1; i++) {
    const xa = xs[i]
    const xb = xs[i + 1]
    const cut = hs.filter((h) => h.x0 < xb && h.x1 > xa).map((h) => [h.z0, h.z1] as [number, number]).sort((a, b) => a[0] - b[0])
    const spans: [number, number][] = []
    let z = outer.z0
    for (const [c0, c1] of cut) {
      if (c0 > z) spans.push([z, c0])
      z = Math.max(z, c1)
    }
    if (z < outer.z1) spans.push([z, outer.z1])
    if (prev && JSON.stringify(prev.spans) === JSON.stringify(spans)) prev.x1 = xb
    else {
      flush()
      prev = { x0: xa, x1: xb, spans }
    }
  }
  flush()
  return out
}

const box = (kind: BoxKind, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, collide: boolean, walkable = false): SectorBox => ({
  kind,
  center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
  half: [Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2],
  collide,
  walkable,
})

/**
 * The ceiling switch's stand (Q141, owner 2026-12-05: "the button to switch the scene off … on the stand here, like we
 * have in Zoo … that will control the ceiling only"; "Deck 3 terrace (Recommended)"): on the deck 3 terrace, 3 m south
 * of the atrium screen, a 0.6 m pedestal 1.0 m high with a lit cap. The interact key there flips the top floor's
 * ceiling, the same state as the C key (`game/ceilingStand.ts`).
 */
export const CEILING_STAND = { x: 0, z: -15, half: 0.3, height: 1.0, cap: 0.2 } as const

/** A connection between decks: a flight of stairs rising toward +Z from `z0` on deck `deck`. */
export interface Connection {
  id: string
  kind: 'stairs' | 'ramp'
  deck: number
  x0: number
  x1: number
  z0: number
  /** z where it meets the upper deck. */
  z1: number
  /**
   * A public flight's flare (interior round 2, owner 2026-12-05: stairs that "spill around a little"): the lowest steps
   * widen by up to this much on each side, m. Absent: a plain flight.
   */
  flare?: number
}

const stairLen = SECTOR.step.count * SECTOR.step.run // 8.4 m

/**
 * Straight from the hall floor onto the balcony band, and from the balcony to the top floor. The public flights 1→2 are
 * grand stairs since interior round 2 (Q162): 4.2 m wide (x 15.4–19.6, was 16–19, same centre line), their lowest steps
 * flaring out by `PUBLIC_FLARE` a side (8.6 m at the foot). Not wider at the top: at 5 m the deck 2 opening's railing
 * closed the balcony cells beside it (the Zoo historian's spot at x 14 and the visitors' balcony ring, measured). The
 * edges stay off the half metre: a slab seam on a nav-cell centre (x.5) opens on neither side (`navGrid` floors).
 */
export const PUBLIC_FLARE = 2.2
/** How many of a public flight's lowest steps flare (the widening eases out quadratically over them). */
export const FLARE_STEPS = 7
/** Above this step top a public flight's step is a tread only (open below), m over its lower deck. */
export const OPEN_UNDER = 2.25
/** Tread thickness of an open step, m. */
const TREAD = 0.3
export const CONNECTIONS: readonly Connection[] = [
  { id: 'stairs 1→2 east', kind: 'stairs', deck: 1, x0: 15.4, x1: 19.6, z0: -6, z1: -6 + stairLen, flare: PUBLIC_FLARE },
  { id: 'stairs 1→2 west', kind: 'stairs', deck: 1, x0: -19.6, x1: -15.4, z0: -6, z1: -6 + stairLen, flare: PUBLIC_FLARE },
  { id: 'stairs 2→3 east', kind: 'stairs', deck: 2, x0: 16, x1: 19, z0: 8, z1: 8 + stairLen },
  { id: 'stairs 2→3 west', kind: 'stairs', deck: 2, x0: -19, x1: -16, z0: 8, z1: 8 + stairLen },
]

/** Holes cut in the slab whose top is deck `d`'s floor. */
export function slabHoles(d: number): Rect[] {
  const holes: Rect[] = []
  const a = SECTOR.atriumHalf
  if (d === 2 || d === 3) holes.push({ x0: -a, x1: a, z0: -a, z1: a })
  for (const c of CONNECTIONS) if (c.deck + 1 === d) holes.push({ x0: c.x0, x1: c.x1, z0: c.z0 - 0.5, z1: c.z1 })
  if (d === 1) holes.push(SECTOR.lift) // the lift car rides through the base floor (slice 2, `Lift.ts`)
  if (d === 2 || d === 3) holes.push(ELEVATOR_HOLE) // the public elevator's car rides through decks 2 and 3 (Q160)
  return holes
}

function railAround(h: Rect, y: number, openZ1: boolean, out: SectorBox[]): void {
  const { height: rh, thick: t } = SECTOR.rail
  out.push(box('rail', h.x0 - t, h.x0, y, y + rh, h.z0 - t, h.z1, true))
  out.push(box('rail', h.x1, h.x1 + t, y, y + rh, h.z0 - t, h.z1, true))
  out.push(box('rail', h.x0 - t, h.x1 + t, y, y + rh, h.z0 - t, h.z0, true))
  if (!openZ1) out.push(box('rail', h.x0 - t, h.x1 + t, y, y + rh, h.z1, h.z1 + t, true))
}

/** A partition along X at `z` (or along Z at `x`) with door gaps [centre, width]; doors get a lintel at 3 m. */
function partition(axis: 'x' | 'z', at: number, from: number, to: number, d: number, doors: [number, number][], out: SectorBox[], kind: BoxKind = 'wall', height: number = deckClear): void {
  const y0 = deckFloorY(d)
  const t = SECTOR.wall / 2
  const cuts = doors.map(([c, w]) => [c - w / 2, c + w / 2]).sort((p, q) => p[0] - q[0])
  let s = from
  const seg = (a: number, b: number, ya: number, yb: number) => {
    if (b - a < 1e-6) return
    out.push(axis === 'x' ? box(kind, a, b, ya, yb, at - t, at + t, true) : box(kind, at - t, at + t, ya, yb, a, b, true))
  }
  for (const [c0, c1] of cuts) {
    seg(s, c0, y0, y0 + height)
    seg(c0, c1, y0 + 3, y0 + height) // lintel
    s = c1
  }
  seg(s, to, y0, y0 + height)
}


/** Deck `d`'s hull: the station's round hull (`roundHull.ts`, owner 2026-12-05), its window strip on every facet. */
function hullWalls(d: number, out: SectorBox[]): void {
  roundHullWalls(d, deckClear, out)
}

/** Walls round `r` on deck `d` with door gaps per side ([centre, width] along that side). */
function room(r: Rect, d: number, doors: { n?: [number, number][]; s?: [number, number][]; e?: [number, number][]; w?: [number, number][] }, out: SectorBox[], kind: BoxKind = 'wall'): void {
  const t = SECTOR.wall / 2
  partition('x', r.z1, r.x0 - t, r.x1 + t, d, doors.n ?? [], out, kind)
  partition('x', r.z0, r.x0 - t, r.x1 + t, d, doors.s ?? [], out, kind)
  partition('z', r.x1, r.z0, r.z1, d, doors.e ?? [], out, kind)
  partition('z', r.x0, r.z0, r.z1, d, doors.w ?? [], out, kind)
}

/**
 * The lift shaft (decks 0–1): walls with a door gap on the north face (`LIFT_DOOR`), and on the south face too on
 * `LIFT_REAR_DECKS` (deck 0, owner 2026-12-08); the car, its
 * doors and the ride are `Lift.ts` (slice 2, 2026-12-02), drawn by the crowd view. The red placeholder panel that
 * stood in front of the door before the lift had doors is gone (playtest 2026-12-04 C7).
 */
function liftShaft(d: number, out: SectorBox[]): void {
  const l = SECTOR.lift
  room(l, d, { n: [[0, LIFT_DOOR]], ...(LIFT_REAR_DECKS.includes(d) ? { s: [[0, LIFT_DOOR]] as [number, number][] } : {}) }, out)
}

/** How each glass class collides and reads to sight: see-through glass, frosted glass, or opaque. */
const PAVILION_KIND: Readonly<Record<GlassClass, BoxKind>> = { clear: 'glass', light: 'glass', green: 'glass', frost: 'frost', dense: 'wall', tech: 'wall', wash: 'wall' }

/** One wall panel of a pavilion, for the twisted visual (`pavilionMesh.ts`). */
export interface PavilionWall {
  pavilion: string
  cls: GlassClass
  deck: number
  a: [number, number]
  b: [number, number]
  y0: number
  h: number
  /** Turn at the roof, radians, about the pavilion's centre. */
  twist: number
  cx: number
  cz: number
}

/**
 * A pavilion's wall: its ellipse cut into ~1 m panels (colliding boxes turned about Y). Panels inside a
 * neighbour's ellipse are dropped unless this pavilion owns the shared wall (`ownsShared`); the street door and
 * any inner door leave a gap `[proposal]`. The footprint is the floor ellipse: the twist is the visual's.
 */
function pavilionWalls(p: Pavilion, all: readonly Pavilion[], out: SectorBox[], walls: PavilionWall[]): void {
  const y0 = deckFloorY(p.deck)
  const h = p.cls === 'wash' ? deckClear : PAVILION_HEIGHT
  const per = Math.PI * (3 * (p.rx + p.rz) - Math.sqrt((3 * p.rx + p.rz) * (p.rx + 3 * p.rz)))
  const n = Math.max(24, Math.ceil(per / 1.0))
  const others = overlapping(p, all)
  // Door cuts: a centre on the ellipse, the wall's direction there, and the half-width. A panel is clipped where it
  // runs within the half-width of the centre (measured along that direction, within 1.5 m of the wall line).
  const cuts: { c: [number, number]; t: [number, number]; half: number; within?: Pavilion }[] = []
  const door = doorOf(p)
  if (door) {
    const [ux, uz] = toWorld(p, 1, p.rz)
    cuts.push({ c: [door.x, door.z], t: [ux - door.x, uz - door.z], half: door.width / 2 })
  }
  for (const q of others) {
    if (!ownsShared(p, q) || !innerDoor(p.id, q.id)) continue
    const d = innerDoorOf(p, q)
    cuts.push({ c: [d.x, d.z], t: wallTangentAt(p, d.x, d.z), half: DOOR_W / 2, within: q })
  }
  const t = 0.2
  const emit = (a: [number, number], b: [number, number]) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (len < 0.05) return
    const mx = (a[0] + b[0]) / 2
    const mz = (a[1] + b[1]) / 2
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0])
    out.push({ kind: PAVILION_KIND[p.cls], center: [mx, y0 + h / 2, mz], half: [len / 2 + 0.04, h / 2, t / 2], rotY: -ang, collide: true, walkable: false, pavilion: p.id })
    walls.push({ pavilion: p.id, cls: p.cls, deck: p.deck, a, b, y0, h, twist: p.twist, cx: p.x, cz: p.z })
  }
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * 2 * Math.PI
    const t1 = ((i + 1) / n) * 2 * Math.PI
    const a = toWorld(p, p.rx * Math.cos(t0), p.rz * Math.sin(t0))
    const b = toWorld(p, p.rx * Math.cos(t1), p.rz * Math.sin(t1))
    const mx = (a[0] + b[0]) / 2
    const mz = (a[1] + b[1]) / 2
    if (others.some((q) => insidePavilion(q, mx, mz) && !ownsShared(p, q))) continue
    // Keep the parts of a→b outside every cut (s = signed distance along the cut's direction is linear in the param).
    let keep: [number, number][] = [[0, 1]]
    for (const k of cuts) {
      if (Math.hypot(mx - k.c[0], mz - k.c[1]) > k.half + 1.5 || (k.within && !insidePavilion(k.within, mx, mz))) continue
      const sa = (a[0] - k.c[0]) * k.t[0] + (a[1] - k.c[1]) * k.t[1]
      const sb = (b[0] - k.c[0]) * k.t[0] + (b[1] - k.c[1]) * k.t[1]
      const at = (sv: number) => (sv - sa) / (sb - sa || 1e-9)
      const lo = Math.min(at(-k.half), at(k.half))
      const hi = Math.max(at(-k.half), at(k.half))
      keep = keep.flatMap(([u0, u1]) => {
        const parts: [number, number][] = []
        if (u0 < Math.min(u1, lo)) parts.push([u0, Math.min(u1, lo)])
        if (Math.max(u0, hi) < u1) parts.push([Math.max(u0, hi), u1])
        return parts
      })
    }
    for (const [u0, u1] of keep) emit([a[0] + (b[0] - a[0]) * u0, a[1] + (b[1] - a[1]) * u0], [a[0] + (b[0] - a[0]) * u1, a[1] + (b[1] - a[1]) * u1])
  }
}

/** A v2 prop kept only where it is clear of every pavilion (grown 1 m) and every lane of its deck. */
function clearOfPavilions(all: readonly Pavilion[], deck: number, x: number, z: number, r: number): boolean {
  if (all.some((p) => p.deck === deck && insidePavilion(p, x, z, r + 1))) return false
  return !LANES.some(([d, x0, x1, z0, z1]) => d === deck && x + r > x0 && x - r < x1 && z + r > z0 && z - r < z1)
}

/** Gate box on a pavilion's street door, just outside the wall, turned with the pavilion. */
function doorGate(p: Pavilion, id: string, w: number, h: number): SectorBox {
  if (!doorOf(p)) throw new Error(`gate ${id}: pavilion ${p.id} has no street door`)
  const [x, z] = toWorld(p, 0, p.rz + 0.35)
  const y = deckFloorY(p.deck)
  return { kind: 'gate', center: [x, y + h / 2, z], half: [w / 2, h / 2, 0.2], rotY: -p.rot, collide: false, walkable: false, gate: id }
}

/**
 * The sector's boxes for a pavilion list (`rows`: the generator's `N`; tests pass planted variants: a pavilion
 * moved, a riser shifted, a door taken out). `walls` collects the pavilion panels for the twisted visual.
 */
export function buildSectorBoxes(rows: readonly PavilionRow[] = N, opts: { noDoor?: readonly string[]; walls?: PavilionWall[] } = {}): SectorBox[] {
  const all = pavilionsFrom(rows).map((p) => (opts.noDoor?.includes(p.id) ? { ...p, role: { ...p.role, door: 'none' as const } } : p))
  const walls = opts.walls ?? []
  const out: SectorBox[] = []
  const H = SECTOR.half
  const B = SECTOR.baseHalf
  const S = SECTOR.slab
  const a = SECTOR.atriumHalf
  const sp = SECTOR.spawnRoom
  const lb = SECTOR.lobby

  // Slabs. Deck 0: the spawn room's floor only. Decks 1–3: 100 × 100 m (Q126; deck 1 was 150 × 150 m).
  // The base floor's margin (outside ±50) is roofed at deck 2 level; the roof over deck 3 is `roof`.
  for (const r of rectMinus(sp, slabHoles(0))) out.push(box('floor', r.x0, r.x1, -S, 0, r.z0, r.z1, true, true))
  const ud = SECTOR.underdeck
  out.push(box('floor', ud.x0, ud.x1, -S, 0, ud.z0, ud.z1, true, true))
  for (const r of rectMinus({ x0: -B, x1: B, z0: -B, z1: B }, slabHoles(1))) out.push(box('floor', r.x0, r.x1, 6 - S, 6, r.z0, r.z1, true, true))
  for (const d of [2, 3]) {
    const y = deckFloorY(d)
    for (const r of rectMinus({ x0: -H, x1: H, z0: -H, z1: H }, slabHoles(d))) out.push(box('floor', r.x0, r.x1, y - S, y, r.z0, r.z1, true, true))
  }
  if (B > H) for (const r of rectMinus({ x0: -B, x1: B, z0: -B, z1: B }, [{ x0: -H, x1: H, z0: -H, z1: H }])) out.push(box('floor', r.x0, r.x1, 12 - S, 12, r.z0, r.z1, true, false))
  out.push(box('roof', -H, H, 24 - S, 24, -H, H, true))
  // The round decks (owner 2026-12-05): each square slab gains a skirt per facet out to its round hull. Deck 1's
  // margin roof (at deck 2's level) rounds out to deck 1's hull; deck 2's floor rounds out under its own.
  roundSkirts(hullApothem(1), B, 6, S, 'floor', true, out, slabHoles(1))
  for (const d of [2, 3]) roundSkirts(hullApothem(d), H, deckFloorY(d), S, 'floor', true, out, slabHoles(d))
  if (hullApothem(1) > hullApothem(2)) roundSkirts(hullApothem(1), B, 12, S, 'floor', false, out) // a wider deck 1's margin roof (none since Q126)
  roundSkirts(hullApothem(3), H, 24, S, 'roof', false, out)

  // Ceiling light strips (they light the deck below the slab).
  for (const y of [12, 18, 24]) {
    for (const z of [-36, -18, 18, 36]) out.push(box('light', -40, -16, y - S - 0.05, y - S, z - 0.4, z + 0.4, false))
    for (const z of [-36, -18, 18, 36]) out.push(box('light', 16, 40, y - S - 0.05, y - S, z - 0.4, z + 0.4, false))
  }
  for (const z of [-62, 62]) out.push(box('light', -60, 60, 12 - S - 0.05, 12 - S, z - 0.4, z + 0.4, false))
  for (const x of [-62, 62]) out.push(box('light', x - 0.4, x + 0.4, 12 - S - 0.05, 12 - S, -55, 55, false))
  out.push(box('light', -6, 6, 6 - S - 0.05, 6 - S, -56.4, -55.6, false)) // spawn room
  out.push(box('light', ud.x0 + 3, ud.x1 - 3, 6 - S - 0.05, 6 - S, -59.4, -58.6, false)) // underdeck workshop
  for (const d of [1, 2, 3]) hullWalls(d, out)

  // Deck 0: the spawn room (no hull: inside the structure under the base floor) and the lift.
  // O98: the spawn room's west wall carries the technical door into the underdeck workshop, which has walls of its own
  // on its other three sides (the shared wall is the spawn room's).
  room(sp, 0, { w: [[UNDERDECK_DOOR.z, UNDERDECK_DOOR.width]], s: [[DOCK_DOOR_GAP.x, DOCK_DOOR_GAP.width]], n: [[CROSS_DOOR_GAP.x, CROSS_DOOR_GAP.width]] }, out)
  {
    const t = SECTOR.wall / 2
    partition('x', ud.z1, ud.x0 - t, ud.x1 - t, 0, [], out)
    partition('x', ud.z0, ud.x0 - t, ud.x1 - t, 0, [], out)
    partition('z', ud.x0, ud.z0, ud.z1, 0, [], out)
  }
  liftShaft(0, out)
  for (const [x, z] of [[-6, -54], [6, -54]]) out.push(box('prop', x - 1.5, x + 1.5, 0, 0.5, z - 1, z + 1, true)) // benches

  // Deck 1: the hotel reception round the lift top (v3.2: a clear-glass pavilion in place of the v2 lobby; the
  // hall stays open to the eye and the main gate is seen through it). Its north door (the main gate) is 4 m, the
  // only opening onto the floor; the seating opens only into it (the minibar left it, O61).
  liftShaft(1, out)
  // (the v2 portal, two stone pillars and a lintel round the main gate, went with Q130: the gate is a slab door in the glass)
  out.push(box('prop', 3, 6, 6, 7.1, -63, -61.5, true)) // reception desk, beside the lift
  // Hall kiosks (v2), kept where they clear the pavilions and the lanes.
  for (const [x, z] of [[25, 25], [-25, -25], [0, -35], [-20, 38]]) if (clearOfPavilions(all, 1, x, z, 1.5)) out.push(box('prop', x - 1.5, x + 1.5, 6, 8.2, z - 1, z + 1, true))

  // Gates (venue layer): drawn here with their ids, `collide: false`; `venueGates` adds a collider per
  // gate while the episode director keeps it closed.
  out.push({ ...box('gate', -2, 2, 6, 9, lb.z1 + 0.2, lb.z1 + 0.6, false), gate: 'main-gate' }) // the reception's main door
  for (const [x, id] of [[17.5, 'obs-gate-east'], [-17.5, 'obs-gate-west']] as const) out.push({ ...box('gate', x - 1.5, x + 1.5, 18, 21, 16.6, 17.0, false), gate: id })

  // Deck 2: the atrium railing.
  railAround({ x0: -a, x1: a, z0: -a, z1: a }, deckFloorY(2), false, out)
  // The public elevator's glass shaft, decks 1–3 (interior round 2, Q160; the ride is `publicElevator.ts`).
  out.push(...elevatorBoxes(SECTOR.pitch, SECTOR.slab, SECTOR.decks))

  // The pavilions of decks 1–3 (`pavilions.ts`). The lab's and the infirmary's street doors are gates
  // (the Opening keeps him in the lab unit).
  for (const p of all) pavilionWalls(p, all, out, walls)
  for (const p of all) if (p.role.gate && p.role.gate !== 'main-gate' && p.role.door !== 'none') out.push(doorGate(p, p.role.gate, DOOR_W, 3))
  // A locked street door (office 3): a fixed door leaf across the gap, solid to bodies and the nav grid.
  for (const p of all) {
    if (!p.role.locked || p.role.door === 'none') continue
    const [x, z] = toWorld(p, 0, p.rz)
    const y = deckFloorY(p.deck)
    out.push({ kind: 'gate', center: [x, y + 1.5, z], half: [DOOR_W / 2 + 0.15, 1.5, 0.08], rotY: -p.rot, collide: true, walkable: false, doorLeaf: p.id })
  }

  // Connections and the railings round their holes on the upper deck.
  for (const c of CONNECTIONS) {
    stairs(c, out)
    railAround({ x0: c.x0, x1: c.x1, z0: c.z0 - 0.5, z1: c.z1 }, deckFloorY(c.deck + 1), true, out)
  }

  // Deck 3: a 2.4 m glass screen at the atrium (higher than a jump; sight rays pass glass), a cap above eye height.
  {
    const y = deckFloorY(3)
    const sh = SECTOR.screenHeight
    const t = 0.05
    for (const [x0, x1, z0, z1] of [[-a - t, -a, -a - t, a + t], [a, a + t, -a - t, a + t], [-a, a, -a - t, -a], [-a, a, a, a + t]]) {
      out.push(box('glass', x0, x1, y, y + sh, z0, z1, true))
      out.push(box('frame', x0 - 0.03, x1 + 0.03, y + sh - 0.08, y + sh, z0 - 0.03, z1 + 0.03, false))
    }
  }
  for (const [x, z] of [[-25, 25], [0, 35], [-35, 0], [30, -40]]) if (clearOfPavilions(all, 3, x, z, 2)) out.push(box('prop', x - 2, x + 2, 18, 18.5, z - 0.6, z + 0.6, true))
  // Q141: the ceiling switch on its stand (a pedestal like the Zoo's, a lit cap), south of the atrium screen.
  {
    const { x, z, half, height, cap } = CEILING_STAND
    const y = deckFloorY(3)
    out.push(box('frame', x - half, x + half, y, y + height, z - half, z + half, true))
    out.push(box('light', x - cap, x + cap, y + height, y + height + 0.12, z - cap, z + cap, false))
  }

  return out
}

/** Pavilion wall panels of the built layout, for the twisted visual. */
export const PAVILION_WALLS: readonly PavilionWall[] = []
export const SECTOR_BOXES: readonly SectorBox[] = buildSectorBoxes(N, { walls: PAVILION_WALLS as PavilionWall[] })

/**
 * Where a fresh body stands (owner 2026-12-08: "the default character spawn position is in the lobby by the lift in
 * waiting area"; until then the deck 1 hall at (0, 30)): deck 1, the open middle of the seating by the reception's
 * lift (pavilion `seat`, its sofas ~3 m round), facing the lift.
 */
export const SECTOR_SPAWN = (() => {
  const feet: [number, number, number] = [-14, deckFloorY(1), -57.5]
  const [dx, dz] = [0 - feet[0], (SECTOR.lift.z0 + SECTOR.lift.z1) / 2 - feet[2]]
  const n = Math.hypot(dx, dz)
  return { feet, heading: [dx / n, 0, dz / n] as [number, number, number] }
})()

export interface Waypoint {
  /** Feet position to reach: x, floor y, z. */
  p: [number, number, number]
  label: string
}

/**
 * A tour over every walkable deck (1–3: deck 0 waits for the lift) and every connection (v3.2): into the
 * reception by its main door and out, round the window corridor, up both flights to the balcony and the terrace,
 * round the terrace clear of its pavilions, along the deck 2 streets into his quarters, the library, the lab and
 * the archive by their street doors, down again. Straight legs are clear of walls, railings and props (exit test).
 * The walk-through of EVERY pavilion door is `doorTour.ts` (check 3 of the build brief).
 */
export const SECTOR_ROUTE: readonly Waypoint[] = [
  { p: [0, 6, -40], label: 'deck 1 hall, south' },
  { p: [0, 6, -56], label: 'lobby, through the main door' },
  { p: [0, 6, -44], label: 'deck 1 hall, out of the lobby' },
  // Q126: the window corridor follows the one 72 m drum's 16-gon, 2 m off the glass (its corners at apothem 70)
  { p: [-39.7, 6, -59.3], label: 'window corridor, south-south-west' },
  { p: [-59.3, 6, -39.7], label: 'window corridor, south-west' },
  { p: [-70, 6, -13.9], label: 'window corridor, west-south-west' },
  { p: [-70, 6, 13.9], label: 'window corridor, west-north-west' },
  { p: [-59.3, 6, 39.7], label: 'window corridor, north-west' },
  { p: [-30, 6, 30], label: 'deck 1 hall, north-west' },
  { p: [17.5, 6, -10], label: 'deck 1, foot of stairs 1→2 east' },
  { p: [17.5, 12, 3.6], label: 'balcony, top of stairs 1→2 east' },
  { p: [17.5, 18, 17.6], label: 'top floor, top of stairs 2→3 east' },
  { p: [22, 18, 20], label: 'terrace, north-east of the stairs' },
  { p: [24, 18, 0], label: 'terrace, east' },
  { p: [30, 18, -26], label: 'terrace, south-east' },
  { p: [0, 18, -30], label: 'terrace, south' },
  { p: [-30, 18, 0], label: 'terrace, west' },
  { p: [-23, 18, 21], label: 'terrace, north-west of the stairs' },
  { p: [-17.5, 18, 22], label: 'top floor, above stairs 2→3 west' },
  { p: [-17.5, 12, 5.5], label: 'balcony west, down stairs 2→3 west' },
  { p: [-24, 12, 5], label: 'deck 2 street, west of the stairs' },
  { p: [-28.5, 12, 22], label: 'deck 2 street, north-west' },
  { p: [-28, 12, 28], label: 'his quarters, before the street door' },
  { p: [-33, 12, 33], label: 'his quarters (room-nw-a)' },
  { p: [-28, 12, 28], label: 'his quarters, out by the street door' },
  { p: [-6, 12, 24], label: 'deck 2 street, north' },
  { p: [0, 12, 25.5], label: 'library, before the street door' },
  { p: [0, 12, 33], label: 'library (street door)' },
  { p: [0, 12, 25], label: 'deck 2 street, north (back)' },
  { p: [25.6, 12, 30.6], label: 'lab, before the street door' },
  { p: [28.4, 12, 34], label: 'lab (room-ne-a)' },
  { p: [25.6, 12, 30.6], label: 'lab, out by the street door' },
  { p: [30, 12, 0], label: 'deck 2 street, east' },
  { p: [32, 12, -20], label: 'deck 2 street, south-east' },
  { p: [27, 12, -27], label: 'archive, before the street door' },
  { p: [31, 12, -31], label: 'archive (room-se-a)' },
  { p: [26, 12, -26], label: 'archive, out by the street door' },
  { p: [14, 12, -14], label: 'balcony east, south' },
  { p: [14, 12, 5], label: 'balcony east (back)' },
  { p: [17.5, 12, 4.5], label: 'balcony, top of stairs 1→2 east (down)' },
  { p: [17.5, 6, -10], label: 'deck 1, foot of stairs 1→2 east (down)' },
  { p: [-17.5, 6, -10], label: 'deck 1, foot of stairs 1→2 west' },
  { p: [-17.5, 12, 3.6], label: 'balcony, top of stairs 1→2 west' },
]


/** A public flight's extra width each side at step `i` (0 = the lowest), m: eases from `flare` to 0 over `FLARE_STEPS`. */
export function flareAt(c: Connection, i: number): number {
  if (!c.flare || i >= FLARE_STEPS) return 0
  return +(c.flare * (1 - i / FLARE_STEPS) ** 2).toFixed(3)
}


function stairs(c: Connection, out: SectorBox[]): void {
  const y0 = deckFloorY(c.deck)
  const { rise, run, count } = SECTOR.step
  if (!c.flare) {
    for (let i = 0; i < count; i++) {
      // Each step is solid down to the lower floor.
      out.push(box('step', c.x0, c.x1, y0, y0 + (i + 1) * rise, c.z0 + i * run, c.z0 + (i + 1) * run, true, true))
    }
    // Side stringers on the lower deck (visual + collider), below the step nosing.
    const s = 0.12
    for (const x of [c.x0 - s, c.x1]) out.push(box('frame', x, x + s, y0, y0 + 0.3, c.z0, c.z1, false))
    return
  }
  // A public flight (interior round 2, Q162: "spill around a little"): the lowest steps flare out and stand on the floor
  // like a stone base; higher up each step is a tread only, over a sloped soffit, between two balustrades, so the flight
  // reads as a stair rather than a solid block. Every step still collides and is walkable.
  let firstOpen: number = count
  for (let i = 0; i < count; i++) {
    const top = y0 + (i + 1) * rise
    const w = flareAt(c, i)
    const open = top - y0 > OPEN_UNDER
    if (open) firstOpen = Math.min(firstOpen, i)
    out.push(box('step', c.x0 - w, c.x1 + w, open ? top - TREAD : y0, top, c.z0 + i * run, c.z0 + (i + 1) * run, true, true))
  }
  // The soffit under the open treads: one sloped slab along the flight's pitch (visual only).
  const th = Math.atan2(rise, run)
  const za = c.z0 + firstOpen * run
  const ya = y0 + (firstOpen + 1) * rise - TREAD
  const zb = c.z1
  const yb = y0 + count * rise - TREAD
  const L = Math.hypot(zb - za, yb - ya)
  const sof = 0.16
  out.push({ ...box('frame', c.x0 + 0.05, c.x1 - 0.05, -sof / 2, sof / 2, -L / 2, L / 2, false), center: [(c.x0 + c.x1) / 2, (ya + yb) / 2 - sof / 2 - 0.02, (za + zb) / 2], rotX: -th })
  // Balustrades from the end of the flare to the top: a sloped rail (collides: no stepping off the open treads) and a
  // lit newel post at its foot.
  const { height: rh, thick: t } = SECTOR.rail
  const zr = c.z0 + FLARE_STEPS * run
  const yr = y0 + FLARE_STEPS * rise
  const Lr = Math.hypot(c.z1 - zr, y0 + count * rise - yr)
  const wall = 0.5 // the balustrade's height of solid panel under the rail
  for (const x of [c.x0 - t / 2, c.x1 + t / 2]) {
    const cy = (yr + y0 + count * rise) / 2
    out.push({ ...box('rail', x - t / 2, x + t / 2, -wall / 2, wall / 2, -Lr / 2, Lr / 2, true), center: [x, cy + wall / 2, (zr + c.z1) / 2], rotX: -th })
    out.push({ ...box('frame', x - 0.04, x + 0.04, -0.04, 0.04, -Lr / 2, Lr / 2, false), center: [x, cy + rh, (zr + c.z1) / 2], rotX: -th }) // the handrail
    out.push(box('frame', x - 0.14, x + 0.14, yr, yr + rh + 0.1, zr - 0.28, zr, true)) // newel post
    out.push(box('light', x - 0.11, x + 0.11, yr + rh + 0.1, yr + rh + 0.22, zr - 0.25, zr - 0.03, false)) // its lamp
  }
}


/** Top and bottom heights of `b` above (x, z), or null when (x, z) is outside its footprint. */
export function boxSpanAt(b: SectorBox, x: number, z: number): { top: number; bottom: number } | null {
  const [cx, cy, cz] = b.center
  const [hx, hy, hz] = b.half
  if (b.rotY) return boxPlanDistance(b, x, z) > 0 ? null : { top: cy + hy, bottom: cy - hy }
  if (Math.abs(x - cx) > hx) return null
  const dz = z - cz
  const r = b.rotX ?? 0
  if (r === 0) {
    if (Math.abs(dz) > hz) return null
    return { top: cy + hy, bottom: cy - hy }
  }
  // Inverse rotation: local y = dy·cos r + dz·sin r, local z = −dy·sin r + dz·cos r.
  const c = Math.cos(r)
  const s = Math.sin(r)
  const dyTop = (hy - dz * s) / c
  const dyBot = (-hy - dz * s) / c
  const lzTop = -dyTop * s + dz * c
  if (Math.abs(lzTop) > hz) return null
  return { top: cy + dyTop, bottom: cy + dyBot }
}

export interface GroundProbe {
  /** Highest walkable top at or below the feet (+ `reach`), or null if there is none (fell out). */
  ground: number | null
  /** Deepest the feet sit inside a walkable box, m (0 = not inside any). */
  embed: number
}

/** What is under the feet at (x, feetY, z). `tol`: a feet depth inside a box below this is contact, not embedding. */
export function probeGround(boxes: readonly SectorBox[], x: number, feetY: number, z: number, reach = 0.4, tol = 0.05): GroundProbe {
  let ground: number | null = null
  let embed = 0
  for (const b of boxes) {
    if (!b.walkable) continue
    const span = boxSpanAt(b, x, z)
    if (!span) continue
    if (span.top <= feetY + reach && (ground === null || span.top > ground)) ground = span.top
    if (feetY < span.top - tol && feetY > span.bottom - 1.8) embed = Math.max(embed, span.top - feetY)
  }
  return { ground, embed }
}

/** Deck index whose floor is nearest below `feetY`. */
export function deckAt(feetY: number): number {
  return Math.max(0, Math.min(SECTOR.decks - 1, Math.floor((feetY + 0.5) / SECTOR.pitch)))
}
