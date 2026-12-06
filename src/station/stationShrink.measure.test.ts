/**
 * Station shrink measure (plan `docs/plans/station-shrink.md`, owner 2026-12-05: "we want to think about shrinking the
 * station. We have way too much room interior"). Figures as code: per deck, the round hull's floor vs the square slab vs
 * what the rooms (pavilions), the core band (atrium, balcony, stairs), the lanes and the walker route actually use; how
 * much floor lies far from any of it (dead floor) and where the emptiest spot is (the outlier); the apothem each deck's
 * use needs; and the exterior's lengths.
 *
 * Plain maths on a 0.5 m grid, three- and Rapier-free; runs in the normal suite. The plan doc quotes the printed table;
 * the pinned figures below fail if the layout moves under the doc.
 *
 * Definitions (`[proposal]`, stated so the figures can be argued with):
 *  - floor: inside deck d's 16-gon hull (apothem `hullApothem(d)`), minus the slab's holes (atrium, stair wells, lift).
 *    Deck 0 has no hull: its floor is the spawn room + underdeck as built.
 *  - slab: the square ±`squareHalfAt(d)` minus the holes. Ring: floor outside the square (the skirts, the window ring).
 *  - used: a pavilion of the deck, the core band ±`balconyHalf` (hall / balcony / terrace round the atrium, the Zoo's
 *    stage), a lane, the stairs, or within 1.5 m of a leg of `SECTOR_ROUTE` on that deck.
 *  - dead floor: floor more than `DEAD_M` (8 m) from anything used (a street door and a 4 m street fit inside it).
 *  - reach: the largest facet projection (16-gon "radius") of a used cell; `need` = reach + the 4 m window corridor.
 */
import { describe, expect, it } from 'vitest'
import { CORE, DECK_DRUMS, RING, SIDES, STATION_BODY_M, hullApothem, outerApothem, vertexRadius } from '@/universe/stationShape'
import { LANES, N, PAVILION_SCALE, PRE_SHRINK, innerDoor, insidePavilion, overlapping, pavilionOf, pavilionsFrom, type Pavilion, type PavilionRow } from './pavilions'
import { CONNECTIONS, SECTOR, SECTOR_ROUTE, slabHoles, squareHalfAt, type Rect } from './sectorLayout'

const G = 0.5
const DEAD_M = 8
const CORRIDOR_M = 4
const ROUTE_HALF_M = 1.5

/** Area of a regular 16-gon with apothem a. */
export const polyArea = (a: number) => SIDES * a * a * Math.tan(Math.PI / SIDES)
/** The 16-gon "radius" of (x, z): the largest projection on a facet normal (inside apothem a ⟺ ≤ a). */
export function facetReach(x: number, z: number): number {
  let m = -Infinity
  for (let k = 0; k < SIDES; k++) {
    const b = (k * 2 * Math.PI) / SIDES
    m = Math.max(m, x * Math.sin(b) + z * Math.cos(b))
  }
  return m
}
const inRect = (r: Rect, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1
function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax
  const dz = bz - az
  const l2 = dx * dx + dz * dz
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0
  return Math.hypot(px - ax - t * dx, pz - az - t * dz)
}

export interface DeckInput {
  deck: number
  /** Hull apothem (−1: no hull, `floorRects` is the floor). */
  apothem: number
  squareHalf: number
  holes: Rect[]
  floorRects?: Rect[]
  pavilions: Pavilion[]
  /** Used rectangles other than pavilions and the route (core band, lanes, stairs, deck 0 rooms). */
  usedRects: Rect[]
  route: [number, number, number, number][]
}

export interface DeckMeasure {
  deck: number
  hull: number
  slab: number
  ring: number
  floor: number
  pavilions: number
  used: number
  dead: number
  /** Dead share of the floor, 0–1. */
  deadShare: number
  /** The floor cell farthest from anything used: its distance and where. */
  emptiest: { m: number; x: number; z: number }
  /** Largest 16-gon radius of a room cell (a pavilion, the core band, a lane, a deck 0 room; the route is left out: it
   *  walks the window corridor), and what sets it. */
  reach: number
  reachBy: string
  need: number
}

