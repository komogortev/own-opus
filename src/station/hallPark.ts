/**
 * The hall park on deck 1 (interior round 2, owner playthrough notes 2026-12-05: the trees are "very primitive"; "add
 * grass and more realistic trees, which can be taller, they are in the gap after all"; a small church and a summer
 * estrade). The park is the hall's everyday skin (`venueDressings.ts` `street`): it shows while no episode dresses the
 * hall, and gives way to the Zoo's walls, the Reception's tables and the Concert's stage like the garden did (Q161).
 *
 * Art style: primitives + toon + instancing (owner 2026-11-30). Everything is a coloured box in the street dressing's
 * one instanced mesh; a tree is a tapered trunk and a crown of overlapping turned boxes in three greens, so it reads
 * as a mass of leaves, not a cube on a stick. Trees under the atrium void (|x|, |z| ≤ `VOID_TREE_HALF`) grow up to
 * 13 m, through the gap between the balconies; outside it they stay under the deck 2 slab (5.6 m clear).
 *
 * The chapel and the bandstand stand in the hall's two free corners, clear of every aisle and stair (`clearOfAisles`):
 * the chapel west of the fountain, north of the west stairs, its door facing the park; the bandstand north-east, its
 * steps facing the fountain. Walls, platform, posts and trunks collide (and close their cells on the NPC grid, like
 * every worn dressing's colliding box, `navDressings.ts`); leaves, grass, roofs and trim do not. Every size and colour
 * is `[proposal]`.
 */
import { SECTOR, deckFloorY } from './sectorLayout'
import { paint } from '@/render/palette'
import type { DressingBox } from './venueDressings'

const Y1 = deckFloorY(1)
/** Clear height over deck 1 outside the atrium void (to the deck 2 slab's underside), m. */
export const HALL_CLEAR = SECTOR.pitch - SECTOR.slab
/** Trees whose trunk stands within this of the centre grow tall into the atrium void. */
export const VOID_TREE_HALF = SECTOR.atriumHalf - 2.5

const box = (color: number, x: number, z: number, w: number, d: number, y: number, h: number, collide: boolean, extra: Partial<DressingBox> = {}): DressingBox => ({
  kind: 'prop',
  center: [x, y + h / 2, z],
  half: [w / 2, h / 2, d / 2],
  collide,
  walkable: false,
  color,
  ...extra,
})

/** A deterministic 0..1 hash of a position (so the park is the same every load). */
export function hash01(x: number, z: number, k = 0): number {
  const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453
  return s - Math.floor(s)
}

// ─── Trees ──────────────────────────────────────────────────────────────────

export interface ParkTree {
  x: number
  z: number
  /** Total height, m. */
  h: number
  form: 'broadleaf' | 'conifer'
}

/** The tree at (x, z): tall in the void, under the slab elsewhere; a conifer about one time in three. */
export function treeAt(x: number, z: number): ParkTree {
  const inVoid = Math.abs(x) <= VOID_TREE_HALF && Math.abs(z) <= VOID_TREE_HALF
  const r = hash01(x, z)
  const h = inVoid ? 9 + 4 * r : HALL_CLEAR - 0.5 - 0.6 * r
  return { x, z, h: +h.toFixed(2), form: hash01(x, z, 3) < 0.34 ? 'conifer' : 'broadleaf' }
}

