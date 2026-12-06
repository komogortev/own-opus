/**
 * EpisodeDirector (EPISODES §4 row, §3e): runs the vertical slice's episode sequence over the venue
 * layer. Headless: no three, no Rapier. The scene hands it a `VenueStage` (gates + dressings), a
 * `Roster` (who appears where) and an `EventBus` (the narrative slice listens); tests hand it fakes.
 *
 * Per episode: its settings (`SLICE_EPISODES`) → `matchEpisode` → gate set + dressings + roster, then
 * its clock (story time) until the duration runs out or `advance()` (debug key; easy mode's "ask for
 * the next episode early"). Public episodes are visits: `visit_started` / `visit_ended`, and the
 * concert also `concert_started`.
 *
 * An episode the station cannot host (today: the Zoo, owner looking for an alternative) is REPORTED
 * with its unmet requirements, readably, and skipped `[proposal]`; `strict: true` makes it throw.
 */
import { SECTOR_VOLUMES, SLICE_EPISODES, matchEpisode, type EpisodeSettings, type LogicalVolume } from './venues'
import { DRESSING_DEFAULTS } from './venueDressings'
import type { GateSetId } from './venueGates'

export type EpisodeId = 'Opening' | 'Resident' | 'Zoo' | 'Reception' | 'Concert'

/** The vertical slice, in order (EPISODES §2, `[stated]`; zoo before reception `[inferred]`). */
export const SLICE_SEQUENCE: readonly EpisodeId[] = ['Opening', 'Resident', 'Zoo', 'Resident', 'Reception', 'Resident', 'Concert']

/** Default episode lengths, story seconds `[proposal]` (the scenario may end an episode earlier). */
export const EPISODE_DURATIONS_S: Readonly<Record<EpisodeId, number>> = {
  Opening: 180,
  Resident: 240,
  Zoo: 300,
  Reception: 300,
  Concert: 360,
}

/** The flag that opens the observation deck (set by the `open_view` thread). */
export const OBS_FLAG = 'obs_deck_open'

// ─── Interfaces the director is given ────────────────────────────────────────

/** Events the director emits (the narrative slice consumes them; it is not imported here). */
export interface DirectorEvents {
  episode_started: { index: number; episode: EpisodeId; volume: string; t: number }
  episode_ended: { index: number; episode: EpisodeId; t: number; reason: EndReason }
  episode_skipped: { index: number; episode: EpisodeId; unmet: string[]; message: string; t: number }
  visit_started: { index: number; episode: EpisodeId; volume: string; audience?: string; headcount: number; t: number }
  visit_ended: { index: number; episode: EpisodeId; t: number; reason: EndReason }
  concert_started: { index: number; volume: string; audience?: string; t: number }
  /** A break between episodes (owner 2026-12-02): every gate open, no roster; `resume()` ends it. */
  break_started: { after: EpisodeId; index: number; t: number }
  break_ended: { after: EpisodeId; index: number; t: number }
}
/** 'goal' = the episode's own exit condition was met (the Opening: enough yes answers from the lab personnel). */
/** `lost`: the game was lost inside the episode (deny slice 1, Q65): the sequence ends with it. */
export type EndReason = 'clock' | 'advance' | 'goal' | 'lost'

export interface EventBus<E> {
  emit<K extends keyof E>(type: K, payload: E[K]): void
}

/** Who appears where. Stubbed in this slice; the npc-pawns slice implements it. */
export interface Roster {
  /**
   * Bring `headcount` people into volume `volumeId` ('premises' = anywhere inside the premises). `o.visitors`:
   * the public (a visit) vs residents; `o.zones`: the staging they stand on (the episode's audience staging).
   */
  spawn(volumeId: string, headcount: number, o?: { visitors: boolean; zones?: readonly ('floor' | 'gallery')[] }): void
  /** Everyone the last `spawn`s brought leaves (optional). */
  release?(): void
}

/** What the director changes in the station (the scene's `VenueScene`, a fake in tests). */
export interface VenueStage {
  applyGateSet(set: GateSetId): void
  setDressing(volumeId: string, dressingId: string | null): void
}

/** A minimal bus: `on` returns an unsubscribe. */
export function createEventBus<E>(): EventBus<E> & { on<K extends keyof E>(type: K, fn: (p: E[K]) => void): () => void } {
  const subs = new Map<keyof E, Set<(p: never) => void>>()
  return {
    emit(type, payload) {
      for (const fn of subs.get(type) ?? []) (fn as (p: typeof payload) => void)(payload)
    },
    on(type, fn) {
      const set = subs.get(type) ?? new Set()
      set.add(fn as (p: never) => void)
      subs.set(type, set)
      return () => set.delete(fn as (p: never) => void)
    },
  }
}

