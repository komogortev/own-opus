/**
 * Station-a's shape (owner 2026-12-05: "build from top to down, influencing the shape of the floors and windows
 * alignment … merged into the station object"): ONE description that both the exterior (`entities/defs/
 * stationExterior.ts`) and the decks (`station/sectorLayout.ts`) are generated from, so the hull you walk along and the
 * hull you see from outside are the same faces, and every lit band outside is a deck's window strip inside.
 *
 * Frame: station-local metres, the interior's frame (origin = deck 0 floor at the sector centre, +y up under the
 * artificial gravity). The core is a 16-sided prism round the y axis, a facet facing each cardinal direction
 * (facet k's outward normal is at bearing 2πk / 16 from +z toward +x; k = 8 faces −z, the dock door's side).
 *
 * Owner reading (2026-12-05): the decks keep their layout structure; the square hulls become round and the station
 * grows to hold them: decks 1–3 (±50 m, corners at 71 m) inside one 72 m apothem (Q126; deck 1 had a ±75 m square in a
 * 108 m drum until the shrink, 2026-12-05). The decks sit at the top of the core under a glazed cone (the deck 3 ceiling still opens to the
 * sky); the technical tower hangs below to the spire. The technical ring runs at deck 0's height, and the spoke at
 * k = 8 arrives at the spawn room's dock door: ship → dock → ring → spoke → dock door → lift → deck 1.
 * Every number is `[proposal]` except the deck pitch, slab and window strip, which are the built interior's.
 * This module is three-free (data and plain maths).
 */

/** Facets round the core (the kit's lathe ceiling; the decks use the same count so the faces line up). */
export const SIDES = 16

/** The built interior's vertical rhythm (mirrors `SECTOR` in `station/sectorLayout.ts`; a test holds them equal). */
export const DECK_PITCH = 6
export const SLAB = 0.4
/**
 * Window strip on every hulled deck, m above its floor (mirrors `SECTOR.window`). Q140 (owner 2026-12-05: "full wall
 * framed screens"): 0.8–4.9 m of the 5.6 m clear height, was 1.0–3.4. The sill stays 0.8 so deck 2's strip and its
 * reveal clear the wide drum's top (12.4 m) outside. A look change: the ledge, not the strip, limits decks 2–3's view.
 */
export const WINDOW = { sill: 0.8, head: 4.9 } as const

/** The hull's thickness and the exterior cladding laid over it, m. */
export const HULL_T = 0.5
export const CLAD_T = 0.3

/** A drum of the deck section: its inner (hull) apothem, the heights it spans, and the decks whose strips it carries. */
export interface DeckDrum {
  /** Apothem of the hull's inner face, m. */
  apothem: number
  y0: number
  y1: number
  /** Decks with a window strip in this drum. */
  decks: readonly number[]
}

/**
 * The deck section: one drum from deck 0 up to deck 3's roof slab. Q126 (owner 2026-12-05: "B one drum 72 m", to "way
 * too much room interior"; plan `docs/plans/station-shrink.md`): deck 1 left the 108 m wide drum and joined decks 2–3 at
 * 72 m (its floor −56 %; the wide drum's roof, the ledge that hid deck 2's downward view, is gone). Deck 0's spawn room
 * (70.2 m out) is what keeps the drum from going smaller. Code that reads `DECK_DRUMS` takes any count of drums.
 */
export const DECK_DRUMS: readonly DeckDrum[] = [{ apothem: 72, y0: -6, y1: 4 * DECK_PITCH + 0.4, decks: [1, 2, 3] }]

/** The hull's inner apothem on deck `d` (deck 0 has none: the spawn room is inside the structure). */
export function hullApothem(d: number): number {
  if (d <= 0) return -1
  return DECK_DRUMS.find((r) => r.decks.includes(d))!.apothem
}

/** Outer face of the cladding over a drum, m (apothem). */
export const outerApothem = (inner: number) => inner + HULL_T + CLAD_T

/** The vertex radius of a 16-gon with apothem `a` (what a 16-sided lathe profile point is). */
export const vertexRadius = (a: number) => a / Math.cos(Math.PI / SIDES)

/** How far from the axis any deck reaches, m: the widest hull's outer vertex, rounded up (nav grids and floods span ±this). */
export const HULL_REACH = Math.ceil(vertexRadius(DECK_DRUMS[0].apothem + HULL_T))

/** A facet's length for apothem `a`. */
export const facetLength = (a: number) => 2 * a * Math.tan(Math.PI / SIDES)