/** Measure one deck on the grid (an 8-neighbour chamfer distance from the used cells). */
export function measureDeck(inp: DeckInput): DeckMeasure {
  const R = inp.apothem > 0 ? Math.ceil(vertexRadius(inp.apothem)) + 1 : 80
  const n = Math.round((2 * R) / G)
  const at = (i: number) => -R + (i + 0.5) * G
  const floor = new Uint8Array(n * n)
  const used = new Uint8Array(n * n)
  let slab = 0
  let ring = 0
  let fl = 0
  let pav = 0
  let us = 0
  let reach = 0
  let reachBy = '—'
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = at(i)
      const z = at(j)
      const hole = inp.holes.some((h) => inRect(h, x, z))
      const inFloor = inp.apothem > 0 ? facetReach(x, z) <= inp.apothem && !hole : (inp.floorRects ?? []).some((r) => inRect(r, x, z))
      const inSq = Math.abs(x) <= inp.squareHalf && Math.abs(z) <= inp.squareHalf
      const p = inp.pavilions.find((q) => insidePavilion(q, x, z))
      const u = !!p || inp.usedRects.some((r) => inRect(r, x, z)) || inp.route.some(([ax, az, bx, bz]) => segDist(x, z, ax, az, bx, bz) <= ROUTE_HALF_M)
      const c = i * n + j
      if (inFloor) {
        floor[c] = 1
        fl++
        if (inSq) slab++
        else ring++
        if (p) pav++
      }
      if (u && (inFloor || hole)) {
        used[c] = 1
        if (inFloor) us++
        const room = !!p || inp.usedRects.some((r) => inRect(r, x, z))
        const r = room ? facetReach(x, z) : -1
        if (r > reach) {
          reach = r
          reachBy = p ? p.id : 'room/lane'
        }
      }
    }
  const INF = 1e9
  const d = new Float64Array(n * n).fill(INF)
  for (let c = 0; c < n * n; c++) if (used[c]) d[c] = 0
  const a = G
  const b = G * Math.SQRT2
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const c = i * n + j
      if (i > 0) d[c] = Math.min(d[c], d[c - n] + a)
      if (j > 0) d[c] = Math.min(d[c], d[c - 1] + a)
      if (i > 0 && j > 0) d[c] = Math.min(d[c], d[c - n - 1] + b)
      if (i > 0 && j < n - 1) d[c] = Math.min(d[c], d[c - n + 1] + b)
    }
  for (let i = n - 1; i >= 0; i--)
    for (let j = n - 1; j >= 0; j--) {
      const c = i * n + j
      if (i < n - 1) d[c] = Math.min(d[c], d[c + n] + a)
      if (j < n - 1) d[c] = Math.min(d[c], d[c + 1] + a)
      if (i < n - 1 && j < n - 1) d[c] = Math.min(d[c], d[c + n + 1] + b)
      if (i < n - 1 && j > 0) d[c] = Math.min(d[c], d[c + n - 1] + b)
    }
  let dead = 0
  let emptiest = { m: 0, x: 0, z: 0 }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const c = i * n + j
      if (!floor[c]) continue
      if (d[c] > DEAD_M) dead++
      if (d[c] > emptiest.m) emptiest = { m: d[c], x: at(i), z: at(j) }
    }
  const cell = G * G
  return {
    deck: inp.deck,
    hull: inp.apothem > 0 ? polyArea(inp.apothem) : fl * cell,
    slab: slab * cell,
    ring: ring * cell,
    floor: fl * cell,
    pavilions: pav * cell,
    used: us * cell,
    dead: dead * cell,
    deadShare: fl ? dead / fl : 0,
    emptiest,
    reach,
    reachBy,
    need: reach + CORRIDOR_M,
  }
}

/** A hull shape for `builtDeck`: apothem and square half per deck 1–3. */
export interface DeckShape {
  apothem: readonly [number, number, number]
  square: readonly [number, number, number]
}

/**
 * The station before the Q126 shrink (2026-12-05), which the plan doc's table measures: the 108 m wide drum under deck 1
 * with its ±75 m square, the deck 1 pavilions where they stood (`PRE_SHRINK`), and the route's two window-corridor
 * corners at (−73, ±73).
 */