/** A tree's boxes: a trunk in three tapering turned segments (the lowest collides) and its crown. */
export function treeBoxes(t: ParkTree): DressingBox[] {
  const { x, z, h } = t
  const out: DressingBox[] = []
  const bark = paint('street.trunk')
  const barkB = paint('park.barkB')
  const trunkH = t.form === 'conifer' ? h * 0.32 : h * 0.45
  const base = Math.min(0.55, 0.22 + h * 0.03)
  const seg = 3
  for (let i = 0; i < seg; i++) {
    const w = base * (1 - i * 0.22)
    out.push(box(i % 2 ? barkB : bark, x, z, w, w, Y1 + (i * trunkH) / seg, trunkH / seg + 0.05, i === 0, { rotY: hash01(x, z, i) * 1.5 }))
  }
  // The root flare: a low wide plinth of bark where the trunk meets the grass.
  out.push(box(barkB, x, z, base * 1.7, base * 1.7, Y1, 0.18, false, { rotY: Math.PI / 4 }))
  const greens = [paint('street.canopy'), paint('street.canopyB'), paint('park.leafC')]
  // A tall tree's crown stays inside the atrium opening (its turned boxes' corners included), clear of the balconies.
  // Every crown stays over the hall (the volume ends at the balcony band's edge, |x|, |z| = 20).
  const m = Math.max(Math.abs(x), Math.abs(z))
  const room = m <= VOID_TREE_HALF ? SECTOR.atriumHalf - 0.3 - m : SECTOR.balconyHalf - 0.3 - m
  if (t.form === 'conifer') {
    // Tiers of two crossed boxes (an eight-pointed star in plan), narrowing to the tip.
    const tiers = Math.max(4, Math.round((h - trunkH) / 1.1))
    const crownBase = Math.max(trunkH * 0.6, 2.3) // over his head: the foliage does not collide
    const crownH = h - crownBase
    const r0 = Math.min(2.4, 0.9 + h * 0.13, room / Math.SQRT2)
    for (let i = 0; i < tiers; i++) {
      const f = i / tiers
      const w = 2 * r0 * (1 - f * 0.85)
      const y = Y1 + crownBase + f * crownH
      const th = (crownH / tiers) * 1.25
      const c = greens[i % 2]
      out.push(box(c, x, z, w, w, y, th, false, { rotY: f * 0.6 }))
      out.push(box(c, x, z, w * 0.82, w * 0.82, y + th * 0.25, th * 0.8, false, { rotY: f * 0.6 + Math.PI / 4 }))
    }
    out.push(box(greens[2], x, z, 0.35, 0.35, Y1 + h - 0.6, 0.6, false))
    return out
  }
  // Broadleaf: two branches (turned boxes about X, leaning out north and south) and a rounded crown: a main ellipsoid
  // and three lobes, each a stack of layers whose width follows a sphere's profile, every layer two crossed boxes (an
  // octagon in plan). Darker leaves underneath, lighter on top, so the toon ramp reads a volume, not a cube.
  const crownY = Y1 + trunkH
  const crownH = h - trunkH
  const R = Math.min(3.6, 1.3 + h * 0.22, room / 1.15)
  for (const s of [-1, 1]) {
    const len = R * 0.7
    out.push(box(barkB, x, z + s * len * 0.3, 0.16, 0.16, 0, 0, false, { center: [x, crownY + 0.4, z + s * len * 0.3], half: [0.08, 0.08, len / 2], rotX: s * 0.5 }))
  }
  const blob = (bx: number, bz: number, cy: number, rx: number, ry: number, layers: number, turn: number) => {
    for (let i = 0; i < layers; i++) {
      const u = -1 + (2 * (i + 0.5)) / layers // −1 bottom .. 1 top
      const w = 2 * rx * Math.sqrt(Math.max(0.12, 1 - u * u))
      const th = (2 * ry) / layers + 0.04
      const y = Math.max(cy + u * ry - th / 2, Y1 + 2.25) // the lowest leaves over his head
      const c = u < -0.3 ? greens[2] : u > 0.35 ? greens[1] : greens[0]
      out.push(box(c, bx, bz, w, w, y, th, false, { rotY: turn + i * 0.21 }))
      out.push(box(c, bx, bz, w * 0.92, w * 0.92, y + th * 0.1, th * 0.8, false, { rotY: turn + i * 0.21 + Math.PI / 4 }))
    }
  }
  const ry = crownH * 0.42
  blob(x, z, crownY + crownH * 0.52, R * 0.8, ry, 6, hash01(x, z, 9))
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + hash01(x, z, 10 + k) * 1.2
    const off = R * 0.45
    blob(x + Math.cos(a) * off, z + Math.sin(a) * off, crownY + crownH * (0.32 + 0.22 * hash01(x, z, 20 + k)), R * 0.52, ry * 0.6, 3, a)
  }
  return out
}

// ─── Grass ──────────────────────────────────────────────────────────────────

