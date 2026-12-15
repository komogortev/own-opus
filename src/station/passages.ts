/**
 * The station's passages on foot (owner 2026-12-07: "The tunnels, passages through deck to a docking station and
 * walking around on the circle, technical circle for solar panels needs to be navigable"). Owner's calls the same day,
 * all "(Recommended)":
 *  - **down is station +y everywhere** (the interior's artificial gravity carries on outward): the spokes, the ring's
 *    corridor, the transfer halls and the docking arms all lie level at the ring's height, so they are flat corridors on
 *    one floor, `PASSAGE.floorY` (the 2.0 m band centred on the tubes' axis, `universe/stationFit.ts`: 4 abreast);
 *  - **all 4 docks reached round the ring**: the −z spoke starts at the spawn room's dock door (a vestibule and 8 steps
 *    up 1.8 m); the other three spokes are service tubes walked from the ring, ending at a sealed hatch at the hull;
 *  - **a bay at each solar mount**: a level side bay off the ring's outer wall, a window looking out along the wings, a
 *    shut maintenance hatch on its floor (the mount box sits below the corridor's floor).
 *
 * Same `SectorBox` data as the decks, kept as its own list (`PASSAGE_BOXES`) so the decks' many readers (nav grid,
 * floods, venue tests) stay on the decks; the station layer adds it to its physics, walker and draw. Plain data,
 * three-free. Every size is `[proposal]` except what it reads from `universe/stationShape.ts` and the exterior defs.
 */
import { EXTERIOR, solarSegments } from '@/entities/defs/stationExterior'
import { COLLAR_BORE_M } from '@/universe/dockingContract'
import { DECK_DRUMS, RING, RING_WINDOW, facets } from '@/universe/stationShape'
import { CROSS_DOOR_GAP, DOCK_DOOR_GAP, SECTOR, SECTOR_BOXES, deckFloorY, rectMinus, type BoxKind, type Rect, type SectorBox, type Waypoint } from './sectorLayout'
import { SKIRT_OVERLAP, facetBox, skirtStart } from './roundHull'

const TUBE_CLEAR = RING.spokeTube / 2 - 0.3

/**
 * The passages' walls and ceilings (owner 2026-12-07: "Make the passage walls transparent, semi-transparent, maybe
 * frosted glass. And the dock bay walls and roof transparent too. And perhaps what I want actually is X-ray along with
 * glass to see through"): see-through glass, solid to bodies and open to sight (`StationPhysics`), drawn as a light
 * frosted tint; the outside pass draws the station around them (`outsideView.ts`). Floors stay opaque; the shut hatches
 * (the collars' outer hatch, a sealed spoke) stay solid `wall`.
 */
export const SKIN: BoxKind = 'xray'

export const PASSAGE = {
  /** The passages' floor (top), station y: the band 1.8 m + 0.2 headroom centred on the tubes' axis `RING.y`. */
  floorY: RING.y - 1.0,
  /** Ceiling (underside) over spokes, ring and arms: the tube's clear top. */
  ceilY: RING.y + TUBE_CLEAR,
  /** Clear half-width of every corridor (4.4 m: 4 abreast, `abreastInWidth`). */
  half: 2.2,
  wall: 0.3,
  slab: 0.4,
  /** The hull's inner face, where every spoke starts (apothem of the deck drum). */
  hull: DECK_DRUMS[0]!.apothem,
  /** The ring corridor's centreline apothem (the modules' centreline). */
  ring: RING.r,
  /** Radii outward along a dock's axis: module's outer face (hall's inner wall), hall's outer wall, arm's end, collar face. */
  hallIn: RING.r + RING.module[2] / 2,
  hallOut: RING.r + RING.module[2] / 2 + EXTERIOR.dock.hall[2],
  armEnd: RING.r + RING.module[2] / 2 - EXTERIOR.dock.armZ[1],
  collarFace: RING.r + RING.module[2] / 2 - EXTERIOR.dock.armZ[1] + 2.6,
  /** Transfer hall half-width (along the ring) and its ceiling (the hall's 11 m shell from the module's base). */
  hallHalf: EXTERIOR.dock.hall[0] / 2,
  hallCeil: RING.y - RING.module[1] / 2 + EXTERIOR.dock.hall[1] - 0.3,
  /** The collar chamber's half-width (the collar's 8 m ring, its walls inside). */
  collarHalf: EXTERIOR.dock.collar / 2 - 1,
  /** The solar bay's run outward: from the corridor's outer wall to the module's outer face. */
  bayEnd: RING.r + RING.module[2] / 2,
  /** The window band in the ring rooms' long walls, m above the passage floor (`RING_WINDOW`). */
  bayWindow: [RING_WINDOW[0] - (RING.y - 1.0), RING_WINDOW[1] - (RING.y - 1.0)] as const,
  /** Ring segments (`RING.segments`) and the half-angle a segment spans. */
  segments: RING.segments,
} as const