export const BEFORE_SHAPE: DeckShape = { apothem: [108, 72, 72], square: [75, 50, 50] }
export const BEFORE_ROWS: readonly PavilionRow[] = N.map((r) => {
  const was = PRE_SHRINK[r[0]]
  return was && r[1] === 1 ? ([r[0], r[1], was[0], was[1], r[4], r[5], r[6]] as PavilionRow) : r
})
export const BEFORE_ROUTE: readonly { p: readonly [number, number, number] }[] = (() => {
  const i = SECTOR_ROUTE.findIndex((w) => w.label.startsWith('window corridor'))
  const rest = SECTOR_ROUTE.filter((w) => !w.label.startsWith('window corridor'))
  return [...rest.slice(0, i), { p: [-73, 6, -73] as const }, { p: [-73, 6, 73] as const }, ...rest.slice(i)]
})()

/** The built station's input for deck d (rows / scale default to the shipped `N`, `PAVILION_SCALE`; shape and route to the built ones). */
export function builtDeck(d: number, rows: readonly PavilionRow[] = N, scale = PAVILION_SCALE, shape?: DeckShape, route: readonly { p: readonly [number, number, number] }[] = SECTOR_ROUTE): DeckInput {
  const y = d * SECTOR.pitch
  const legs: [number, number, number, number][] = []
  for (let i = 1; i < route.length; i++) {
    const p = route[i - 1]!.p
    const q = route[i]!.p
    if (Math.abs(p[1] - y) < 0.5 && Math.abs(q[1] - y) < 0.5) legs.push([p[0], p[2], q[0], q[2]])
  }
  const bh = SECTOR.balconyHalf
  const usedRects: Rect[] = []
  if (d >= 1) usedRects.push({ x0: -bh, x1: bh, z0: -bh, z1: bh })
  for (const [ld, x0, x1, z0, z1] of LANES) if (ld === d) usedRects.push({ x0, x1, z0, z1 })
  for (const c of CONNECTIONS) if (c.deck === d || c.deck + 1 === d) usedRects.push({ x0: c.x0, x1: c.x1, z0: c.z0 - 0.5, z1: c.z1 })
  if (d === 0) usedRects.push(SECTOR.spawnRoom, SECTOR.underdeck)
  return {
    deck: d,
    apothem: d >= 1 && shape ? shape.apothem[d - 1]! : hullApothem(d),
    squareHalf: d >= 1 ? (shape ? shape.square[d - 1]! : squareHalfAt(d)) : 0,
    holes: d >= 1 ? slabHoles(d) : [],
    ...(d === 0 ? { floorRects: [SECTOR.spawnRoom, SECTOR.underdeck] } : {}),
    pavilions: pavilionsFrom(rows, scale).filter((p) => p.deck === d),
    usedRects,
    route: legs,
  }
}

/** The station before the shrink (the plan doc's table) and as built now, measured once (decks 0–3). */
export const BEFORE = [0, 1, 2, 3].map((d) => measureDeck(builtDeck(d, BEFORE_ROWS, 1, BEFORE_SHAPE, BEFORE_ROUTE)))
export const BUILT = [0, 1, 2, 3].map((d) => measureDeck(builtDeck(d)))

const r0 = (v: number) => Math.round(v)
const pct = (v: number) => `${Math.round(v * 100)} %`

describe('station shrink measure: known positives first', () => {
  it('the 16-gon area: polyArea agrees with a grid count of facetReach ≤ a (apothem 108)', () => {
    const a = 108
    let c = 0
    for (let x = -120; x < 120; x += 0.5) for (let z = -120; z < 120; z += 0.5) if (facetReach(x + 0.25, z + 0.25) <= a) c++
    expect(Math.abs(c * 0.25 - polyArea(a)) / polyArea(a)).toBeLessThan(0.005)
  })

  it('planted: one small room in a big empty hull reads as mostly dead floor, the emptiest spot far off', () => {
    const lone = pavilionsFrom([['lib', 1, 0, 0, 5, 'clear', 'planted']], 1)
    const m = measureDeck({ deck: 1, apothem: 60, squareHalf: 40, holes: [], pavilions: lone, usedRects: [], route: [] })
    expect(m.deadShare).toBeGreaterThan(0.9)
    expect(m.emptiest.m).toBeGreaterThan(50)
    expect(m.reachBy).toBe('lib')
    expect(m.reach).toBeLessThan(8)
  })

  it('planted negative control: a hull packed with rooms has no dead floor', () => {
    const rows: PavilionRow[] = []
    for (let x = -36; x <= 36; x += 12) for (let z = -36; z <= 36; z += 12) rows.push(['lib', 1, x, z, 7, 'clear', 'planted'])
    const m = measureDeck({ deck: 1, apothem: 40, squareHalf: 40, holes: [], pavilions: pavilionsFrom(rows, 1), usedRects: [], route: [] })
    expect(m.dead).toBe(0)
  })

  it('rows exercised: every pavilion of N lands on its deck once (none dropped by the filter)', () => {
    const per = [0, 1, 2, 3].map((d) => builtDeck(d).pavilions.length)
    expect(per.reduce((s, v) => s + v, 0)).toBe(N.length)
    expect(per[0]).toBe(0)
  })
})

