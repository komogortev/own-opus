/**
 * Layout v3.2 data (owner 2026-12-03: "3.2 is working base"), ported from the generator
 * `docs/plans/layout-v3.py` (branch `plan/layout-v3`, 5fa0f12): the pavilion list `N`, `shape()`, `inside()`, `LANES`
 * and `CLASSES` were copied value for value, not re-derived. Since the owner's deck orders (O61–O98, his shower, the
 * risers) and the Q126 shrink, `N` here is the built truth and the generator is stale: its own v3.3 asserts reject the
 * built rows (the roof garden first), so it no longer runs on them (found 2026-12-05, shrink build).
 *
 * Free-standing glass pavilions, upright and slightly twisted, placed by the map. Station-local metres, x east,
 * z north. Each pavilion is an ellipse of aspect 1.45 whose long axis runs round the core (tangential), twisted
 * ±14° from floor to roof; the washroom risers are round, untwisted, at the same (x, z) on every deck.
 *
 * What the generator does not say, and this build adds `[proposal]` (every look is a proposal for the owner's eye):
 *  - doors: one street door per pavilion, 2.5 m, on the side facing the core (the radial streets stay open);
 *    satellites of a cluster (the seating, his shower, the apparatus) open only into their host;
 *    office 3 is locked: a street door with a locked leaf (owner walk-through 2026-12-03: a room with no entry at
 *    all reads as a fault). The reception's door is the main gate (4 m, north).
 *  - clusters: where two pavilions of a deck overlap (the plan draws them as one cluster), the smaller one's
 *    arc is the shared wall and owns the lens; an inner door joins rooms of one unit (`INNER_DOORS`), never two
 *    lodgings.
 *  - height: 4 m under their own roofs (the v2 blocks' height); the washroom risers run floor to slab.
 *
 * OPEN (owner): pavilion size. Deck 1 amenities are 5 % of the floor as drawn; the first brief asked for ~25 %.
 * `PAVILION_SCALE` scales every radius (positions stay); the owner's call is a one-line change here.
 */

import { signOf } from './signs'

/** Scales every pavilion's radius (1 = as drawn in v3.2). Re-entry: the owner's walk-through. */
export const PAVILION_SCALE = 1

/**
 * Q126/Q128 (owner 2026-12-05: "B one drum 72 m", "As recommended"): deck 1 joined decks 2–3 in the one 72 m drum; the
 * deck 1 pavilions that reached past the 4 m window corridor (68 m) were brought in toward the axis, a cluster joined by
 * an inner door as one rigid piece (`stationShrink.measure.test.ts` `pullIn`; a test holds `N` to it). Where they
 * stood before (x, z), which the shrink measure rebuilds the old station from. The owner adjusts them in the live layout.
 */
export const PRE_SHRINK: Readonly<Record<string, readonly [number, number]>> = {
  guard: [24, -62],
  cine: [56, -52],
  bar: [61, -35],
  obs: [0, 60],
  obsw: [-15, 62],
  obse: [15, 62],
  work: [-58, -18],
  life: [-58, -33],
}

export type GlassClass = 'clear' | 'light' | 'frost' | 'dense' | 'wash' | 'tech' | 'green'

/** Glass class → (fill, opacity over white, stroke, legend), as in the generator. */
export const CLASSES: Readonly<Record<GlassClass, { fill: string; opacity: number; stroke: string; legend: string }>> = {
  clear: { fill: '#7dd3fc', opacity: 0.35, stroke: '#0284c7', legend: 'clear glass: public (reception, café, bar, lounge, cinema)' },
  light: { fill: '#5eead4', opacity: 0.45, stroke: '#0d9488', legend: 'light tint: offices, library, shop, quiet room' },
  frost: { fill: '#5ccfc0', opacity: 0.7, stroke: '#0f766e', legend: 'frosted blue-green (the lab style): lab, apparatus, infirmary' },
  dense: { fill: '#334155', opacity: 0.75, stroke: '#0f172a', legend: 'dense tint: quarters, lodgings, server room, locked office' },
  wash: { fill: '#6366f1', opacity: 0.55, stroke: '#3730a3', legend: 'washroom riser (same x, z on every deck: plumbing)' },
  tech: { fill: '#a8a29e', opacity: 0.75, stroke: '#57534e', legend: 'technical (opaque): music room (the old workshop), life support' },
  green: { fill: '#86efac', opacity: 0.55, stroke: '#15803d', legend: 'garden' },
}