/** The vestibule between the spawn room's dock door and the −z spoke (station x, z), and its stair. */
export const VESTIBULE = {
  z0: -PASSAGE.hull,
  z1: SECTOR.spawnRoom.z0,
  x0: -PASSAGE.half,
  x1: DOCK_DOOR_GAP.x + 2.5,
  /** The flight runs west (−x) from `stairX`: 8 risers of 0.225 m (the KCC steps 0.35), 0.35 m treads. */
  stairX: DOCK_DOOR_GAP.x - 1.9,
  risers: 8,
  run: 0.35,
} as const

/** The underdeck cross: the −z arm's flight runs north from the spawn room's north wall, 8 risers, 0.35 m treads. */
export const CROSS = {
  risers: 8,
  run: 0.35,
  /** Radius on the −z bearing where the flight tops out onto the arm's floor. */
  stairTop: -SECTOR.spawnRoom.z1 - SECTOR.wall / 2 - 8 * 0.35,
} as const

/** Outward unit (x, z) at bearing θ (from +z toward +x; `stationShape.ts`). */
const out = (th: number): [number, number] => [Math.sin(th), Math.cos(th)]

/**
 * A box in a bearing's frame: `along` = lateral offset (along the tangent, local x), radius `r` (along the outward
 * normal, local z), half sizes, y span. `rotY = θ` turns local x onto the tangent and local z onto the normal (the
 * facets' convention, `stationShape.ts` `facets`).
 */
function polar(kind: BoxKind, th: number, along: number, r: number, hx: number, hz: number, y0: number, y1: number, collide: boolean, walkable = false): SectorBox {
  const [nx, nz] = out(th)
  const [tx, tz] = [Math.cos(th), -Math.sin(th)]
  const b: SectorBox = { kind, center: [r * nx + along * tx, (y0 + y1) / 2, r * nz + along * tz], half: [hx, (y1 - y0) / 2, hz], collide, walkable }
  // Axis-aligned bearings stay unrotated (rotY ≡ 0 mod π/2 with the halves swapped where needed): exact footprints.
  const q = Math.round(th / (Math.PI / 2))
  if (Math.abs(th - q * (Math.PI / 2)) < 1e-9) {
    if (q % 2 !== 0) b.half = [hz, b.half[1], hx]
    return b
  }
  b.rotY = th
  return b
}

/** A radial run at bearing θ from r0 to r1, clear half-width `h`: floor, ceiling, both side walls (gaps: none). */
function radialRun(th: number, r0: number, r1: number, h: number, ceil: number, outArr: SectorBox[], sides = true, roof = true): void {
  const P = PASSAGE
  const y = P.floorY
  const rm = (r0 + r1) / 2
  const hz = (r1 - r0) / 2
  outArr.push(polar('floor', th, 0, rm, h + P.wall, hz, y - P.slab, y, true, true))
  if (roof) outArr.push(polar(SKIN, th, 0, rm, h + P.wall, hz, ceil, ceil + P.wall, true)) // ceiling
  if (sides) for (const s of [-1, 1]) outArr.push(polar(SKIN, th, s * (h + P.wall / 2), rm, P.wall / 2, hz, y, ceil, true))
}

