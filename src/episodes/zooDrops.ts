/**
 * Things the Zoo's visitors drop into the enclosure (owner 2026-12-02: "perhaps some objects dropped down from
 * visitors" — the long wait inside the walls is a mechanic: time to feel the confinement and search it).
 *
 * Headless model: a watcher on a balcony, near the atrium edge, now and then lets something fall; it falls under
 * 1 g into the walled core and lies there. Walking onto it picks it up (the found list). The scene draws them.
 * Kinds, rate and cap are `[proposal]`; what the objects mean (hints, the anachronism layer) is content, parked.
 */
import { SECTOR, deckFloorY } from '@/station/sectorLayout'
import { paint } from '@/render/palette'

export interface DropKind {
  id: string
  label: string
  color: number
  /** Box size, m. */
  size: [number, number, number]
}

/**
 * Zoo scene pass 2026-12-04 (S-A): the things are drawn about twice their size so they read on the floor from the chase
 * camera (a 5 cm coin was a speck); still small next to him `[proposal]`.
 */
export const DROP_KINDS: readonly DropKind[] = [
  { id: 'wrapper', label: 'a sweet wrapper', color: paint('drop.wrapper'), size: [0.26, 0.04, 0.16] },
  { id: 'coin', label: 'a coin', color: paint('drop.coin'), size: [0.12, 0.03, 0.12] },
  { id: 'flower', label: 'a flower', color: paint('drop.flower'), size: [0.1, 0.1, 0.36] },
  { id: 'note', label: 'a folded note', color: paint('drop.note'), size: [0.2, 0.03, 0.14] },
  { id: 'ticket', label: 'a ticket stub', color: paint('drop.ticket'), size: [0.22, 0.02, 0.1] },
]

export interface Dropped {
  n: number
  kind: DropKind
  x: number
  y: number
  z: number
  vy: number
  landed: boolean
  found: boolean
}

export interface Watcher {
  id: string
  x: number
  /** Feet height. */
  y: number
  z: number
}

export interface ZooDropsOptions {
  /** Chance per watcher per second `[proposal]`. */
  ratePerS?: number
  /** At most this many per day `[proposal]`. */
  cap?: number
  /** Pick-up reach, m. */
  reach?: number
  rnd?: () => number
}

const FLOOR = deckFloorY(1)
const CORE = SECTOR.atriumHalf - 0.8
const G = 9.81

export class ZooDrops {
  readonly items: Dropped[] = []
  active = false
  private count = 0
  private readonly rate: number
  private readonly cap: number
  private readonly reach: number
  private readonly rnd: () => number

  constructor(o: ZooDropsOptions = {}) {
    this.rate = o.ratePerS ?? 0.006
    this.cap = o.cap ?? 12
    this.reach = o.reach ?? 0.9
    this.rnd = o.rnd ?? Math.random
  }

  /** Sweep the floor. */
  clear(): void {
    this.items.length = 0
  }

  /** A new Zoo day: earlier drops are swept away. */
  begin(): void {
    this.clear()
    this.count = 0
    this.active = true
  }

  /** Visitors stop dropping (the Zoo ended); what lies there stays until the next episode (`clear()`). */
  stop(): void {
    this.active = false
  }

  get found(): Dropped[] {
    return this.items.filter((i) => i.found)
  }

  /** One step: `watchers` = visitors standing on a balcony; `him` = his feet. Returns items found this step. */
  step(dt: number, watchers: readonly Watcher[], him: { x: number; y: number; z: number }): Dropped[] {
    if (this.active) {
      for (const w of watchers) {
        if (this.count >= this.cap) break
        const edge = Math.max(Math.abs(w.x), Math.abs(w.z))
        if (w.y < FLOOR + 3 || edge > SECTOR.atriumHalf + 4) continue // on a balcony, near the atrium edge
        if (this.rnd() >= this.rate * dt) continue
        // It clears the edge and falls inside the walled core, a little way in from where he stood.
        const k = Math.min(1, (CORE * (0.4 + 0.5 * this.rnd())) / Math.max(edge, 1e-6))
        const kind = DROP_KINDS[Math.floor(this.rnd() * DROP_KINDS.length) % DROP_KINDS.length]
        this.items.push({ n: ++this.count, kind, x: w.x * k, y: w.y + 1.3, z: w.z * k, vy: 0, landed: false, found: false })
      }
    }
    const got: Dropped[] = []
    for (const i of this.items) {
      if (!i.landed) {
        i.vy -= G * dt
        i.y += i.vy * dt
        if (i.y <= FLOOR + i.kind.size[1] / 2) {
          i.y = FLOOR + i.kind.size[1] / 2
          i.vy = 0
          i.landed = true
        }
        continue
      }
      if (!i.found && Math.abs(him.y - FLOOR) < 1 && Math.hypot(him.x - i.x, him.z - i.z) <= this.reach) {
        i.found = true
        got.push(i)
      }
    }
    return got
  }
}