/** The two washroom risers (x, z). */
export const WASH: readonly (readonly [number, number])[] = [
  [40, 14],
  [-26, -24],
]

/** A pavilion as the generator lists it: (id, deck, x, z, r, class, label); r = equivalent radius (area = πr²). */
export type PavilionRow = readonly [id: string, deck: number, x: number, z: number, r: number, cls: GlassClass, label: string]

/** The generator's `N`, value for value. */
export const N: readonly PavilionRow[] = [
  ['bar3', 3, 32, 32, 9, 'clear', 'TERRACE BAR\n(sky ceiling)'],
  ['obs3', 3, -32, 32, 8, 'light', 'his observation\ndeck (thread)'],
  ['gar3', 3, -36, -38, 8, 'green', 'roof garden'],
  ['w1_3', 3, ...WASH[0], 4.5, 'wash', 'WC'],
  ['w2_3', 3, ...WASH[1], 4.5, 'wash', 'WC'],
  ['his', 2, -34, 34, 7, 'dense', 'HIS\nQUARTERS'],
  ['hisw', 2, -26.2, 37.4, 3.18, 'dense', 'his\nshower'], // owner 2026-12-04: half the area (r 4.5 -> 4.5/sqrt 2), moved toward his room to keep the shared wall
  ['lodnw', 2, -40, 22, 5.3, 'dense', 'lodging'],
  ['lodw1', 2, -40, 12, 5.3, 'dense', 'lodging'],
  ['lodw2', 2, -40, 2, 5.3, 'dense', 'lodging'],
  ['lodw3', 2, -40, -8, 5.3, 'dense', 'lodging'],
  ['lodsw1', 2, -41, -25, 5, 'dense', 'lodging'],
  ['lodsw2', 2, -36, -34, 5.5, 'dense', 'lodging'],
  ['lodsw3', 2, -27, -40, 5, 'dense', 'lodging'],
  ['lab', 2, 30, 36, 6, 'frost', 'LAB\n(bed bay)'],
  ['app', 2, 39, 30, 5, 'frost', 'body\napparatus'],
  ['inf', 2, 21, 40, 5, 'frost', 'infirmary'],
  ['lib', 2, 0, 36, 9, 'light', 'LIBRARY\n(bibliothèque)'],
  ['arch', 2, 32, -32, 7, 'light', 'ARCHIVE\n(room-se-a)'],
  ['off', 2, 21, -38, 6, 'light', 'OFFICES\nDoctor · historian\n· PR'],
  ['srv', 2, -5, -40, 5, 'dense', 'server\nroom'],
  ['off3', 2, 5, -41, 4, 'dense', 'office 3\nlocked'],
  ['cafe', 2, 36, -8, 6, 'clear', 'CANTEEN'], // O82 / Q37 (owner 2026-12-05): the plaza café (deck 1, (56, 30), r 9) leaves deck 1; a smaller canteen on deck 2's free east floor
  ['w1_2', 2, ...WASH[0], 4.5, 'wash', 'WC'],
  ['w2_2', 2, ...WASH[1], 4.5, 'wash', 'WC'],
  ['rec', 1, 0, -59, 10, 'clear', 'HOTEL\nRECEPTION\ndesk · lift'],
  ['seat', 1, -13, -58, 5.5, 'clear', 'seating\nluggage'],
  ['mini', 1, -12, -45, 4, 'clear', 'minibar'], // O61 (owner 2026-12-05): out of the reception, west of its gate (right on entering from the hall) by the gift shop; a small open café, its tables outside
  ['guard', 1, 23, -59.4, 5, 'light', 'guard\nlockers'],
  ['gift', 1, -26, -42, 7, 'light', 'GIFT SHOP\n(zoo visitors)'],
  ['cine', 1, 40.9, -40.8, 12, 'clear', 'CINEMA /\nsmall theatre'], // O65 (owner 2026-12-05): into the arcade's corner (south and east windows), larger (r 9 -> 12)
  ['bar', 1, 45.9, -23.8, 7, 'clear', 'BAR /\nLOUNGE'], // O81 (owner 2026-12-05 round 2): attached to the cinema, one cluster (was (38, -10)); its arc is the shared wall, an inner door joins them
  ['obs', 1, 0, 59, 10, 'clear', 'OBSERVATION\nLOUNGE'],
  ['obsw', 1, -15, 61, 7, 'clear', 'lounge'],
  ['obse', 1, 15, 61, 7, 'clear', 'lounge'],
  ['quiet', 1, -58, 20, 7, 'light', 'quiet room\nchapel'],
  ['work', 1, -53.4, -16, 8, 'tech', 'music\nroom'], // O97 (owner 2026-12-05 round 3): the workshop became his music room; the workshop moved to the underdeck (O98)
  ['life', 1, -53.4, -31, 8, 'tech', 'life\nsupport'],
  ['w1_1', 1, ...WASH[0], 4.5, 'wash', 'WC'],
  ['w2_1', 1, ...WASH[1], 4.5, 'wash', 'WC'],
]