// ─── The director ────────────────────────────────────────────────────────────

export interface DirectorOptions {
  stage: VenueStage
  roster: Roster
  bus: EventBus<DirectorEvents>
  /** Flags the matcher and the gate sets read (the narrative store owns them later). */
  flags?: () => ReadonlySet<string>
  /** Throw on an unmet episode instead of skipping it. */
  strict?: boolean
  sequence?: readonly EpisodeId[]
  durations?: Partial<Record<EpisodeId, number>>
  episodes?: readonly EpisodeSettings[]
  volumes?: readonly LogicalVolume[]
  /** Hold a break after each episode but the last (owner 2026-12-02: "free to roam the station between episodes"). */
  breaks?: boolean
  /** Episodes whose public the scene brings in itself (the Zoo's stream): the director spawns no roster for them. */
  streamed?: readonly EpisodeId[]
}

export interface CurrentEpisode {
  index: number
  episode: EpisodeId
  volume: string
  audience?: string
  gateSet: GateSetId
  headcount: number
  /** Story seconds into the episode. */
  clock: number
  duration: number
}

/** `[proposal]`: headcount = the middle of the scenario's range, rounded. */
const headcountOf = (e: EpisodeSettings) => (e.headcount ? Math.round((e.headcount[0] + e.headcount[1]) / 2) : 0)

export class EpisodeDirector {
  /** Story seconds since `start()`. */
  t = 0
  current: CurrentEpisode | null = null
  done = false
  /** The break he is in, between `after` and the next episode; null outside a break. */
  between: { after: EpisodeId; index: number; since: number } | null = null
  /** Episodes skipped as unmet, readable. */
  readonly skipped: { index: number; episode: EpisodeId; message: string }[] = []
  private next = 0
  private lastVolume?: string
  private readonly o: Required<Omit<DirectorOptions, 'durations'>> & { durations: Record<EpisodeId, number> }

  constructor(opts: DirectorOptions) {
    const empty = new Set<string>()
    this.o = {
      flags: () => empty,
      strict: false,
      breaks: false,
      streamed: [],
      sequence: SLICE_SEQUENCE,
      episodes: SLICE_EPISODES,
      volumes: SECTOR_VOLUMES,
      ...opts,
      durations: { ...EPISODE_DURATIONS_S, ...opts.durations },
    }
  }

  /** Readable report of every episode the station cannot host, without starting anything. */
  preflight(): string[] {
    return this.o.sequence.flatMap((id, i) => {
      const m = matchEpisode(this.settings(id), this.o.volumes, { flags: this.o.flags() })
      return 'unmet' in m ? [unmetMessage(i, id, m.unmet)] : []
    })
  }

  /** Starts the sequence, at `at` when given (a dev / menu entry straight into one episode). */
  start(at?: EpisodeId): void {
    this.t = 0
    const i = at ? this.o.sequence.indexOf(at) : 0
    if (i < 0) throw new Error(`episode '${at}' is not in the sequence`)
    this.next = i
    this.done = false
    this.current = null
    this.between = null
    this.skipped.length = 0
    this.lastVolume = undefined
    this.begin()
  }

  /** Advance story time by `dt` s; ends the episode on its clock. */
  tick(dt: number): void {
    if (this.done || !this.current) return
    this.t += dt
    this.current.clock += dt
    if (this.current.clock >= this.current.duration) this.end('clock')
  }

  /** End the current episode now (debug key; easy mode); in a break, start the next episode. */
  advance(): void {
    if (this.between) return this.resume()
    if (this.done || !this.current) return
    this.end('advance')
  }

  /** The current episode's own exit condition was met (the Opening's interview). */
  complete(): void {
    if (this.done || !this.current) return
    this.end('goal')
  }

  /**
   * The game is lost inside the current episode (deny slice 1, Q65): it ends now with reason `lost`, no break follows,
   * no later episode starts, and the sequence is done (the end card shows at once).
   */
  lose(): void {
    if (this.done) return
    if (!this.current && this.between) {
      // Q131: her check now runs in the first roam; lost in a break, no later episode starts and the sequence is done.
      this.between = null
      this.next = this.o.sequence.length
      this.begin()
      return
    }
    if (!this.current) return
    this.next = this.o.sequence.length
    this.end('lost')
  }

  /** Ends the break and starts the next episode. */
  resume(): void {
    const b = this.between
    if (!b) return
    this.between = null
    this.o.bus.emit('break_ended', { after: b.after, index: b.index, t: this.t })
    this.begin()
  }