/** Tufts of four thin blades on the turf tiles: about two tiles in three carry one, jittered off the tile's centre. */
export function grassTufts(tiles: readonly [number, number][], skip: (x: number, z: number) => boolean): DressingBox[] {
  const out: DressingBox[] = []
  const blade = [paint('park.grassA'), paint('park.grassB'), paint('park.grassC')]
  for (const [tx, tz] of tiles) {
    if (hash01(tx, tz, 5) > 0.66) continue
    const x = tx + (hash01(tx, tz, 6) - 0.5) * 0.6
    const z = tz + (hash01(tx, tz, 7) - 0.5) * 0.6
    if (skip(x, z)) continue
    for (let k = 0; k < 4; k++) {
      // Thin blades, two leaning (turned about X) and two turned about Y, so a tuft reads as grass, not a block.
      const h = 0.28 + 0.24 * hash01(tx, tz, 8 + k)
      const bx = x + (k - 1.5) * 0.05
      const bz = z + (((k * 7) % 3) - 1) * 0.04
      const lean = k < 2 ? (k ? 0.3 : -0.3) : 0
      out.push(box(blade[k % 3], bx, bz, 0.035, lean ? 0.03 : 0.09, 0, 0, false, lean ? { center: [bx, Y1 + h / 2, bz + lean * h * 0.5], half: [0.04, h / 2, 0.015], rotX: lean } : { center: [bx, Y1 + h / 2, bz], half: [0.0175, h / 2, 0.045], rotY: hash01(tx, tz, 11 + k) * Math.PI }))
    }
    // Now and then a flower in the tuft.
    if (hash01(tx, tz, 14) < 0.12) out.push(box(paint(hash01(tx, tz, 15) < 0.5 ? 'park.flowerA' : 'park.flowerB'), x, z + 0.06, 0.09, 0.09, Y1 + 0.24, 0.07, false))
  }
  return out
}

// ─── The chapel ─────────────────────────────────────────────────────────────

/**
 * The small chapel (Q161): 6 × 5 m, white walls 3.2 m, a pitched roof to 4.5 m and a bell turret to 5.5 m (under the
 * deck 2 slab at 5.6 m clear). Its door is in the east wall, facing the park; inside an altar and two pews.
 */
export const CHAPEL = { x0: -19.5, x1: -13.5, z0: 5.5, z1: 10.5, wall: 3.2, ridge: 4.5, door: { z: 8, w: 1.6, h: 2.5 } }