describe('station shrink measure: before the shrink and as built', () => {
  it('prints the tables the plan doc quotes (before, then built)', () => {
    for (const [table, shape] of [[BEFORE, BEFORE_SHAPE], [BUILT, undefined]] as const) console.table(
      table.map((m) => ({
        deck: m.deck,
        'hull m²': r0(m.hull),
        'slab m²': r0(m.slab),
        'ring m²': r0(m.ring),
        'floor m²': r0(m.floor),
        'pavilions m²': r0(m.pavilions),
        'pav/floor': pct(m.pavilions / m.floor),
        'used m²': r0(m.used),
        'used/floor': pct(m.used / m.floor),
        'dead m²': r0(m.dead),
        'dead/floor': pct(m.deadShare),
        'emptiest m': +m.emptiest.m.toFixed(1),
        at: `(${m.emptiest.x}, ${m.emptiest.z})`,
        'reach m': +m.reach.toFixed(1),
        by: m.reachBy,
        'need m': +m.need.toFixed(1),
        'apothem m': m.deck >= 1 && shape ? shape.apothem[m.deck - 1] : hullApothem(m.deck),
      })),
    )
    const pav = (d: number) => builtDeck(d, BEFORE_ROWS).pavilions.map((p) => ({ id: p.id, r: p.r, 'reach m': +pavReach(p).toFixed(1) }))
    console.table([1, 2, 3].flatMap((d) => pav(d).map((p) => ({ deck: d, ...p }))).sort((a, b) => b['reach m'] - a['reach m']).slice(0, 8))
  })

  it('pavilions: the measured union sits under the sum of πr² (lenses) and above 80 % of it', () => {
    for (const d of [1, 2, 3]) {
      const sum = builtDeck(d, BEFORE_ROWS).pavilions.reduce((s, p) => s + Math.PI * p.rx * p.rz, 0)
      const m = BEFORE[d]!
      expect(m.pavilions).toBeLessThanOrEqual(sum * 1.02)
      expect(m.pavilions).toBeGreaterThan(sum * 0.8)
    }
  })
})

describe('station shrink measure: the exterior', () => {
  it('prints the lengths the options move', () => {
    console.table({
      'ring across m': 2 * RING.r,
      'ring outer across m': 2 * (RING.r + RING.module[2] / 2),
      'deck drums across m (cladding vertex)': DECK_DRUMS.map((d) => +(2 * vertexRadius(outerApothem(d.apothem))).toFixed(1)).join(' / '),
      'before: wide / narrow drum across m': [108, 72].map((a) => +(2 * vertexRadius(outerApothem(a))).toFixed(1)).join(' / '),
      'tower m': CORE.towerTop - CORE.towerBottom,
      'body m': STATION_BODY_M,
    })
    expect(STATION_BODY_M).toBe(418)
  })
})

// ─── The options' arithmetic (plan §3) ───────────────────────────────────────────────────────────────────────────────

/** A pavilion's 16-gon reach: the largest facet projection of its floor ellipse (72 points round it). */
export function pavReach(p: Pavilion): number {
  let m = -Infinity
  const c = Math.cos(p.rot)
  const s = Math.sin(p.rot)
  for (let i = 0; i < 72; i++) {
    const t = (i / 72) * 2 * Math.PI
    const u = p.rx * Math.cos(t)
    const v = p.rz * Math.sin(t)
    m = Math.max(m, facetReach(p.x + u * c - v * s, p.z + u * s + v * c))
  }
  return m
}

/** Overlapping pairs on one deck, as sorted 'a|b' keys. */
function overlapPairs(ps: Pavilion[]): Set<string> {
  const out = new Set<string>()
  for (const p of ps) for (const q of overlapping(p, ps)) out.add([p.id, q.id].sort().join('|'))
  return out
}