/** The generator's `shape()`: (aspect, rotation of the long axis in degrees, twist floor → roof in degrees). */
export function shape(row: PavilionRow): { aspect: number; rotDeg: number; twistDeg: number } {
  const [id, , x, z, , cls] = row
  if (cls === 'wash') return { aspect: 1, rotDeg: 0, twistDeg: 0 }
  const rotDeg = (Math.atan2(z, x) * 180) / Math.PI + 90
  let sum = 0
  for (const ch of id) sum += ch.codePointAt(0)!
  return { aspect: 1.45, rotDeg, twistDeg: sum % 2 ? 14 : -14 } // deterministic alternating twist
}

/** Map lanes kept clear `[proposal, from the built v2 map]`: (deck, x0, x1, z0, z1, why), as in the generator. */
export const LANES: readonly (readonly [deck: number, x0: number, x1: number, z0: number, z1: number, why: string])[] = [
  [1, -6, 6, -48, -20, 'main gate (reception north door) to the hall: the visitor funnel and the gate sightline'],
  [1, 14, 21, -14, -6, 'foot of stairs 1→2 east'],
  [1, -21, -14, -14, -6, 'foot of stairs 1→2 west'],
  [2, -27, -21, 2, 8, 'deck 2 street west of the stairs (tour point)'],
  [2, -6, 6, -34, -20, 'balcony to the south street'],
  [3, 14, 21, 16, 24, 'top of stairs 2→3 east'],
  [3, -21, -14, 16, 24, 'top of stairs 2→3 west'],
]

// ─── What this build adds to the generator's data `[proposal]` ───────────────

export type Access = 'private' | 'shared' | 'public'

export interface PavilionRole {
  /** Logical volume id (the matcher's places keep their v2 ids: lab, quarters, archive). */
  volume: string
  access: Access
  /** Matcher staging (`venues.ts`). */
  staging: string[]
  dressings?: string[]
  opensBy?: string
  maxCapacity?: number
  /** Street door: 'street' (2.5 m), 'main' (4 m, the main gate), 'none' (opens only into its host, or locked). */
  door: 'street' | 'main' | 'none'
  /** The gate id on its street door, if any. */
  gate?: string
  /** The street door is there but locked: a fixed, colliding door leaf fills it (office 3). */
  locked?: boolean
}

/**
 * Per pavilion id. The lab keeps `room-ne-a`, his quarters `room-nw-a`, the archive `room-se-a` (the matcher's
 * places); the reception keeps the volume id `lobby` (the public route, personnel and crowd code name it).
 */