/** A cross wall at radius r on bearing θ spanning lateral [a, b], with an opening of half-width `gap` at the centre (0 = solid). */
function crossWall(th: number, r: number, a: number, b: number, gap: number, y0: number, y1: number, outArr: SectorBox[], kind: BoxKind = SKIN): void {
  const t = PASSAGE.wall / 2
  const pieces: [number, number][] = gap > 0 ? [[a, -gap], [gap, b]] : [[a, b]]
  for (const [p, q] of pieces) if (q - p > 1e-6) outArr.push(polar(kind, th, (p + q) / 2, r, (q - p) / 2, t, y0, y1, true))
}

/** Ceiling light strips down a radial run, every `every` m. */
function lightsRadial(th: number, r0: number, r1: number, ceil: number, every: number, outArr: SectorBox[]): void {
  for (let r = r0 + every / 2; r < r1; r += every) outArr.push(polar('light', th, 0, r, 0.6, 0.12, ceil - 0.06, ceil, false))
}

export interface PassageOptions {
  /** Known positives (planted failures): leave out the ring floor of this segment (a gap)… */
  gapSegment?: number
  /** …or seal the service spokes at the hull again (the build before the underdeck cross)… */
  sealServiceSpokes?: boolean
  /** …or drop a ceiling beam to this height above the floor across the −z spoke at radius `r`. */
  lowCeiling?: { r: number; clear: number }
}

/** The ring's rooms, one in each module: its half-length along the ring, its inner and outer faces, the window's half-length. */
export const RING_ROOM = {
  half: RING.module[0] / 2,
  inner: RING.r - RING.module[2] / 2,
  outer: RING.r + RING.module[2] / 2,
  /** The lit slot's half-length outside (`ringSegment`: the module's length less 8 m). */
  glass: (RING.module[0] - 8) / 2,
} as const

const SEG = (2 * Math.PI) / PASSAGE.segments
/** Bearing of ring segment k (its middle; the modules' bearings, `exteriorPlacements`). */
export const segmentBearing = (k: number) => k * SEG

/** Ring segments a spoke and its dock cross (the docks sit on the spokes' axes, Q115): 0, 8, 16, 24. */
export const DOCK_SEGMENTS = EXTERIOR.docks.map((th) => Math.round(th / SEG) % PASSAGE.segments)
/** Ring segments with a solar bay (Q151's mounts): 4, 12, 20, 28. */
export const BAY_SEGMENTS = solarSegments()

/**
 * Where the underdeck's open floor is cut (world x, z at the walls' centrelines): the spawn room and the workshop (deck
 * 0's own floor, y 0), the vestibule's pit (its lower landing and flight) and the north door's flight.
 */
export const UNDERDECK_HOLES: readonly Rect[] = [
  SECTOR.spawnRoom,
  SECTOR.underdeck,
  { x0: VESTIBULE.stairX - VESTIBULE.risers * VESTIBULE.run, x1: VESTIBULE.x1 + PASSAGE.wall, z0: VESTIBULE.z0, z1: VESTIBULE.z1 },
  { x0: -(PASSAGE.half + PASSAGE.wall), x1: PASSAGE.half + PASSAGE.wall, z0: SECTOR.spawnRoom.z1, z1: -CROSS.stairTop },
]

/** The square the floor starts from (its skirts take it out to the hull, `roundHull.ts`). */
const UNDER_SQUARE = 50
/** Strip width where a hole lies on a turned facet's skirt: cut at both edges, its stair-step gap outside a slanted hole edge is ≤ w·tan 22.5° ≈ 0.17 m, under the room's 0.15 m half-wall but for ~2 cm. */
const STRIP = 0.4

