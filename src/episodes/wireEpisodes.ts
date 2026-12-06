/**
 * Episodes wiring (EPISODES-ARCHITECTURE §4f): the one place where the three station-track slices meet.
 *
 *   EpisodeDirector bus  ──episode_started/ended, concert_started──▶  narrative visit_started/ended, concert_started
 *   the scene, at the tape's end  ──resolveConcert()───────────────▶  narrative concert_resolve (the verdict, once)
 *   StationCrowd bus     ──proximity near:<npcId> + stay clock──────▶  narrative proximity_enter/exit, dwell {seconds}
 *   narrative OPEN_VIEW 'obs-deck'  ──────────────────────────────▶  director flag `obs_deck_open` + refreshGates()
 *
 * Headless: imports types and pure helpers only, so it runs in vitest without three or Rapier.
 *
 * Order owner [proposal]: the DIRECTOR plays its fixed slice sequence today; the narrative only hears about it.
 * The narrative's `nextEpisode` (countdown / open-ended) is not consulted yet. Re-entry: a mode needs a
 * different order than the fixed slice (open-ended easy, a countdown other than the slice's two visits).
 *
 * Crowd bodies are anonymous (`npc-N`); the narrative knows characters (`npc.handler`, …). `bind(npcId, characterId)`
 * casts one; stays near an unbound body are not forwarded (the zoo crowd's mood comes from its own template
 * reactions, not from proximity).
 */
import { OBS_FLAG, type DirectorEvents, type EpisodeId } from '@/station/venueDirector'
import type { StimulusEvent } from '@/station/npc/stimuli'
import { EPISODE_ENTITY, NARRATIVE_EVENTS, type EpisodeKind } from '@/narrative/engine/types'
import type { ReactionEngine } from '@/narrative/engine/ReactionEngine'
import { FLAGS, type Outcome } from '@/narrative/store'

/** What the adapter needs from a bus: subscribe, get an unsubscribe back. */
export interface DirectorBusLike {
  on<K extends keyof DirectorEvents>(type: K, fn: (p: DirectorEvents[K]) => void): () => void
}
export interface CrowdBusLike {
  on<T extends StimulusEvent['type']>(type: T, fn: (e: Extract<StimulusEvent, { type: T }>) => void): () => void
}
export interface DirectorLike {
  refreshGates(): void
}

export interface WireOptions {
  engine: ReactionEngine
  director: DirectorLike
  directorBus: DirectorBusLike
  crowdBus?: CrowdBusLike
  /** A `dwell` goes out every this many seconds of one stay near a cast NPC (narrative thresholds read `seconds`). */
  dwellStepS?: number
  /** The player's entity id as `sourceId` on proximity stimuli. */
  playerId?: string
}

const KIND: Record<EpisodeId, EpisodeKind> = {
  Opening: 'opening',
  Resident: 'resident',
  Zoo: 'zoo',
  Reception: 'reception',
  Concert: 'concert',
}
const PUBLIC: ReadonlySet<EpisodeKind> = new Set<EpisodeKind>(['zoo', 'reception', 'concert'])
export const OBS_VIEW = 'obs-deck'

/** The director's `flags` option, read from the narrative store (the view flag stands for `obs_deck_open`). */
export function directorFlags(engine: { state: { flags: Record<string, boolean> } }): () => ReadonlySet<string> {
  return () => {
    const s = new Set<string>()
    for (const [k, v] of Object.entries(engine.state.flags)) if (v) s.add(k)
    if (engine.state.flags[FLAGS.view(OBS_VIEW)]) s.add(OBS_FLAG)
    return s
  }
}

export class EpisodeWiring {
  /** Public visits begun so far (the narrative's `index`; the director's index counts episodes). */
  visits = 0
  /** Crowd body id → narrative character id. */
  readonly cast = new Map<string, string>()
  /** What crossed, for the HUD and tests. */
  readonly log: string[] = []
  private readonly stays = new Map<string, { since: number; sent: number }>()
  private readonly offs: (() => void)[] = []
  private readonly o: Required<Omit<WireOptions, 'crowdBus'>> & Pick<WireOptions, 'crowdBus'>

  constructor(opts: WireOptions) {
    this.o = { dwellStepS: 5, playerId: 'player', ...opts }
    const { engine, directorBus: d, crowdBus: c } = this.o

    this.offs.push(
      d.on('episode_started', (p) => {
        const type = KIND[p.episode]
        if (PUBLIC.has(type)) this.visits++
        this.emit('visit_started', EPISODE_ENTITY, { type, index: this.visits })
      }),
      d.on('episode_ended', (p) => this.emit('visit_ended', EPISODE_ENTITY, { type: KIND[p.episode], index: this.visits })),
      d.on('concert_started', () => this.emit('concert_started', EPISODE_ENTITY, { index: this.visits })),
      engine.on(NARRATIVE_EVENTS.OPEN_VIEW, (p) => {
        if ((p as { viewId: string }).viewId !== OBS_VIEW) return
        this.log.push('open_view obs-deck → refreshGates')
        this.o.director.refreshGates()
      }),
    )
    if (c) {
      this.offs.push(
        c.on('proximity_enter', (e) => this.near(e, true)),
        c.on('proximity_exit', (e) => this.near(e, false)),
      )
    }
  }

  /**
   * The tape has ended at the Concert: the verdict resolves now, after the concert word and with what is on the tape
   * (N1). Idempotent in the engine: a second call returns the outcome already declared.
   */
  resolveConcert(): Outcome | null {
    this.emit('concert_resolve', EPISODE_ENTITY, { index: this.visits })
    return this.o.engine.state.outcome
  }

  /** Casts a crowd body as a narrative character. */
  bind(npcId: string, characterId: string): void {
    this.cast.set(npcId, characterId)
  }

  /** Call every frame with simulated time: emits `dwell {seconds}` at each `dwellStepS` of an open stay. */
  update(t: number): void {
    for (const [character, s] of this.stays) {
      const seconds = t - s.since
      const due = Math.floor(seconds / this.o.dwellStepS)
      if (due > s.sent) {
        s.sent = due
        this.emit('dwell', character, { seconds })
      }
    }
  }

  dispose(): void {
    for (const off of this.offs) off()
    this.offs.length = 0
    this.stays.clear()
  }

  /** Only the subject's (player's) stays near a body: zone `near:<npcId>`. */
  private near(e: StimulusEvent, enter: boolean): void {
    if (!e.zoneId.startsWith('near:') || !e.npcId) return
    const character = this.cast.get(e.npcId)
    if (!character) return
    if (enter) {
      this.stays.set(character, { since: e.t, sent: 0 })
      this.emit('proximity_enter', character)
    } else {
      this.stays.delete(character)
      this.emit('proximity_exit', character)
    }
  }

  private emit(type: string, entityId: string, payload?: unknown): void {
    this.log.push(`${type} ${entityId}${payload !== undefined ? ' ' + JSON.stringify(payload) : ''}`)
    const proximity = type.startsWith('proximity')
    this.o.engine.emitStimulus({
      type,
      entityId,
      ...(proximity ? { sourceId: this.o.playerId } : {}),
      ...(payload !== undefined ? { payload } : {}),
    } as unknown as Parameters<ReactionEngine['emitStimulus']>[0])
  }
}