/** Pavilions whose floor ellipse enters the core band (±balconyHalf) or a lane of its deck (washroom risers excepted). */
function intrusions(ps: Pavilion[]): string[] {
  const bh = SECTOR.balconyHalf
  return ps
    .filter((p) => p.cls !== 'wash')
    .filter((p) => {
      const rects: Rect[] = [{ x0: -bh, x1: bh, z0: -bh, z1: bh }, ...LANES.filter((l) => l[0] === p.deck).map(([, x0, x1, z0, z1]) => ({ x0, x1, z0, z1 }))]
      for (let i = 0; i < 72; i++) {
        const t = (i / 72) * 2 * Math.PI
        const c = Math.cos(p.rot)
        const s = Math.sin(p.rot)
        const u = p.rx * Math.cos(t)
        const v = p.rz * Math.sin(t)
        const x = p.x + u * c - v * s
        const z = p.z + u * s + v * c
        if (rects.some((r) => inRect(r, x, z))) return true
      }
      return false
    })
    .map((p) => p.id)
}

/** Rows with deck-`d` centres scaled by `s` about the axis (radii kept: a room keeps its size, the streets shrink). */
export const scaleRows = (rows: readonly PavilionRow[], s: number, decks: readonly number[]): PavilionRow[] =>
  rows.map((r) => (decks.includes(r[1]) ? ([r[0], r[1], r[2] * s, r[3] * s, r[4], r[5], r[6]] as PavilionRow) : r))

/**
 * Rows with the deck-`d` pavilions that reach past `limit` brought in toward the axis (0.25 m steps) until none does.
 * A cluster (pavilions joined by an inner door: cinema + bar, music room + life support, the lounge and its two sides)
 * moves as one rigid piece along its centroid's direction, so its shared walls, lenses and furnished rooms keep their
 * shape (a first cut pulled each pavilion alone: the bar sank into the cinema, which lost 12 of its 60 seats, and the
 * music room lost its drum). `keep` ids and their clusters stay put (the arrival column: the reception over the lift).
 */
export function pullIn(rows: readonly PavilionRow[], d: number, limit: number, keep: readonly string[] = []): { rows: PavilionRow[]; moved: string[] } {
  const ps = pavilionsFrom(rows)
  const on = ps.filter((p) => p.deck === d)
  const root = new Map(on.map((p) => [p.id, p.id]))
  const find = (id: string): string => (root.get(id) === id ? id : find(root.get(id)!))
  for (const p of on) for (const q of overlapping(p, ps)) if (innerDoor(p.id, q.id)) root.set(find(p.id), find(q.id))
  const groups = new Map<string, Pavilion[]>()
  for (const p of on) groups.set(find(p.id), [...(groups.get(find(p.id)) ?? []), p])
  const shift = new Map<string, [number, number]>()
  for (const g of groups.values()) {
    if (g.some((p) => keep.includes(p.id)) || g.every((p) => pavReach(p) <= limit)) continue
    const cx = g.reduce((s, p) => s + p.x, 0) / g.length
    const cz = g.reduce((s, p) => s + p.z, 0) / g.length
    const l = Math.hypot(cx, cz)
    const [ux, uz] = [cx / l, cz / l]
    const at = (t: number) => g.map((p) => pavilionOf([p.id, p.deck, p.x - t * ux, p.z - t * uz, p.r, p.cls, p.label], p.index))
    let t = 0
    while (at(t).some((p) => pavReach(p) > limit)) t += 0.25
    for (const p of g) shift.set(p.id, [-t * ux, -t * uz])
  }
  const moved: string[] = []
  const out = rows.map((r) => {
    const s = shift.get(r[0])
    if (r[1] !== d || !s) return r
    moved.push(r[0])
    return [r[0], r[1], r[2] + s[0], r[3] + s[1], r[4], r[5], r[6]] as PavilionRow
  })
  return { rows: out, moved }
}

export interface OptionInput {
  id: string
  /** Hull apothem per deck 1–3. */
  apothem: [number, number, number]
  rows: readonly PavilionRow[]
  /** Plan scale of the route and the deck 0 rooms (1 = in place). */
  planScale: number
  /** Exterior: ring radius, tower length. */
  ringR: number
  towerM: number
  /** Spire tip to cap (Q117's wings are 2 of these). */
  bodyM: number
  moved: string[]
}