/** The underdeck's open floor: the square minus the holes, then a skirt per facet out under the hull wall. */
function underdeckFloor(): SectorBox[] {
  const P = PASSAGE
  const y = P.floorY
  const out: SectorBox[] = []
  const q = UNDER_SQUARE
  for (const r of rectMinus({ x0: -q, x1: q, z0: -q, z1: q }, [...UNDERDECK_HOLES]))
    out.push({ kind: 'floor', center: [(r.x0 + r.x1) / 2, y - P.slab / 2, (r.z0 + r.z1) / 2], half: [(r.x1 - r.x0) / 2, P.slab / 2, (r.z1 - r.z0) / 2], collide: true, walkable: true })
  for (const f of facets(P.hull)) {
    const r0 = skirtStart(f, q) - SKIRT_OVERLAP
    const r1 = P.hull + P.wall
    // the r-intervals of the line u = uc (in f's frame) inside the holes
    const blocked = (uc: number): [number, number][] => {
      const iv: [number, number][] = []
      for (const hr of UNDERDECK_HOLES) {
        let lo = -Infinity
        let hi = Infinity
        for (const [p0, d, a, b] of [[uc * f.t[0], f.n[0], hr.x0, hr.x1], [uc * f.t[1], f.n[1], hr.z0, hr.z1]] as const) {
          if (Math.abs(d) < 1e-9) {
            if (p0 <= a || p0 >= b) lo = Infinity
            continue
          }
          const [ra, rb] = [(a - p0) / d, (b - p0) / d]
          lo = Math.max(lo, Math.min(ra, rb))
          hi = Math.min(hi, Math.max(ra, rb))
        }
        if (hi > lo) iv.push([lo, hi])
      }
      return iv
    }
    const n = Math.ceil(f.len / STRIP)
    const w = f.len / n
    // one box per facet where no hole lies on it, else strips (a hole's edge stepped inside its wall)
    const touched = Array.from({ length: n }, (_, i) => blocked(-f.len / 2 + (i + 0.5) * w).some(([lo, hi]) => hi > r0 && lo < r1))
    if (!touched.some(Boolean)) {
      out.push(facetBox('floor', f, r0, r1, -f.len / 2 - 0.1, f.len / 2 + 0.1, y - P.slab, y, true, true))
      continue
    }
    for (let i = 0; i < n; i++) {
      const ua = -f.len / 2 + i * w - (i === 0 ? 0.1 : 0)
      const ub = -f.len / 2 + (i + 1) * w + (i === n - 1 ? 0.1 : 0)
      // cut by the hole along both of the strip's edges and its middle: no strip reaches into a room (review
      // 2026-12-08: cut at the middle line only, one poked 0.12 m past the spawn room's east wall)
      let spans: [number, number][] = [[r0, r1]]
      for (const [lo, hi] of [ua, (ua + ub) / 2, ub].flatMap(blocked)) spans = spans.flatMap(([a, b]) => (hi <= a || lo >= b ? [[a, b]] : ([[a, Math.min(b, lo)], [Math.max(a, hi), b]] as [number, number][]).filter(([c, d]) => d - c > 1e-3)))
      for (const [a, b] of spans) out.push(facetBox('floor', f, a, b, ua, ub, y - P.slab, y, true, true))
    }
  }
  return out
}