export interface Facet {
  k: number
  /** Bearing of its outward normal, rad (from +z toward +x). */
  bearing: number
  /** Outward unit normal (x, z) and the unit tangent along it (x, z), tangent = normal turned −90° about +y. */
  n: [number, number]
  t: [number, number]
  /** Its middle at apothem `a`, (x, z). */
  mid: [number, number]
  len: number
  /** The rotY that turns a box's local x onto `t` and local z onto `n` (three's convention about +y). */
  rotY: number
}

/** The 16 facets of a prism with apothem `a`. */
export function facets(a: number): Facet[] {
  return Array.from({ length: SIDES }, (_, k) => {
    const bearing = (k * 2 * Math.PI) / SIDES
    const n: [number, number] = [Math.sin(bearing), Math.cos(bearing)]
    const t: [number, number] = [Math.cos(bearing), -Math.sin(bearing)]
    return { k, bearing, n, t, mid: [a * n[0], a * n[1]], len: facetLength(a), rotY: bearing }
  })
}

/**
 * The lathe phase: a 16-sided lathe puts its vertices at φ = 2πi / 16, so its facets face 2π(i + ½) / 16. Turning the
 * turned parts by half a facet puts their faces on the decks' facets.
 */
export const LATHE_YAW = Math.PI / SIDES

/** Where the core's other parts sit (y in the station frame). */
export const CORE = {
  /** Top: a panel cone from deck 3's roof up to the glazed cap over the atrium. */
  coneTop: 44,
  capRadius: 34,
  /** Bottom of the deck section; the technical tower below runs to here. */
  towerTop: -6,
  towerBottom: -330,
  /** The spire under the tower's bottom neck, tip included, m. */
  spire: 44,
} as const

/** The station's body length, spire tip to cap, m (Q117 measures the solar wings in it): 418. */
export const STATION_BODY_M = CORE.coneTop - (CORE.towerBottom - CORE.spire)

/** The technical ring, the spokes and the docks (bearings rad from +z toward +x). */
export const RING = {
  /** Centre height: deck 0's middle, so the spoke at the dock door arrives at deck 0 (its tube clears deck 1's slab). */
  y: 2.8,
  /**
   * The spokes' tube diameter, m: 0.1–5.5 m at deck 0, under deck 1's slab (5.6 m). Q116: every tube people walk
   * outside the decks is this size (spokes and docking arms), 2.4 m clear inside: 4 abreast (`universe/stationFit.ts`).
   */
  spokeTube: 5.4,
  /** Apothem of its 32-gon at the modules' centreline. */
  r: 300,
  segments: 32,
  module: [48, 14, 22] as [number, number, number],
} as const

/**
 * The ring modules' window band, station y (owner 2026-12-08: "Reconcile the blue windows with the corridor height. The
 * corridor should enter by the windows, not above"): 0.6–3.0 m over the ring corridor's floor (`RING.y − 1.0`), so the
 * lit slot outside (`stationExterior.ts` `ringSegment`) is the glass he looks out of inside (`station/passages.ts`).
 */
export const RING_WINDOW: readonly [number, number] = [RING.y - 0.4, RING.y + 2.0]

/** Spokes: k = 8 (−z) reaches the spawn room's dock door; the others are service tubes. */
export const SPOKES = [0, 0.5, 1, 1.5].map((f) => f * Math.PI)
/**
 * Docks (Q115, owner 2026-12-05: "The docks should be aligned with the pipes, transition pipes"): one on each spoke's
 * axis, so spoke → ring → transfer hall → docking arm → collar run on one line (they were at the 45° bearings between).
 */
export const DOCKS = SPOKES
/**
 * The solar wings (Q117: between the docks, clear of every dock's approach cone). Q121 (owner 2026-12-05: "The solar
 * panels, double them. I said 2 or 3, not just 1"; "2 wings a quadrant (Recommended)"): two a quadrant, one ring segment
 * (11.25°) either side of the 45° bearing, at 33.75° and 56.25°: the clear span between the docks' cones is segments 3–5
 * (segments 2 and 6 put panel corners in a cone; probe 2026-12-05). 8 wings, the ISS's count. Replaced by Q151 below.
 */
/**
 * Q151 (owner 2026-12-05, after looking at main 790c2cc: "the solar panels are fine in length, but they should be paired,
 * not have gap between them. And they should go parallel. So it would be a module attached to this outer circle that
 * holds two parallel lines of solar panels"): the solar mounts, one a quadrant at the 45° bearing (ring segment 4, the
 * middle of the clear span 3–5). Each mount carries two wings side by side (`ringSolar`), so the count stays 8 wings.
 */
export const WINGS = [0.25, 0.75, 1.25, 1.75].map((f) => f * Math.PI)
/** The spoke the visitors walk: to the dock door on deck 0's south wall. Its dock is dock 3 (Q115). */
export const ARRIVAL_SPOKE = Math.PI