export const ROLES: Readonly<Record<string, PavilionRole>> = {
  // Deck 3: the terrace's pavilions (private like the terrace; the Zoo opens the terrace, not these).
  bar3: { volume: 'terrace-bar', access: 'private', staging: ['counter'], door: 'street' },
  obs3: { volume: 'obs-room', access: 'private', staging: ['seats'], door: 'street', opensBy: 'obs_deck_open' },
  gar3: { volume: 'roof-garden', access: 'private', staging: ['seats'], door: 'street' },
  w1_3: { volume: 'wc-e-3', access: 'private', staging: ['wash'], door: 'street', maxCapacity: 4 },
  w2_3: { volume: 'wc-w-3', access: 'private', staging: ['wash'], door: 'street', maxCapacity: 4 },
  // Deck 2: residence, lab, archive + offices.
  his: { volume: 'room-nw-a', access: 'private', staging: ['bed', 'device', 'floor'], dressings: ['quarters'], door: 'street', maxCapacity: 12 },
  hisw: { volume: 'his-shower', access: 'private', staging: ['wash'], door: 'none', maxCapacity: 2 },
  lodnw: { volume: 'lodging-1', access: 'private', staging: ['bed', 'floor'], dressings: ['lodging'], door: 'street', maxCapacity: 12 },
  lodw1: { volume: 'lodging-2', access: 'private', staging: ['bed', 'floor'], dressings: ['lodging'], door: 'street', maxCapacity: 12 },
  lodw2: { volume: 'lodging-3', access: 'private', staging: ['bed', 'floor'], dressings: ['lodging'], door: 'street', maxCapacity: 12 },
  lodw3: { volume: 'lodging-4', access: 'private', staging: ['bed', 'floor'], dressings: ['lodging'], door: 'street', maxCapacity: 12 },
  lodsw1: { volume: 'lodging-5', access: 'private', staging: ['bed', 'floor'], dressings: ['lodging'], door: 'street', maxCapacity: 12 },
  lodsw2: { volume: 'lodging-6', access: 'private', staging: ['bed', 'floor'], dressings: ['lodging'], door: 'street', maxCapacity: 12 },
  lodsw3: { volume: 'lodging-7', access: 'private', staging: ['bed', 'floor'], dressings: ['lodging'], door: 'street', maxCapacity: 12 },
  lab: { volume: 'room-ne-a', access: 'private', staging: ['bed', 'medical', 'floor'], dressings: ['lab'], door: 'street', gate: 'lab-door-a', maxCapacity: 12 },
  app: { volume: 'room-ne-b', access: 'private', staging: ['medical', 'floor'], dressings: ['lab'], door: 'none', maxCapacity: 12 },
  inf: { volume: 'infirmary', access: 'private', staging: ['bed', 'medical', 'floor'], dressings: ['infirmary'], door: 'street', gate: 'lab-door-b', maxCapacity: 12 },
  lib: { volume: 'library', access: 'private', staging: ['shelves', 'floor'], dressings: ['library'], door: 'street', maxCapacity: 30 },
  arch: { volume: 'room-se-a', access: 'private', staging: ['shelves', 'floor'], dressings: ['archive', 'office'], door: 'street', maxCapacity: 20 },
  off: { volume: 'room-se-b', access: 'private', staging: ['shelves', 'floor'], dressings: ['office'], door: 'street', maxCapacity: 20 },
  srv: { volume: 'server-room', access: 'private', staging: ['floor'], door: 'street', maxCapacity: 6 },
  off3: { volume: 'office-3', access: 'private', staging: ['floor'], dressings: ['office'], door: 'street', locked: true, maxCapacity: 6 },
  cafe: { volume: 'canteen', access: 'private', staging: ['counter'], door: 'street', maxCapacity: 24 }, // O82: the station's canteen (staff and the residents' visitors; deck 2 is not on the public's route)
  w1_2: { volume: 'wc-e-2', access: 'private', staging: ['wash'], door: 'street', maxCapacity: 4 },
  w2_2: { volume: 'wc-w-2', access: 'private', staging: ['wash'], door: 'street', maxCapacity: 4 },
  // Deck 1: arrival and amenities.
  rec: { volume: 'lobby', access: 'public', staging: ['floor'], dressings: ['office-entrance'], door: 'main', gate: 'main-gate' },
  seat: { volume: 'reception-seating', access: 'public', staging: ['seats'], door: 'none' },
  mini: { volume: 'minibar', access: 'public', staging: ['counter'], door: 'street' },
  guard: { volume: 'guard-lockers', access: 'private', staging: ['guard-post'], door: 'street', maxCapacity: 8 },
  gift: { volume: 'gift-shop', access: 'shared', staging: ['counter'], door: 'street' },
  cine: { volume: 'cinema', access: 'shared', staging: ['seats'], door: 'street' },
  bar: { volume: 'bar', access: 'shared', staging: ['counter'], door: 'street' },
  obs: { volume: 'obs-lounge', access: 'shared', staging: ['seats'], door: 'street' },
  obsw: { volume: 'lounge-w', access: 'shared', staging: ['seats'], door: 'street' },
  obse: { volume: 'lounge-e', access: 'shared', staging: ['seats'], door: 'street' },
  quiet: { volume: 'quiet-room', access: 'shared', staging: ['seats'], door: 'street' },
  work: { volume: 'music-room', access: 'private', staging: ['floor'], door: 'street', maxCapacity: 10 }, // O97: the music room (was the workshop)
  life: { volume: 'life-support', access: 'private', staging: ['floor'], door: 'street', maxCapacity: 10 },
  w1_1: { volume: 'wc-e-1', access: 'shared', staging: ['wash'], door: 'street', maxCapacity: 4 },
  w2_1: { volume: 'wc-w-1', access: 'shared', staging: ['wash'], door: 'street', maxCapacity: 4 },
}