export function chapelBoxes(): DressingBox[] {
  const c = CHAPEL
  const t = 0.25
  const out: DressingBox[] = []
  const wallC = paint('park.chapelWall')
  const roofC = paint('park.chapelRoof')
  const trim = paint('park.chapelTrim')
  const cx = (c.x0 + c.x1) / 2
  const cz = (c.z0 + c.z1) / 2
  const lenX = c.x1 - c.x0
  const lenZ = c.z1 - c.z0
  // Walls: south, north, west; east with the door gap and a lintel.
  out.push(box(wallC, cx, c.z0 + t / 2, lenX, t, Y1, c.wall, true))
  out.push(box(wallC, cx, c.z1 - t / 2, lenX, t, Y1, c.wall, true))
  out.push(box(wallC, c.x0 + t / 2, cz, t, lenZ, Y1, c.wall, true))
  const d = c.door
  const southLen = d.z - d.w / 2 - c.z0
  const northLen = c.z1 - (d.z + d.w / 2)
  out.push(box(wallC, c.x1 - t / 2, c.z0 + southLen / 2, t, southLen, Y1, c.wall, true))
  out.push(box(wallC, c.x1 - t / 2, c.z1 - northLen / 2, t, northLen, Y1, c.wall, true))
  out.push(box(wallC, c.x1 - t / 2, d.z, t, d.w, Y1 + d.h, c.wall - d.h, true))
  // The door's arch: three stepped trim boxes over the opening, and a plinth along the foot of every wall.
  for (let i = 0; i < 3; i++) out.push(box(trim, c.x1 + 0.02, d.z, 0.12, d.w + 0.3 - i * 0.45, Y1 + d.h + i * 0.18, 0.18, false))
  out.push(box(trim, cx, cz, lenX + 0.12, lenZ + 0.12, Y1, 0.3, false))
  // The gable ends: stepped boxes filling the triangle under the roof, west and east.
  const rise = c.ridge - c.wall
  for (const x of [c.x0 + t / 2, c.x1 - t / 2])
    for (let i = 0; i < 4; i++) out.push(box(wallC, x, cz, t, lenZ * (1 - (i + 1) / 4) + 0.1, Y1 + c.wall + (i * rise) / 4, rise / 4 + 0.02, false))
  // The roof: two slabs sloping down from the ridge (along x) to the eaves, 0.35 m over the walls.
  const run = lenZ / 2 + 0.35
  const th = Math.atan2(rise, lenZ / 2)
  const L = run / Math.cos(th)
  for (const s of [-1, 1]) {
    const mz = cz + s * (run / 2)
    const my = Y1 + c.ridge - (run / 2) * Math.tan(th) + 0.08
    out.push(box(roofC, cx, mz, lenX + 0.7, L, 0, 0.14, false, { center: [cx, my, mz], half: [(lenX + 0.7) / 2, 0.07, L / 2], rotX: s * th }))
  }
  out.push(box(trim, cx, cz, lenX + 0.8, 0.16, Y1 + c.ridge, 0.12, false)) // the ridge
  // The bell turret on the west end of the ridge, a cap and a cross.
  const tx = c.x0 + 1.0
  out.push(box(wallC, tx, cz, 0.9, 0.9, Y1 + c.ridge - 0.3, 0.75, false))
  out.push(box(paint('park.bell'), tx, cz, 0.36, 0.36, Y1 + c.ridge + 0.05, 0.3, false))
  out.push(box(roofC, tx, cz, 1.05, 1.05, Y1 + c.ridge + 0.45, 0.1, false, { rotY: Math.PI / 4 }))
  out.push(box(trim, tx, cz, 0.06, 0.06, Y1 + c.ridge + 0.55, 0.45, false))
  out.push(box(trim, tx, cz, 0.06, 0.28, Y1 + c.ridge + 0.8, 0.06, false))
  // Stained-glass windows: lit panes proud of the north and south walls, two a side; a round one over the door.
  for (const s of [-1, 1])
    for (const fx of [0.33, 0.67]) out.push(box(paint(fx < 0.5 ? 'park.glassA' : 'park.glassB'), c.x0 + fx * lenX, s < 0 ? c.z0 - 0.02 : c.z1 + 0.02, 0.7, 0.06, Y1 + 1.2, 1.5, false))
  out.push(box(paint('park.glassA'), c.x1 + 0.03, d.z, 0.06, 0.7, Y1 + d.h + 0.7, 0.5, false, { rotY: 0 }))
  // Inside: the altar at the west wall, a candle on each end, two pews facing it.
  out.push(box(trim, c.x0 + 0.8, cz, 0.7, 1.6, Y1, 1.0, true))
  for (const s of [-1, 1]) out.push(box(paint('street.lamp'), c.x0 + 0.8, cz + s * 0.6, 0.06, 0.06, Y1 + 1.0, 0.25, false))
  for (const px of [cx - 0.3, cx + 1.3]) for (const s of [-1, 1]) out.push(box(paint('street.bench'), px, cz + s * 1.15, 0.5, 1.5, Y1, 0.45, true))
  return out
}

// ─── The bandstand (the summer estrade) ─────────────────────────────────────

/**
 * The bandstand (Q161): an octagonal platform 0.8 m high, 3.6 m across the flats each way from its centre, eight white
 * posts carrying a tiered roof to 6.2 m (it stands mostly under the atrium void), a low rail between the posts but on
 * the side of its three steps, which face the fountain.
 */
export const BANDSTAND = { x: 7.5, z: 9.5, r: 3.6, deck: 0.8, posts: 3.5, roof: 6.2 }

