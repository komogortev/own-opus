/**
 * NPC navigation on one deck: a 1 m occupancy grid rasterised from the sector boxes (no ray casts),
 * A* over it, and string-pulling to a few straight legs. Each cell also carries the logical volume
 * it lies in (`venues.ts`), so a path can be restricted to the volumes a pawn may enter: a visitor's
 * path never crosses a cell of a private room, whatever the doors allow.
 *
 * A cell is OPEN when a walkable box's top is at the deck's floor height under its centre and no
 * colliding box occupies the body band (0.3–1.9 m above the floor) within `inflate` of it (capsule
 * radius + margin). Stair treads are obstacles on the grid: deck changes are explicit portal legs
 * (`routes.ts`). The lift shaft is excluded on both decks (the lift leg handles it); the public elevator's shaft on
 * decks 1–3 (his ride only, Q160).
 */
import { HULL_REACH } from '@/universe/stationShape'
import { CONNECTIONS, SECTOR, boxFootprint, boxPlanDistance, deckFloorY, squareHalfAt, type Rect, type SectorBox } from '../sectorLayout'
import type { LogicalVolume } from '../venues'
import { ELEVATOR } from '../elevatorShaft'

export const CELL = 1
/** Lateral clearance a straight leg keeps on both sides, m (capsule 0.35 + margin). */
const CLEAR_SIDE = 0.45
/** The body band above a deck's floor, m: a colliding box that reaches into it closes cells. */
export const BODY_BAND: readonly [number, number] = [0.3, 1.9]

export interface NavDeck {
  deck: number
  y: number
  x0: number
  z0: number
  nx: number
  nz: number
  /** 1 = open. */
  open: Uint8Array
  /** Index into `volumes` of the most specific (smallest) volume over the cell, −1 none. */
  vol: Int16Array
}

export interface NavOptions {
  /** Obstacle inflation, m (capsule radius 0.35 + margin). */
  inflate: number
}

export class NavGrid {
  readonly decks: NavDeck[] = []
  readonly volumeIds: string[]
  private readonly volIndex = new Map<string, number>()
  /** Each deck's open cells as built from the boxes, before any `block`. */
  private readonly baseOpen: Uint8Array[] = []
  /** Areas closed at run time (a worn dressing's walls, e.g. the Zoo; the station props), by key. */
  private readonly blocks = new Map<string, { deck: number; rect: Rect }[]>()

  constructor(
    readonly boxes: readonly SectorBox[],
    readonly volumes: readonly LogicalVolume[],
    readonly opts: NavOptions = { inflate: 0.45 },
  ) {
    this.volumeIds = volumes.map((v) => v.id)
    this.volumeIds.forEach((id, i) => this.volIndex.set(id, i))
    for (let d = 0; d < SECTOR.decks; d++) this.decks.push(this.buildDeck(d))
    for (const g of this.decks) this.baseOpen.push(g.open.slice())
  }

  /**
   * Close `rect` on `deck` (inflated like any obstacle) under `key`, or re-open it with `rect = null`. Paths planned
   * afterwards go round it (owner 2026-12-02: the Zoo's walls; without this, visitors walked into them).
   */
  setBlock(key: string, deck: number, rect: Rect | null): void {
    this.setBlocks(key, rect ? [{ deck, rect }] : [])
  }