/** Overlapping pairs joined by an inner door (one unit); other overlaps are a plain shared wall. */
export const INNER_DOORS: ReadonlySet<string> = new Set(['his|hisw', 'lab|app', 'lab|inf', 'arch|off', 'rec|seat', 'obs|obsw', 'obs|obse', 'work|life', 'cine|bar'])
export const innerDoor = (a: string, b: string) => INNER_DOORS.has(`${a}|${b}`) || INNER_DOORS.has(`${b}|${a}`)

/** Pavilion wall height, m (risers: floor to slab, set by the layout). */
export const PAVILION_HEIGHT = 4
export const DOOR_W = 2.5
export const MAIN_DOOR_W = 4

// ─── Geometry ────────────────────────────────────────────────────────────────

export interface Pavilion {
  id: string
  index: number
  deck: number
  x: number
  z: number
  r: number
  cls: GlassClass
  label: string
  /** Semi-axes, m: `rx` tangential (long), `rz` radial (short). */
  rx: number
  rz: number
  /** Long-axis direction, radians (from +x toward +z). */
  rot: number
  /** Twist floor → roof, radians. */
  twist: number
  role: PavilionRole
}

export function pavilionOf(row: PavilionRow, index: number, scale = PAVILION_SCALE): Pavilion {
  const [id, deck, x, z, r, cls, label] = row
  const { aspect, rotDeg, twistDeg } = shape(row)
  const role = ROLES[id]
  if (!role) throw new Error(`pavilion ${id}: no role`)
  return { id, index, deck, x, z, r, cls, label, rx: r * Math.sqrt(aspect) * scale, rz: (r / Math.sqrt(aspect)) * scale, rot: (rotDeg * Math.PI) / 180, twist: (twistDeg * Math.PI) / 180, role }
}

/** The pavilions as built (`rows` defaults to `N`; tests pass planted variants). */
export const pavilionsFrom = (rows: readonly PavilionRow[] = N, scale = PAVILION_SCALE): Pavilion[] => rows.map((row, i) => pavilionOf(row, i, scale))
export const PAVILIONS: readonly Pavilion[] = pavilionsFrom()

/** World (x, z) → pavilion-local (u along the long axis, v toward the core). */
export function toLocal(p: Pavilion, x: number, z: number): [number, number] {
  const c = Math.cos(p.rot)
  const s = Math.sin(p.rot)
  const dx = x - p.x
  const dz = z - p.z
  return [dx * c + dz * s, -dx * s + dz * c]
}

/** Pavilion-local (u, v) → world (x, z). */
export function toWorld(p: Pavilion, u: number, v: number): [number, number] {
  const c = Math.cos(p.rot)
  const s = Math.sin(p.rot)
  return [p.x + u * c - v * s, p.z + u * s + v * c]
}

