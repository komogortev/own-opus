/**
 * Zones → stimuli (EPISODES-ARCHITECTURE §4, slice 2): plain events through a small typed event bus;
 * no narrative dependency (the narrative engine subscribes in slice 3).
 *
 *  - `proximity_enter` / `proximity_exit`: a body crossed a zone's edge;
 *  - `dwell`: a body has stayed inside a zone for `dwellS` (once per stay).
 *
 * Bodies: the SUBJECT (him, the player: events carry no `npcId`) against static zones and against
 * every NPC's personal space (zone id `near:<npcId>`, with `npcId`); and optionally every NPC against
 * the static zones (`npcId` = the NPC that crossed). Zone membership has a hysteresis margin, so a
 * body standing on an edge does not flicker enter/exit.
 */

export type StimulusType = 'proximity_enter' | 'proximity_exit' | 'dwell'

export interface StimulusEvent {
  type: StimulusType
  npcId?: string
  zoneId: string
  /** Simulated time, s. */
  t: number
}

/** A minimal typed event bus. */
export interface EventBus<E extends { type: string }> {
  emit(e: E): void
  on<T extends E['type']>(type: T, fn: (e: Extract<E, { type: T }>) => void): () => void
}

export class SimpleBus<E extends { type: string }> implements EventBus<E> {
  private readonly subs = new Map<string, Set<(e: E) => void>>()
  emit(e: E): void {
    const s = this.subs.get(e.type)
    if (s) for (const fn of s) fn(e)
  }
  on<T extends E['type']>(type: T, fn: (e: Extract<E, { type: T }>) => void): () => void {
    const s = this.subs.get(type) ?? new Set()
    s.add(fn as (e: E) => void)
    this.subs.set(type, s)
    return () => s.delete(fn as (e: E) => void)
  }
}

export interface StimulusZone {
  id: string
  deck: number
  /** The zone is the union of these rectangles (a volume's outline may be several). */
  rects: { x0: number; x1: number; z0: number; z1: number }[]
}

export interface Body {
  x: number
  z: number
  deck: number
}

export interface EmitterOptions {
  /** Personal space radius round an NPC, m. */
  nearR: number
  /** Time inside a zone (or near an NPC) that makes a `dwell`, s. */
  dwellS: number
  /** Hysteresis: leave only beyond the edge + this, m. */
  margin: number
  /** Also report NPCs crossing the static zones. */
  trackNpcs: boolean
}

const key = (body: string, zone: string) => `${body}|${zone}`

export class StimulusEmitter {
  readonly opts: EmitterOptions
  /** body|zone → time entered (and whether `dwell` fired). */
  private readonly inside = new Map<string, { since: number; dwelt: boolean }>()

  constructor(
    readonly bus: EventBus<StimulusEvent>,
    readonly zones: readonly StimulusZone[],
    opts: Partial<EmitterOptions> = {},
  ) {
    this.opts = { nearR: 2.5, dwellS: 3, margin: 0.3, trackNpcs: false, ...opts }
  }

  /** One update at time `t`: the subject (him) and the NPCs by id. */
  update(t: number, subject: Body | null, npcs: Iterable<[string, Body]>): void {
    const live = new Set<string>()
    const list = [...npcs]
    if (subject) {
      for (const z of this.zones) this.track(t, '@', z.id, undefined, this.inZone(subject, z, key('@', z.id)), live)
      const r = this.opts.nearR
      for (const [id, b] of list) {
        const zid = `near:${id}`
        const k = key('@', zid)
        const lim = this.inside.has(k) ? r + this.opts.margin : r
        const near = b.deck === subject.deck && (b.x - subject.x) ** 2 + (b.z - subject.z) ** 2 < lim * lim
        this.track(t, '@', zid, id, near, live)
      }
    }
    if (this.opts.trackNpcs) for (const [id, b] of list) for (const z of this.zones) this.track(t, id, z.id, id, this.inZone(b, z, key(id, z.id)), live)
    // Bodies that vanished (despawned NPC, no subject) leave every zone they were in.
    for (const [k] of this.inside) {
      if (live.has(k)) continue
      const [body, zoneId] = k.split('|')
      this.inside.delete(k)
      this.bus.emit({ type: 'proximity_exit', zoneId, t, ...(body !== '@' ? { npcId: body } : zoneId.startsWith('near:') ? { npcId: zoneId.slice(5) } : {}) })
    }
  }

  private inZone(b: Body, z: StimulusZone, k: string): boolean {
    const m = this.inside.has(k) ? this.opts.margin : 0
    return b.deck === z.deck && z.rects.some((r) => b.x >= r.x0 - m && b.x <= r.x1 + m && b.z >= r.z0 - m && b.z <= r.z1 + m)
  }

  private track(t: number, body: string, zoneId: string, npcId: string | undefined, inside: boolean, live: Set<string>): void {
    const k = key(body, zoneId)
    const st = this.inside.get(k)
    const base = npcId ? { zoneId, t, npcId } : { zoneId, t }
    if (inside) {
      live.add(k)
      if (!st) {
        this.inside.set(k, { since: t, dwelt: false })
        this.bus.emit({ type: 'proximity_enter', ...base })
      } else if (!st.dwelt && t - st.since >= this.opts.dwellS) {
        st.dwelt = true
        this.bus.emit({ type: 'dwell', ...base })
      }
    } else if (st) {
      this.inside.delete(k)
      this.bus.emit({ type: 'proximity_exit', ...base })
    }
  }
}