/** Every passage box. */
export function buildPassageBoxes(opts: PassageOptions = {}): SectorBox[] {
  const P = PASSAGE
  const y = P.floorY
  const h = P.half
  const o: SectorBox[] = []

  // ── The ring: a room in each module, its full width face to face and its windows in the module's lit band, and a
  // joint corridor through the dark node to the next (owner 2026-12-08: "the corridor takes full width to the walls.
  // With transitional doors on the black sections between the rooms"; the door: `doors.ts` `ringDoors`). ─────────
  const tanH = Math.tan(SEG / 2)
  const M = RING_ROOM.half
  const [ri, ro] = [RING_ROOM.inner, RING_ROOM.outer]
  const [sill, head] = P.bayWindow
  const G = RING_ROOM.glass
  for (let k = 0; k < P.segments; k++) {
    const th = segmentBearing(k)
    const dock = DOCK_SEGMENTS.includes(k)
    const gap = opts.gapSegment !== k
    // the room: floor and ceiling face to face, a window wall on each long side (gapped where a spoke or a hall meets it)
    if (gap) o.push(polar('floor', th, 0, P.ring, M + P.wall, (ro - ri) / 2, y - P.slab, y, true, true))
    o.push(polar(SKIN, th, 0, P.ring, M + P.wall, (ro - ri) / 2, P.ceilY, P.ceilY + P.wall, true))
    for (const r of [ri + P.wall / 2, ro - P.wall / 2]) {
      const g = dock ? h : 0
      crossWall(th, r, -M, M, g, y, y + sill, o)
      crossWall(th, r, -G, G, g, y + sill, y + head, o, 'glass')
      crossWall(th, r, -M, -G, 0, y + sill, y + head, o)
      crossWall(th, r, G, M, 0, y + sill, y + head, o)
      crossWall(th, r, -M, M, g, y + head, P.ceilY, o)
    }
    // its end walls, each with the joint corridor's opening (the −x end's holds the door)
    for (const s of [-1, 1])
      for (const [r0, r1] of [[ri, P.ring - h], [P.ring + h, ro]] as const) o.push(polar(SKIN, th, s * (M + P.wall / 2), (r0 + r1) / 2, P.wall / 2, (r1 - r0) / 2, y, P.ceilY, true))
    // the joint corridor, each half from the end wall to the polygon's vertex (the outer side laps past its corner)
    const outer = P.ring + h + P.wall
    const inner = P.ring - h - P.wall
    const Lo = outer * tanH + 0.05
    const Li = (inner + P.wall) * tanH
    for (const s of [-1, 1]) {
      const span = (a: number, b: number): [number, number] => (s > 0 ? [a, b] : [-b, -a])
      const [f0, f1] = span(M + P.wall, Lo)
      if (gap) o.push(polar('floor', th, (f0 + f1) / 2, P.ring, (f1 - f0) / 2, h + P.wall, y - P.slab, y, true, true))
      o.push(polar(SKIN, th, (f0 + f1) / 2, P.ring, (f1 - f0) / 2, h + P.wall, P.ceilY, P.ceilY + P.wall, true))
      crossWall(th, P.ring + h + P.wall / 2, ...span(M + P.wall, Lo), 0, y, P.ceilY, o)
      crossWall(th, P.ring - h - P.wall / 2, ...span(M + P.wall, Li), 0, y, P.ceilY, o)
      o.push(polar('light', th, s * (M + Lo) / 2, P.ring, 0.6, 0.12, P.ceilY - 0.06, P.ceilY, false))
    }
    // two rows of lights down the room
    for (const r of [P.ring - 5, P.ring + 5]) for (let u = -M + 4; u < M; u += 8) o.push(polar('light', th, u, r, 0.6, 0.12, P.ceilY - 0.06, P.ceilY, false))
  }

  // ── Spokes: hull → the ring corridor's inner wall. The −z spoke opens into the vestibule; the others end at a hatch. ──
  for (const th of EXTERIOR.spokes) {
    const r1 = RING_ROOM.inner
    radialRun(th, P.hull, r1, h, P.ceilY, o)
    lightsRadial(th, P.hull, r1, P.ceilY, 8, o)
    if (opts.sealServiceSpokes && Math.abs(th - Math.PI) > 1e-9) {
      crossWall(th, P.hull - P.wall / 2, -(h + P.wall), h + P.wall, 0, y, P.ceilY, o, 'wall') // the sealed hatch at the hull
      o.push(polar('rail', th, 0, P.hull + 0.02, 1.0, 0.02, y + 0.1, y + 2.3, false)) // its caution frame
    }
  }
  if (opts.lowCeiling) {
    const { r, clear } = opts.lowCeiling
    o.push(polar('wall', Math.PI, 0, r, h, 0.3, y + clear, P.ceilY, true))
  }

  // ── Docks: ring → connector → transfer hall → docking arm → collar chamber, on each spoke's axis (Q115). ───────
  for (const th of EXTERIOR.docks) {
    // the hall (its inner wall stands against the ring room's outer one): one room, its inner wall holds the hall door (`PASSAGE_DOORS`), its outer wall opens into the arm
    const H = P.hallHalf
    const hm = (P.hallIn + P.hallOut) / 2
    const hz = (P.hallOut - P.hallIn) / 2
    o.push(polar('floor', th, 0, hm, H, hz, y - P.slab, y, true, true))
    o.push(polar(SKIN, th, 0, hm, H, hz, P.hallCeil, P.hallCeil + P.wall, true))
    for (const s of [-1, 1]) o.push(polar(SKIN, th, s * (H + P.wall / 2), hm, P.wall / 2, hz + P.wall, y, P.hallCeil, true))
    crossWall(th, P.hallIn + P.wall / 2, -H, H, h, y, P.hallCeil, o)
    crossWall(th, P.hallOut - P.wall / 2, -H, H, h, y, P.hallCeil, o)
    // lintels over the two openings, down to the corridors' ceiling
    o.push(polar(SKIN, th, 0, P.hallIn + P.wall / 2, h, P.wall / 2, P.ceilY, P.hallCeil, true))
    o.push(polar(SKIN, th, 0, P.hallOut - P.wall / 2, h, P.wall / 2, P.ceilY, P.hallCeil, true))
    for (const s of [-1, 1]) for (const r of [hm - 4, hm + 4]) o.push(polar('light', th, s * 6, r, 0.12, 1.5, P.hallCeil - 0.06, P.hallCeil, false))
    // the arm, then the collar chamber (wider: the collar's ring), its face shut: the hatch the docking contract opens
    radialRun(th, P.hallOut, P.armEnd, h, P.ceilY, o)
    lightsRadial(th, P.hallOut, P.armEnd, P.ceilY, 6, o)
    const C = P.collarHalf
    radialRun(th, P.armEnd, P.collarFace, C, P.ceilY, o)
    crossWall(th, P.armEnd + P.wall / 2, -C, C, h, y, P.ceilY, o, 'frame') // the collar's inner rim, its bore the arm's
    // the collar's outer hatch, round (owner 2026-12-08: "the dock door should match the ring it shows outside, keep the
    // floor"): the wall opens the bore's square; `collarHatch.ts` draws the round leaves and their frame in it, and a
    // hidden threshold fills it so nobody walks out into space (boarding the mated Tern will replace dock 3's)
    crossWall(th, P.collarFace + P.wall / 2, -C, C, COLLAR_BORE_M, y, P.ceilY, o, 'wall')
    // dock 3's is the station runtime's instead: it lifts once the hatch is fully open (`StationLayer`, boarding the Tern)
    if (th !== EXTERIOR.docks[2]) o.push(collarThreshold(th))
  }

  // ── Solar bays: the mount's floor hatch by the window of its module's room (Q151 mounts; the bay's own run off the
  // corridor went with the full-width rooms, 2026-12-08). ──────────────────────────────────────────────────────────
  for (const k of BAY_SEGMENTS) o.push(polar('rail', segmentBearing(k), 0, P.bayEnd - 1.4, 0.7, 0.7, y, y + 0.03, false)) // caution yellow

  // ── The underdeck (owner 2026-12-07: "Underdeck should be aligned with the 4 corridors from docks", then "free the
  // underdeck from unnecessary walls … full level of station, not just bridges. Make the whole floor open"): one open
  // floor at the spokes' height over the whole 16-gon inside the deck drum's hull, roofed by deck 1's slab, sunk where
  // the spawn room, the workshop and the two flights up out of the room stand. The hull wall at this level carries a
  // gate on each spoke (owner 2026-12-08: "The exit out of station body needs a gate opening door"; `passageDoors`). ──
  const CR = CROSS
  const V = VESTIBULE
  const rail = SECTOR.rail.height
  const slabUnder = deckFloorY(1) - SECTOR.slab
  o.push(...underdeckFloor())
  {
    const lights: SectorBox[] = []
    for (const th of EXTERIOR.spokes) lightsRadial(th, h, P.hull, slabUnder, 8, lights)
    // not over the sunk rooms (the −z row ran into the spawn room's ceiling)
    o.push(...lights.filter((b) => !UNDERDECK_HOLES.some((r) => b.center[0] > r.x0 - 0.5 && b.center[0] < r.x1 + 0.5 && b.center[2] > r.z0 - 0.5 && b.center[2] < r.z1 + 0.5)))
  }
  for (const f of facets(P.hull)) {
    const L = f.len / 2 + 0.1 // laps the next facet's wall at the vertex
    const spoke = EXTERIOR.spokes.some((th) => Math.abs(Math.sin((th - f.bearing) / 2)) < 1e-6)
    // the −z facet: the vestibule's own south wall stands at u ∈ [−(x1 + wall), −h] (u = −x on this bearing)
    const south = Math.abs(f.bearing - Math.PI) < 1e-6
    const spans: [number, number][] = !spoke ? [[-L, L]] : south ? [[-L, -(V.x1 + P.wall)], [h, L]] : [[-L, -h], [h, L]]
    for (const [u0, u1] of spans) o.push(facetBox(SKIN, f, P.hull, P.hull + P.wall, u0, u1, y, slabUnder, true))
    if (spoke) o.push(facetBox(SKIN, f, P.hull, P.hull + P.wall, -h, h, P.ceilY, slabUnder, true)) // the gate's lintel
  }
  {
    // the −z arm's flight: from the room's floor at its north wall (z = −r_wall) up to the arm's floor, northward
    const yr = deckFloorY(0)
    const rise = (y - yr) / CR.risers
    const rw = -SECTOR.spawnRoom.z1 // the room's north wall, as a radius on the −z bearing
    o.push(polar('floor', Math.PI, 0, rw, CROSS_DOOR_GAP.width / 2, SECTOR.wall / 2 + 0.05, yr - P.slab, yr, true, true)) // the sill in the door gap
    for (let i = 1; i <= CR.risers; i++) {
      const ra = rw - SECTOR.wall / 2 - (i - 1) * CR.run
      o.push(polar('step', Math.PI, 0, ra - CR.run / 2, h, CR.run / 2, yr - P.slab, yr + i * rise, true, true))
    }
    const r0 = CR.stairTop
    const r1 = rw - SECTOR.wall / 2
    for (const s of [-1, 1]) o.push(polar(SKIN, Math.PI, s * (h + P.wall / 2), (r0 + r1) / 2, P.wall / 2, (r1 - r0) / 2, yr, y + rail, true)) // the flight's side guards
  }

  // ── The vestibule: the spawn room's dock door → 8 steps up west → the −z spoke's mouth (station x, z). ─────────
  const B = (kind: BoxKind, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, walk = false): SectorBox => ({
    kind,
    center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
    half: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2],
    collide: true,
    walkable: walk,
  })
  const y0 = deckFloorY(0)
  const rise = (y - y0) / V.risers
  const stairFoot = V.stairX
  const stairTop = stairFoot - V.risers * V.run
  o.push(B('floor', stairFoot, V.x1, y0 - P.slab, y0, V.z0, V.z1, true)) // the lower landing at the door
  for (let i = 1; i <= V.risers; i++) o.push(B('step', stairFoot - i * V.run, stairFoot - (i - 1) * V.run, y0 - P.slab, y0 + i * rise, V.z0, V.z1, true))
  const top = deckFloorY(1) - SECTOR.slab // deck 1's skirt above
  o.push(B(SKIN, V.x1, V.x1 + P.wall, y0, y + rail, V.z0 - P.wall, V.z1)) // east: the pit's guard, a rail over the open floor
  o.push(B(SKIN, h, V.x1 + P.wall, y0, top, V.z0 - P.wall, V.z0)) // south (the hull), beside the spoke's mouth
  // no handrail: a level bar over a rising flight was either buried in the treads or a solid ledge (review 2026-12-07)
  return o
}