/** The generator's `inside()` (at the floor: the twist turns the roof, not the footprint). */
export function insidePavilion(p: Pavilion, x: number, z: number, grow = 0): boolean {
  const [u, v] = toLocal(p, x, z)
  return (u / (p.rx + grow)) ** 2 + (v / (p.rz + grow)) ** 2 <= 1
}

/** Of two overlapping pavilions, the one whose arc is the shared wall and which owns the lens: the smaller, ties the later. */
export const ownsShared = (p: Pavilion, q: Pavilion) => p.r < q.r || (p.r === q.r && p.index > q.index)

/** Pavilions of the same deck that overlap `p`. */
export function overlapping(p: Pavilion, all: readonly Pavilion[]): Pavilion[] {
  return all.filter((q) => q !== p && q.deck === p.deck && Math.hypot(q.x - p.x, q.z - p.z) < p.rx + q.rx)
    .filter((q) => {
      for (let i = 0; i < 72; i++) {
        const t = (i / 72) * 2 * Math.PI
        const [x, z] = toWorld(p, p.rx * Math.cos(t), p.rz * Math.sin(t))
        if (insidePavilion(q, x, z)) return true
      }
      return false
    })
}

/** True when (x, z) is in `p`'s room: inside its ellipse and not in a lens a neighbour owns. */
export function inRoom(p: Pavilion, x: number, z: number, all: readonly Pavilion[] = PAVILIONS): boolean {
  if (!insidePavilion(p, x, z)) return false
  return !all.some((q) => q !== p && q.deck === p.deck && ownsShared(q, p) && insidePavilion(q, x, z))
}

/** The street door's centre on the wall, (x, z), and the unit vector out of the pavilion (toward the core). */
export function doorOf(p: Pavilion): { x: number; z: number; out: [number, number]; width: number } | null {
  if (p.role.door === 'none') return null
  const [x, z] = toWorld(p, 0, p.rz)
  const [ox, oz] = toWorld(p, 0, p.rz + 1)
  return { x, z, out: [ox - x, oz - z], width: p.role.door === 'main' ? MAIN_DOOR_W : DOOR_W }
}

/** The inner door between `p` (the shared-wall owner) and `q`: the point of `p`'s ellipse nearest `q`'s centre. */
export function innerDoorOf(p: Pavilion, q: Pavilion): { x: number; z: number } {
  let best = Infinity
  let at: [number, number] = [p.x, p.z]
  for (let i = 0; i < 360; i++) {
    const t = (i / 360) * 2 * Math.PI
    const w = toWorld(p, p.rx * Math.cos(t), p.rz * Math.sin(t))
    const d = Math.hypot(w[0] - q.x, w[1] - q.z)
    if (d < best) {
      best = d
      at = w
    }
  }
  return { x: at[0], z: at[1] }
}

/** Unit tangent of `p`'s ellipse at the wall point (x, z) (the inner door's wall direction). */
export function wallTangentAt(p: Pavilion, x: number, z: number): [number, number] {
  const [u, v] = toLocal(p, x, z)
  // Tangent of the ellipse at (u, v): (−rx sin θ, rz cos θ) in local axes, θ = atan2(v / rz, u / rx).
  const th = Math.atan2(v / p.rz, u / p.rx)
  const [ax, az] = toWorld(p, u - p.rx * Math.sin(th), v + p.rz * Math.cos(th))
  const L = Math.hypot(ax - x, az - z)
  return [(ax - x) / L, (az - z) / L]
}

/** Area of `p`'s room (its cells on the 1 m grid that `inRoom` keeps), m². */
export function roomCells(p: Pavilion, all: readonly Pavilion[] = PAVILIONS): { x0: number; x1: number; z0: number; z1: number }[] {
  const out: { x0: number; x1: number; z0: number; z1: number }[] = []
  const R = Math.max(p.rx, p.rz) + 1
  for (let z = Math.floor(p.z - R); z < Math.ceil(p.z + R); z++) {
    let run: number | null = null
    for (let x = Math.floor(p.x - R); x <= Math.ceil(p.x + R); x++) {
      const ok = x < Math.ceil(p.x + R) && inRoom(p, x + 0.5, z + 0.5, all)
      if (ok && run === null) run = x
      if (!ok && run !== null) {
        out.push({ x0: run, x1: x, z0: z, z1: z + 1 })
        run = null
      }
    }
  }
  return out
}