const sqFit = (a: number) => Math.floor((a / Math.SQRT2) * 2) / 2 // the largest square half whose corners stay inside

export function measureOption(o: OptionInput) {
  const decks = [1, 2, 3].map((d) => {
    const base = builtDeck(d, o.rows, 1, BEFORE_SHAPE, BEFORE_ROUTE)
    const s = o.planScale
    const inp: DeckInput = {
      ...base,
      apothem: o.apothem[d - 1]!,
      squareHalf: Math.min(BEFORE_SHAPE.square[d - 1]!, sqFit(o.apothem[d - 1]!)),
      route: base.route.map(([a, b, c, e]) => [a * s, b * s, c * s, e * s]),
    }
    return { m: measureDeck(inp), ps: inp.pavilions }
  })
  const builtPairs = [1, 2, 3].map((d) => overlapPairs(builtDeck(d, BEFORE_ROWS).pavilions))
  const builtIntr = new Set([1, 2, 3].flatMap((d) => intrusions(builtDeck(d, BEFORE_ROWS).pavilions)))
  const newOverlaps = decks.flatMap(({ ps }, i) => [...overlapPairs(ps)].filter((k) => !builtPairs[i]!.has(k)))
  const newIntrusions = decks.flatMap(({ ps }) => intrusions(ps)).filter((id) => !builtIntr.has(id))
  const tooFar = decks.flatMap(({ ps, m }, i) => ps.filter((p) => pavReach(p) > o.apothem[i]! - 1).map((p) => `${p.id}@${m.deck}`))
  // Deck 0 sits in the lowest drum (deck 1's): its rooms' far corners vs that apothem.
  const s = o.planScale
  const d0 = Math.max(...[SECTOR.spawnRoom, SECTOR.underdeck].flatMap((r) => [facetReach(r.x0 * s, r.z0 * s), facetReach(r.x1 * s, r.z0 * s)]))
  const floor = decks.reduce((t, { m }) => t + m.floor, 0)
  return {
    id: o.id,
    apothems: o.apothem.join(' / '),
    'floor m² (decks 1–3)': Math.round(floor),
    'dead/floor 1·2·3': decks.map(({ m }) => pct(m.deadShare)).join(' · '),
    'ledge (wider drum under a deck)': o.apothem[0] > o.apothem[1] ? 'yes' : 'no',
    moved: o.moved.length,
    'new overlaps': newOverlaps.join(' ') || '—',
    'new core/lane intrusions': newIntrusions.join(' ') || '—',
    'reach > hull−1': tooFar.join(' ') || '—',
    'deck 0 reach m': +d0.toFixed(1),
    'ring across m': 2 * o.ringR,
    'tower m': o.towerM,
    'body m': o.bodyM,
    _floor: floor,
  }
}

export const OPTION_INPUTS: OptionInput[] = (() => {
  const built: OptionInput = { id: 'before', apothem: [108, 72, 72], rows: BEFORE_ROWS, planScale: 1, ringR: RING.r, towerM: CORE.towerTop - CORE.towerBottom, bodyM: STATION_BODY_M, moved: [] }
  const s = 0.75
  const a: OptionInput = { id: 'A uniform ×0.75', apothem: [108 * s, 72 * s, 72 * s], rows: scaleRows(BEFORE_ROWS, s, [1, 2, 3]), planScale: s, ringR: RING.r * s, towerM: (CORE.towerTop - CORE.towerBottom) * s, bodyM: STATION_BODY_M * s, moved: N.map((r) => r[0]) }
  const pb = pullIn(BEFORE_ROWS, 1, 72 - CORRIDOR_M, ['rec', 'seat'])
  const b: OptionInput = { id: 'B one drum 72', apothem: [72, 72, 72], rows: pb.rows, planScale: 1, ringR: RING.r, towerM: built.towerM, bodyM: STATION_BODY_M, moved: pb.moved }
  const need = [1, 2, 3].map((d) => Math.ceil(BEFORE[d]!.need))
  const c23 = Math.max(need[1]!, need[2]!)
  const c: OptionInput = { id: 'C trim to use', apothem: [need[0]!, c23, c23], rows: BEFORE_ROWS, planScale: 1, ringR: RING.r, towerM: built.towerM, bodyM: STATION_BODY_M, moved: [] }
  return [built, a, b, c]
})()