export function bandstandBoxes(): DressingBox[] {
  const b = BANDSTAND
  const out: DressingBox[] = []
  const stone = paint('street.stone')
  const white = paint('park.post')
  const roofC = paint('park.bandRoof')
  const roofB = paint('park.bandRoofB')
  const side = 2 * b.r * Math.tan(Math.PI / 8)
  // The platform: an octagon as two crossed squares (the union is the octagon), on a darker plinth course.
  for (const rot of [0, Math.PI / 4]) {
    out.push(box(stone, b.x, b.z, 2 * b.r, 2 * b.r, Y1, b.deck, true, { rotY: rot }))
    out.push(box(paint('park.boards'), b.x, b.z, 2 * b.r - 0.15, 2 * b.r - 0.15, Y1 + b.deck, 0.04, false, { rotY: rot }))
  }
  // Steps toward the fountain (south-west, the −x −z diagonal): three treads, 0.27 m each.
  const ux = -Math.SQRT1_2
  const uz = -Math.SQRT1_2
  for (let i = 0; i < 3; i++) {
    const dist = b.r + 0.2 + (2 - i) * 0.34
    out.push(box(stone, b.x + ux * dist, b.z + uz * dist, side * 0.9, 0.36, Y1, (i + 1) * (b.deck / 3), true, { rotY: Math.PI / 4 }))
  }
  // Posts on the eight corners, the rail between them (but on the steps' side), a lamp under the roof's rim.
  const pr = b.r / Math.cos(Math.PI / 8) - 0.25
  const top = Y1 + b.deck + b.posts
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 4
    out.push(box(white, b.x + Math.cos(a) * pr, b.z + Math.sin(a) * pr, 0.2, 0.2, Y1 + b.deck, b.posts, true))
    const m = (i * Math.PI) / 4 + Math.PI / 4 // the side between post i and i+1
    const mx = Math.cos(m)
    const mz = Math.sin(m)
    if (mx * ux + mz * uz > 0.9) continue // the steps' side stays open
    out.push(box(white, b.x + mx * (b.r - 0.25), b.z + mz * (b.r - 0.25), side * 0.92, 0.07, Y1 + b.deck + 0.85, 0.08, true, { rotY: -m + Math.PI / 2 }))
    out.push(box(white, b.x + mx * (b.r - 0.25), b.z + mz * (b.r - 0.25), side * 0.92, 0.05, Y1 + b.deck + 0.1, 0.06, false, { rotY: -m + Math.PI / 2 }))
  }
  // The roof: an eave band, then four tiers narrowing to a lantern and a finial, alternating two colours.
  out.push(box(white, b.x, b.z, 2 * b.r + 0.5, 2 * b.r + 0.5, top, 0.25, false, { rotY: Math.PI / 8 }))
  const tiers = 4
  const span = b.roof - (b.deck + b.posts) - 0.9
  for (let i = 0; i < tiers; i++) {
    const w = (2 * b.r + 0.9) * (1 - i / (tiers + 0.6))
    const y = top + 0.25 + (i * span) / tiers
    const c = i % 2 ? roofB : roofC
    out.push(box(c, b.x, b.z, w, w, y, span / tiers + 0.02, false, { rotY: Math.PI / 8 }))
    out.push(box(c, b.x, b.z, w, w, y, span / tiers + 0.02, false, { rotY: Math.PI / 8 + Math.PI / 4 }))
  }
  out.push(box(white, b.x, b.z, 0.5, 0.5, top + 0.25 + span, 0.4, false))
  out.push(box(paint('park.bell'), b.x, b.z, 0.1, 0.1, top + 0.65 + span, 0.25, false))
  out.push(box(paint('street.lamp'), b.x, b.z, 0.5, 0.5, top - 0.2, 0.18, false)) // the lamp under the roof
  return out
}

/** Footprints the park's grid props keep away from (x, z, radius). */
export const PARK_KEEPOUT: readonly { x: number; z: number; r: number }[] = [
  { x: BANDSTAND.x, z: BANDSTAND.z, r: BANDSTAND.r + 1.8 },
  { x: (CHAPEL.x0 + CHAPEL.x1) / 2, z: (CHAPEL.z0 + CHAPEL.z1) / 2, r: 4.6 },
]

export const inParkKeepout = (x: number, z: number, r = 0) => PARK_KEEPOUT.some((k) => Math.hypot(x - k.x, z - k.z) < k.r + r)

/**
 * Extra trees besides the grid's (candidates: the street keeps those clear of the aisles, the fountain, the stands, the
 * buildings and each other). Those within `VOID_TREE_HALF` grow tall into the void.
 */
export const EXTRA_TREES: readonly [number, number][] = [
  [-9, 9], [9, -4], [-3, -7], [3, 9], [-9.5, -6], [9.5, 2], [4, -7.5], [-9.5, 1.5], [0, 9.5], [9, -8.5], [-3.5, 9.5], [6, 0.5], [2.5, -3],
  [17, 9], [17, 17], [11, 17.5], [-17, 17], [-11, 17.5], [17.5, -17], [12, -16], [-12, -16], [13, 4], // none on the stair feet's approach (z −9..−14): the visitors' way
]