/** The hidden collider across a collar's round hatch (the bore's square, floor to ceiling): nobody walks out into space. */
export function collarThreshold(th: number): SectorBox {
  const P = PASSAGE
  return { ...polar('wall', th, 0, P.collarFace + P.wall / 2, COLLAR_BORE_M, P.wall / 2, P.floorY, P.ceilY, true), hidden: true }
}

export const PASSAGE_BOXES: readonly SectorBox[] = buildPassageBoxes()

/** What he walks and collides with: the decks and the passages out to the docks and round the ring. */
export const WALK_BOXES: readonly SectorBox[] = [...SECTOR_BOXES, ...PASSAGE_BOXES]

/** A corridor-centre point at bearing θ, radius r, on the passages' floor. */
export const passagePoint = (th: number, r: number): [number, number, number] => [r * Math.sin(th), PASSAGE.floorY, r * Math.cos(th)]

/** The walk from the spawn room to dock 3's collar (the −z spoke, Q115's arrival spoke). */
export const DOCK_ROUTE: readonly Waypoint[] = [
  { p: [DOCK_DOOR_GAP.x, 0, SECTOR.spawnRoom.z0 + 3], label: 'spawn room, at the dock door' },
  { p: [DOCK_DOOR_GAP.x, 0, (VESTIBULE.z0 + VESTIBULE.z1) / 2], label: 'vestibule, lower landing' },
  { p: [VESTIBULE.stairX - VESTIBULE.risers * VESTIBULE.run - 0.8, PASSAGE.floorY, (VESTIBULE.z0 + VESTIBULE.z1) / 2], label: 'vestibule, top of the steps' },
  { p: passagePoint(Math.PI, PASSAGE.hull + 2), label: 'spoke, at the hull' },
  { p: passagePoint(Math.PI, PASSAGE.ring), label: 'ring junction' },
  { p: passagePoint(Math.PI, PASSAGE.hallIn + 2), label: 'transfer hall' },
  { p: passagePoint(Math.PI, PASSAGE.armEnd - 1), label: 'docking arm, end' },
  { p: passagePoint(Math.PI, PASSAGE.collarFace - 0.9), label: 'collar' },
]