  /** Several areas under one key (a worn dressing's colliding boxes); an empty list re-opens them. */
  setBlocks(key: string, list: readonly { deck: number; rect: Rect }[]): void {
    const prev = this.blocks.get(key) ?? []
    if (list.length) this.blocks.set(key, [...list])
    else this.blocks.delete(key)
    for (const d of new Set([...list, ...prev].map((b) => b.deck))) {
      const g = this.decks[d]
      g.open.set(this.baseOpen[d])
      const grow = this.opts.inflate
      for (const b of [...this.blocks.values()].flat()) {
        if (b.deck !== d) continue
        const i0 = Math.max(0, Math.ceil((b.rect.x0 - grow - g.x0) / CELL - 0.5))
        const i1 = Math.min(g.nx - 1, Math.floor((b.rect.x1 + grow - g.x0) / CELL - 0.5))
        const k0 = Math.max(0, Math.ceil((b.rect.z0 - grow - g.z0) / CELL - 0.5))
        const k1 = Math.min(g.nz - 1, Math.floor((b.rect.z1 + grow - g.z0) / CELL - 0.5))
        for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) g.open[k * g.nx + i] = 0
      }
    }
  }

  private buildDeck(d: number): NavDeck {
    const H = Math.max(SECTOR.baseHalf, HULL_REACH)
    const x0 = -H
    const z0 = -H
    const nx = Math.round((2 * H) / CELL)
    const nz = nx
    const y = deckFloorY(d)
    const open = new Uint8Array(nx * nz)
    const vol = new Int16Array(nx * nz).fill(-1)
    const cellsIn = (r: Rect, grow: number, fn: (i: number) => void) => {
      const i0 = Math.max(0, Math.ceil((r.x0 - grow - x0) / CELL - 0.5))
      const i1 = Math.min(nx - 1, Math.floor((r.x1 + grow - x0) / CELL - 0.5))
      const k0 = Math.max(0, Math.ceil((r.z0 - grow - z0) / CELL - 0.5))
      const k1 = Math.min(nz - 1, Math.floor((r.z1 + grow - z0) / CELL - 0.5))
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) fn(k * nx + i)
    }
    const foot = (b: SectorBox): Rect => ({ x0: b.center[0] - b.half[0], x1: b.center[0] + b.half[0], z0: b.center[2] - b.half[2], z1: b.center[2] + b.half[2] })
    // Floors at this deck's height.
    for (const b of this.boxes) {
      if (!b.walkable || b.rotX || b.kind === 'step') continue
      if (Math.abs(b.center[1] + b.half[1] - y) > 0.05) continue
      if (b.rotY) {
        // A turned floor (a round deck's skirt): open only the cells whose centre is on its true footprint.
        cellsIn(boxFootprint(b), 0, (i) => {
          if (boxPlanDistance(b, x0 + ((i % nx) + 0.5) * CELL, z0 + (Math.floor(i / nx) + 0.5) * CELL) === 0) open[i] = 1
        })
        continue
      }
      cellsIn(foot(b), -1e-6, (i) => (open[i] = 1))
    }
    // Obstacles in the body band (stair treads always: deck changes are portal legs).
    for (const b of this.boxes) {
      if (!b.collide) continue
      const lo = b.center[1] - b.half[1]
      const hi = b.center[1] + b.half[1]
      const inBand = hi > y + BODY_BAND[0] && lo < y + BODY_BAND[1]
      const tread = b.kind === 'step' && hi > y + 0.05 && lo < y + BODY_BAND[1]
      if (!inBand && !tread) continue
      if (b.walkable && !tread && Math.abs(hi - y) < 0.05) continue // the floor itself
      if (b.rotY) {
        // A turned panel (pavilion wall): close the cells whose centre is within `inflate` of its true footprint.
        const grow = this.opts.inflate
        cellsIn(boxFootprint(b), grow, (i) => {
          const cx = x0 + ((i % nx) + 0.5) * CELL
          const cz = z0 + (Math.floor(i / nx) + 0.5) * CELL
          if (boxPlanDistance(b, cx, cz) <= grow) open[i] = 0
        })
        continue
      }
      cellsIn(foot(b), this.opts.inflate, (i) => (open[i] = 0))
    }
    if (d === 0 || d === 1) cellsIn(SECTOR.lift, this.opts.inflate, (i) => (open[i] = 0))
    // The public elevator's shaft (Q160): his ride only; NPCs keep the stairs, so no cell inside it on any deck it serves.
    if (ELEVATOR.decks.includes(d)) cellsIn(ELEVATOR, this.opts.inflate, (i) => (open[i] = 0))
    // Nobody walks under a flight (Q162: the grand flights stand open above 2.25 m; a body under one climbs onto its treads).
    for (const c of CONNECTIONS) if (c.kind === 'stairs' && c.deck === d) cellsIn(c, this.opts.inflate, (i) => (open[i] = 0))
    // Volumes over the cells: smallest area wins (the hall inside the common floor).
    const areaOf = (v: LogicalVolume) => v.zones.reduce((s, r) => s + (r.x1 - r.x0) * (r.z1 - r.z0), 0)
    const order = this.volumes.map((v, i) => ({ v, i })).filter(({ v }) => v.deck === d).sort((a, b) => areaOf(b.v) - areaOf(a.v))
    for (const { v, i: vi } of order) for (const r of v.zones) cellsIn(r, -1e-6, (i) => (vol[i] = vi))
    // The window ring past the square slab (the round decks' skirts) belongs to the deck's open floor (`toHull`).
    const ring = this.volumes.findIndex((v) => v.deck === d && v.toHull)
    const edge = squareHalfAt(d)
    if (ring >= 0 && edge > 0) {
      for (let c = 0; c < nx * nz; c++) {
        const cx = x0 + ((c % nx) + 0.5) * CELL
        const cz = z0 + (Math.floor(c / nx) + 0.5) * CELL
        if (vol[c] === -1 && open[c] && Math.max(Math.abs(cx), Math.abs(cz)) > edge) vol[c] = ring
      }
    }
    return { deck: d, y, x0, z0, nx, nz, open, vol }
  }

  cellOf(g: NavDeck, x: number, z: number): number {
    const i = Math.floor((x - g.x0) / CELL)
    const k = Math.floor((z - g.z0) / CELL)
    if (i < 0 || k < 0 || i >= g.nx || k >= g.nz) return -1
    return k * g.nx + i
  }

  centre(g: NavDeck, c: number): { x: number; z: number } {
    return { x: g.x0 + ((c % g.nx) + 0.5) * CELL, z: g.z0 + (Math.floor(c / g.nx) + 0.5) * CELL }
  }

  /** Volume id at (x, z) on `deck` (most specific), or null. */
  volumeAt(deck: number, x: number, z: number): string | null {
    const g = this.decks[deck]
    const c = this.cellOf(g, x, z)
    if (c < 0 || g.vol[c] < 0) return null
    return this.volumeIds[g.vol[c]]
  }

  /** Volume index set for `ids` (unknown ids ignored). */
  mask(ids: Iterable<string>): Set<number> {
    const s = new Set<number>()
    for (const id of ids) {
      const i = this.volIndex.get(id)
      if (i !== undefined) s.add(i)
    }
    return s
  }

  passable(g: NavDeck, c: number, allowed: ReadonlySet<number> | null): boolean {
    return c >= 0 && g.open[c] === 1 && (allowed === null || allowed.has(g.vol[c]))
  }

  /** Nearest passable cell to (x, z) by a ring search up to `maxR` cells, or −1. */
  nearest(g: NavDeck, x: number, z: number, allowed: ReadonlySet<number> | null, maxR = 6): number {
    const c0 = this.cellOf(g, x, z)
    if (this.passable(g, c0, allowed)) return c0
    const i0 = Math.floor((x - g.x0) / CELL)
    const k0 = Math.floor((z - g.z0) / CELL)
    let best = -1
    let bestD = Infinity
    for (let r = 1; r <= maxR && best < 0; r++) {
      for (let k = k0 - r; k <= k0 + r; k++)
        for (let i = i0 - r; i <= i0 + r; i++) {
          if (Math.max(Math.abs(i - i0), Math.abs(k - k0)) !== r || i < 0 || k < 0 || i >= g.nx || k >= g.nz) continue
          const c = k * g.nx + i
          if (!this.passable(g, c, allowed)) continue
          const p = this.centre(g, c)
          const dd = (p.x - x) ** 2 + (p.z - z) ** 2
          if (dd < bestD) {
            bestD = dd
            best = c
          }
        }
    }
    return best
  }

  /**
   * Straight walk from a to b stays on passable cells (sampled every 0.25 m), with `CLEAR_SIDE` m kept on both sides
   * of the line (2026-12-02: a line along the edge of an open 1 m cell let a 0.35 m body clip the lobby door's jamb,
   * slide along the wall and end `lost`; the visitors who never left kept the Zoo's walls up).
   */
  clear(g: NavDeck, ax: number, az: number, bx: number, bz: number, allowed: ReadonlySet<number> | null): boolean {
    const len = Math.hypot(bx - ax, bz - az)
    const n = Math.max(1, Math.ceil(len / 0.25))
    const sx = len ? (-(bz - az) / len) * CLEAR_SIDE : 0
    const sz = len ? ((bx - ax) / len) * CLEAR_SIDE : 0
    for (let s = 0; s <= n; s++) {
      const t = s / n
      const x = ax + (bx - ax) * t
      const z = az + (bz - az) * t
      if (!this.passable(g, this.cellOf(g, x, z), allowed)) return false
      // The sides only matter away from the ends (the ends are cell centres the A* already chose).
      if (s > 0 && s < n && (!this.passable(g, this.cellOf(g, x + sx, z + sz), allowed) || !this.passable(g, this.cellOf(g, x - sx, z - sz), allowed))) return false
    }
    return true
  }

  /**
   * Path on `deck` from (ax, az) to (bx, bz) through passable cells of `allowed` volumes (null = any),
   * as a list of (x, z) corners ending at b (or its nearest passable cell). Null when unreachable.
   */
  path(deck: number, ax: number, az: number, bx: number, bz: number, allowed: ReadonlySet<number> | null): { x: number; z: number }[] | null {
    const g = this.decks[deck]
    const s = this.nearest(g, ax, az, allowed)
    const t = this.nearest(g, bx, bz, allowed)
    if (s < 0 || t < 0) return null
    const endP = this.passable(g, this.cellOf(g, bx, bz), allowed) ? { x: bx, z: bz } : this.centre(g, t)
    if (s === t) return [endP]
    const cells = this.astar(g, s, t, allowed)
    if (!cells) return null
    // String-pull: from the start, keep the farthest cell centre still in straight sight.
    const pts = cells.map((c) => this.centre(g, c))
    pts[pts.length - 1] = endP
    const out: { x: number; z: number }[] = []
    let cur = { x: ax, z: az }
    if (!this.passable(g, this.cellOf(g, ax, az), allowed)) {
      cur = pts[0]
      out.push(cur)
    }
    let i = 0
    while (i < pts.length - 1) {
      let j = pts.length - 1
      while (j > i + 1 && !this.clear(g, cur.x, cur.z, pts[j].x, pts[j].z, allowed)) j--
      cur = pts[j]
      out.push(cur)
      i = j
    }
    if (out.length === 0) out.push(endP)
    return out
  }

  private astar(g: NavDeck, s: number, t: number, allowed: ReadonlySet<number> | null): number[] | null {
    const n = g.nx * g.nz
    const gScore = new Float32Array(n).fill(Infinity)
    const from = new Int32Array(n).fill(-1)
    const closed = new Uint8Array(n)
    const tx = t % g.nx
    const tz = Math.floor(t / g.nx)
    const h = (c: number) => {
      const dx = Math.abs((c % g.nx) - tx)
      const dz = Math.abs(Math.floor(c / g.nx) - tz)
      return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz)
    }
    const heap = new MinHeap()
    gScore[s] = 0
    heap.push(s, h(s))
    while (heap.size) {
      const c = heap.pop()
      if (c === t) break
      if (closed[c]) continue
      closed[c] = 1
      const ci = c % g.nx
      const ck = Math.floor(c / g.nx)
      for (let dk = -1; dk <= 1; dk++)
        for (let di = -1; di <= 1; di++) {
          if (!di && !dk) continue
          const i = ci + di
          const k = ck + dk
          if (i < 0 || k < 0 || i >= g.nx || k >= g.nz) continue
          const nb = k * g.nx + i
          if (closed[nb] || !this.passable(g, nb, allowed)) continue
          // No corner cutting on diagonals.
          if (di && dk && (!this.passable(g, ck * g.nx + i, allowed) || !this.passable(g, k * g.nx + ci, allowed))) continue
          const cand = gScore[c] + (di && dk ? Math.SQRT2 : 1)
          if (cand < gScore[nb]) {
            gScore[nb] = cand
            from[nb] = c
            heap.push(nb, cand + h(nb))
          }
        }
    }
    if (from[t] < 0) return null
    const out: number[] = []
    for (let c = t; c !== s; c = from[c]) out.push(c)
    out.reverse()
    return out
  }

  /** Random passable cell centre inside `r` on `deck` (jittered ±0.3 m), or null. */
  sample(deck: number, r: Rect, allowed: ReadonlySet<number> | null, rnd: () => number, tries = 40): { x: number; z: number } | null {
    const g = this.decks[deck]
    for (let n = 0; n < tries; n++) {
      const x = r.x0 + (r.x1 - r.x0) * rnd()
      const z = r.z0 + (r.z1 - r.z0) * rnd()
      const c = this.cellOf(g, x, z)
      if (!this.passable(g, c, allowed)) continue
      const p = this.centre(g, c)
      return { x: p.x + (rnd() - 0.5) * 0.6, z: p.z + (rnd() - 0.5) * 0.6 }
    }
    return null
  }
}

/** Binary min-heap of (id, priority). */
class MinHeap {
  private ids: number[] = []
  private pr: number[] = []
  get size(): number {
    return this.ids.length
  }
  push(id: number, p: number): void {
    const ids = this.ids
    const pr = this.pr
    let i = ids.length
    ids.push(id)
    pr.push(p)
    while (i > 0) {
      const up = (i - 1) >> 1
      if (pr[up] <= p) break
      ids[i] = ids[up]
      pr[i] = pr[up]
      i = up
    }
    ids[i] = id
    pr[i] = p
  }
  pop(): number {
    const ids = this.ids
    const pr = this.pr
    const top = ids[0]
    const id = ids.pop()!
    const p = pr.pop()!
    const n = ids.length
    if (n > 0) {
      let i = 0
      for (;;) {
        let c = 2 * i + 1
        if (c >= n) break
        if (c + 1 < n && pr[c + 1] < pr[c]) c++
        if (pr[c] >= p) break
        ids[i] = ids[c]
        pr[i] = pr[c]
        i = c
      }
      ids[i] = id
      pr[i] = p
    }
    return top
  }
}