  /** Re-reads the flags and re-applies the current episode's gate set (call when `obs_deck_open` is set mid-episode). */
  refreshGates(): void {
    const c = this.current
    if (!c) return
    const set = this.gateSetFor(this.settings(c.episode))
    if (set === c.gateSet) return
    c.gateSet = set
    this.o.stage.applyGateSet(set)
  }

  private settings(id: EpisodeId): EpisodeSettings {
    const s = this.o.episodes.find((e) => e.id === id)
    if (!s) throw new Error(`episode '${id}' has no settings`)
    return s
  }

  private gateSetFor(e: EpisodeSettings): GateSetId {
    const obs = this.o.flags().has(OBS_FLAG)
    if (e.id === 'Opening') return 'lab-only'
    // The Zoo opens the top floor to the public (owner 2026-12-02): the deck 3 gates open for the visit.
    if (e.access === 'public') return obs || e.publicOpens?.includes('obs-deck') ? 'visit+obs' : 'visit'
    return obs ? 'premises+obs' : 'premises'
  }

  /** Starts the next hostable episode in the sequence (skipping, or throwing on, unmet ones). */
  private begin(): void {
    const { stage, roster, bus } = this.o
    while (this.next < this.o.sequence.length) {
      const index = this.next++
      const id = this.o.sequence[index]
      const s = this.settings(id)
      const m = matchEpisode(s, this.o.volumes, { flags: this.o.flags(), lastVolume: this.lastVolume })
      if ('unmet' in m) {
        const message = unmetMessage(index, id, m.unmet)
        if (this.o.strict) throw new Error(message)
        this.skipped.push({ index, episode: id, message })
        bus.emit('episode_skipped', { index, episode: id, unmet: m.unmet, message, t: this.t })
        continue
      }
      const gateSet = this.gateSetFor(s)
      const headcount = headcountOf(s)
      stage.applyGateSet(gateSet)
      for (const [slot, def] of Object.entries(DRESSING_DEFAULTS)) stage.setDressing(slot, m.volume === slot && s.dressing ? s.dressing : def)
      const zones = m.audience ? e2zones(s.audience) : undefined
      if (headcount > 0 && !this.o.streamed.includes(id)) roster.spawn(m.audience ?? m.volume, headcount, { visitors: s.access === 'public', ...(zones ? { zones } : {}) })
      this.lastVolume = m.volume
      this.current = { index, episode: id, volume: m.volume, audience: m.audience, gateSet, headcount, clock: 0, duration: this.o.durations[id] }
      bus.emit('episode_started', { index, episode: id, volume: m.volume, t: this.t })
      if (s.access === 'public') bus.emit('visit_started', { index, episode: id, volume: m.volume, audience: m.audience, headcount, t: this.t })
      if (id === 'Concert') bus.emit('concert_started', { index, volume: m.volume, audience: m.audience, t: this.t })
      return
    }
    // The sequence is done (R3 fix 2): "Keep walking" after the end card is a free roam, so every gate opens as in a
    // break; the dressings stay (the Concert's public is still seated behind the card).
    stage.applyGateSet('open')
    this.current = null
    this.done = true
  }

  private end(reason: EndReason): void {
    const c = this.current!
    const s = this.settings(c.episode)
    if (s.access === 'public') this.o.bus.emit('visit_ended', { index: c.index, episode: c.episode, t: this.t, reason })
    this.o.bus.emit('episode_ended', { index: c.index, episode: c.episode, t: this.t, reason })
    // The last episode keeps its people: the Concert's public stays behind the end card and leaves on its own
    // (scene pass 2026-12-03, `game/concert.ts`); every earlier episode releases its roster as before.
    if (this.next < this.o.sequence.length) this.o.roster.release?.()
    this.current = null
    if (this.o.breaks && this.next < this.o.sequence.length) {
      // The break: every gate open, every dressing back to its default, nobody spawned, no clock.
      this.o.stage.applyGateSet('open')
      for (const [slot, def] of Object.entries(DRESSING_DEFAULTS)) this.o.stage.setDressing(slot, def)
      this.between = { after: c.episode, index: c.index, since: this.t }
      this.o.bus.emit('break_started', { after: c.episode, index: c.index, t: this.t })
      return
    }
    this.begin()
  }
}

/** The audience staging as crowd zone kinds (only `floor` / `gallery` are places a crowd stands). */
function e2zones(staging: readonly string[] | undefined): ('floor' | 'gallery')[] | undefined {
  const z = (staging ?? []).filter((s): s is 'floor' | 'gallery' => s === 'floor' || s === 'gallery')
  return z.length ? z : undefined
}

function unmetMessage(index: number, id: EpisodeId, unmet: string[]): string {
  return `episode ${index + 1} (${id}) cannot be hosted by this station: unmet ${unmet.map((u) => `'${u}'`).join(', ')}`
}