/** From deck 1 in front of the reception lift's door, down by the lift (E), north through the cross door to the hub. */
export const LIFT_TO_HUB: readonly Waypoint[] = [
  { p: [0, deckFloorY(1), -62], label: 'lift car, deck 1' },
  // the car rides to deck 0 here (the walk presses E: `Lift.go`)
  { p: [0, deckFloorY(0), -62], label: 'lift car, deck 0' },
  { p: [0, deckFloorY(0), SECTOR.spawnRoom.z1 - 2], label: 'spawn room, at the cross door' },
  { p: [0, PASSAGE.floorY, -CROSS.stairTop + 1], label: 'cross, top of the steps' },
  { p: [0, PASSAGE.floorY, 0], label: 'cross, hub' },
]

/** From the hub out along a service arm and spoke to dock n's collar (bearing θ). */
export const hubToCollar = (th: number, label: string): Waypoint[] => [
  { p: passagePoint(th, PASSAGE.hull + 2), label: `${label}: spoke at the hull` },
  { p: passagePoint(th, PASSAGE.ring), label: `${label}: ring junction` },
  { p: passagePoint(th, PASSAGE.hallIn + 2), label: `${label}: transfer hall` },
  { p: passagePoint(th, PASSAGE.collarFace - 0.9), label: `${label}: collar` },
]

/**
 * The ring walked once round from the −z junction, eastward-bound through every segment's middle and corner, back to
 * the start (the loop closes). `from` = the segment to start at.
 */
export function ringLoop(from = DOCK_SEGMENTS[2]!): Waypoint[] {
  const pts: Waypoint[] = []
  const corner = PASSAGE.ring / Math.cos(SEG / 2)
  for (let i = 0; i <= PASSAGE.segments; i++) {
    const k = (from + i) % PASSAGE.segments
    pts.push({ p: passagePoint(segmentBearing(k), PASSAGE.ring), label: `ring segment ${k}` })
    if (i < PASSAGE.segments) pts.push({ p: passagePoint(segmentBearing(k) + SEG / 2, corner - 0.6), label: `ring corner ${k}/${(k + 1) % PASSAGE.segments}` })
  }
  return pts
}

/** From the ring into dock n's collar chamber (n = 1..4), or a bay's window, or a service spoke's hatch: for tests. */
export const legOut = (th: number, r: number, label: string): Waypoint[] => [
  { p: passagePoint(th, PASSAGE.ring), label: `${label}: ring` },
  { p: passagePoint(th, r), label },
]