describe('station shrink measure: the options', () => {
  const rows = OPTION_INPUTS.map(measureOption)

  it('prints the options table the plan doc quotes', () => {
    console.table(rows.map(({ _floor, ...r }) => r))
    console.table(OPTION_INPUTS.map((o) => ({ id: o.id, moved: o.moved.join(' ') })))
  })

  it('the before row reproduces the before measure (the option path is the same arithmetic)', () => {
    expect(Math.round(rows[0]!._floor)).toBe(Math.round(BEFORE[1]!.floor + BEFORE[2]!.floor + BEFORE[3]!.floor))
    expect(rows[0]!['new overlaps']).toBe('—')
    expect(rows[0]!['reach > hull−1']).toBe('—')
  })

  it('B and C leave decks 2–3 alone or only trim them; B removes the ledge, C keeps it', () => {
    expect(rows[2]!['ledge (wider drum under a deck)']).toBe('no')
    expect(rows[3]!['ledge (wider drum under a deck)']).toBe('yes')
  })
})

describe('station shrink measure: as built (Q126 B, one drum 72 m)', () => {
  it('the shipped N is option B\'s pull-in (each moved pavilion within 0.15 m of it), every deck 1 room inside 68 m', () => {
    const b = OPTION_INPUTS[2]!
    for (const id of b.moved) {
      const want = b.rows.find((r) => r[0] === id)!
      const got = N.find((r) => r[0] === id)!
      expect(Math.hypot(got[2] - want[2], got[3] - want[3]), id).toBeLessThanOrEqual(0.15)
    }
    expect(Object.keys(PRE_SHRINK).sort()).toEqual([...b.moved].sort())
    for (const p of builtDeck(1).pavilions.filter((q) => !['rec', 'seat'].includes(q.id))) expect(pavReach(p), p.id).toBeLessThanOrEqual(68.1)
  })

  it('no overlap gained or lost on any deck (inner doors, shared walls and lenses as before)', () => {
    for (const d of [1, 2, 3]) expect([...overlapPairs(builtDeck(d).pavilions)].sort(), `deck ${d}`).toEqual([...overlapPairs(builtDeck(d, BEFORE_ROWS).pavilions)].sort())
  })

  it('deck 1 shrank: one 72 m drum, its floor and its dead share down (figures for the doc)', () => {
    console.table([1, 2, 3].map((d) => ({ deck: d, 'floor before': r0(BEFORE[d]!.floor), 'floor now': r0(BUILT[d]!.floor), 'dead before': pct(BEFORE[d]!.deadShare), 'dead now': pct(BUILT[d]!.deadShare) })))
    expect(DECK_DRUMS.length).toBe(1)
    expect(BUILT[1]!.floor).toBeLessThan(BEFORE[1]!.floor * 0.45)
    expect(BUILT[1]!.deadShare).toBeLessThan(0.35)
    expect(BUILT[2]!.floor).toBeCloseTo(BEFORE[2]!.floor, 0)
  })
})

describe('station shrink measure: the figures the plan doc quotes (pinned; ±1 %)', () => {
  const near = (v: number, want: number) => expect(Math.abs(v - want)).toBeLessThanOrEqual(Math.max(0.5, Math.abs(want) * 0.01))
  it('before the shrink', () => {
    near(BEFORE[1]!.floor, 37107)
    near(BEFORE[1]!.deadShare * 100, 59)
    near(BEFORE[1]!.reach, 86.3)
    expect(BEFORE[1]!.reachBy).toBe('cine')
    near(BEFORE[2]!.need, 57.7)
    near(BEFORE[3]!.need, 62.7)
  })
  it('options', () => {
    const rows = OPTION_INPUTS.map(measureOption)
    near(rows[0]!._floor, 68835)
    near(rows[1]!._floor, 38171)
    near(rows[2]!._floor, 48206)
    near(rows[3]!._floor, 50371)
    expect(OPTION_INPUTS[2]!.moved).toEqual(['guard', 'cine', 'bar', 'obs', 'obsw', 'obse', 'work', 'life'])
    near(rows[2]!['deck 0 reach m'], 70.2)
  })
})