/**
 * The generator's legality loop, ported as is: every integer grid point inside a pavilion lies inside the window
 * corridor (|x|, |z| ≤ 71 on deck 1, 46 above), out of the hall / balcony core (|x| and |z| < 20) and off every
 * lane of its deck. Returns the violations (empty = legal). Note: it tests integer points, so a curved wall may
 * run up to a cell past the corridor line between them (reported by the barrier test).
 */
export function generatorViolations(ps: readonly Pavilion[]): string[] {
  const out: string[] = []
  for (const p of ps) {
    const half = p.deck === 1 ? 71 : 46
    const core = 20
    const R = p.r * 1.3 * PAVILION_SCALE
    for (let gx = Math.trunc(p.x - R) - 1; gx < Math.trunc(p.x + R) + 2; gx++)
      for (let gz = Math.trunc(p.z - R) - 1; gz < Math.trunc(p.z + R) + 2; gz++) {
        if (!insidePavilion(p, gx, gz)) continue
        if (Math.abs(gx) > half || Math.abs(gz) > half) out.push(`${p.id}: hull corridor`)
        if (Math.abs(gx) < core && Math.abs(gz) < core) out.push(`${p.id}: core`)
        for (const [ld, x0, x1, z0, z1, why] of LANES) if (ld === p.deck && x0 <= gx && gx <= x1 && z0 <= gz && gz <= z1) out.push(`${p.id}: ${why}`)
      }
  }
  return [...new Set(out)]
}

/** A nameplate: a sign on a slim post by a pavilion's door, facing out of the door `[proposal]`. */
export interface Nameplate {
  id: string
  deck: number
  /** Post foot, station-local x, z. */
  x: number
  z: number
  /** Unit direction the plate faces (out of the door it names). */
  normal: [number, number]
  /** The generator's label (lines split by `\n`). */
  text: string
  locked: boolean
  /** The door it stands by: the street door, or the inner door into its host (satellites). */
  by: 'street' | 'inner'
}

/**
 * One nameplate per signed pavilion (owner walk-through 2026-12-03: "lack of labels on rooms"): beside its street
 * door, 0.9 m out and just past the door's edge, facing the street; a satellite's stands inside its host by the inner
 * door, facing the host. The text is the sign (`signs.ts`, slice 0 of the scene detail grade); a pavilion whose sign
 * is `null` has no plate.
 */
export function nameplates(ps: readonly Pavilion[] = PAVILIONS): Nameplate[] {
  return ps.filter((p) => signOf(p.id) !== null).map((p) => {
    const text = signOf(p.id)!
    const d = doorOf(p)
    if (d) {
      const L = Math.hypot(...d.out)
      const n: [number, number] = [d.out[0] / L, d.out[1] / L]
      const t: [number, number] = [-n[1], n[0]]
      const off = d.width / 2 + 0.5
      return { id: p.id, deck: p.deck, x: d.x + n[0] * 0.9 + t[0] * off, z: d.z + n[1] * 0.9 + t[1] * off, normal: n, text, locked: !!p.role.locked, by: 'street' as const }
    }
    const host = overlapping(p, ps).find((q) => innerDoor(p.id, q.id))
    if (!host) throw new Error(`nameplate ${p.id}: no street door and no inner door`)
    const owner = ownsShared(p, host) ? p : host
    const dp = innerDoorOf(owner, owner === p ? host : p)
    // Into the host: away from the satellite's centre.
    const L = Math.hypot(dp.x - p.x, dp.z - p.z)
    const n: [number, number] = [(dp.x - p.x) / L, (dp.z - p.z) / L]
    const t: [number, number] = [-n[1], n[0]]
    return { id: p.id, deck: p.deck, x: dp.x + n[0] * 0.9 + t[0] * 1.75, z: dp.z + n[1] * 0.9 + t[1] * 1.75, normal: n, text, locked: !!p.role.locked, by: 'inner' as const }
  })
}
