/**
 * ReactionEngine — headless dispatcher: stimulus → built-in store effect → registry entries.
 *
 * Source: copied from three-dreams/src/reaction/ReactionEngine.ts (f86eade), changed:
 * - no longer a BaseModule: the narrative layer is headless (no engine context, no three).
 *   The integrator calls emitStimulus() from station code and tick(delta) from its frame loop.
 * - all state is the injected NarrativeState (once/cooldown included); save = store.save(state).
 * - each stimulus type may carry a built-in store effect (STIMULUS_EFFECTS) that runs before
 *   the registered entries, e.g. visit_started sets state.visit, choice_made resolves the
 *   pending choice, concert_started sets the concert visit, concert_resolve (the tape's end) assembles the opus
 *   and resolves the outcome, once.
 */

import { EventBus } from '@/vendor/engine-core/EventBus'
import type {
  ReactionContext,
  ReactionEntry,
  StimulusEvent,
  StimulusPayloads,
  StimulusType,
} from './types'
import { NARRATIVE_EVENTS, STIMULUS_TYPES } from './types'
import { ReactionRegistry } from './ReactionRegistry'
import { ReactionExecutor, applyChoice } from './ReactionExecutor'
import { entryState, evaluateConditions, evaluateOne, newConditionState, recordFired } from './ConditionEvaluator'
import type { NarrativeState } from '../store'
import { COUNTERS, appendLog, npc } from '../store'
import type { MotifDef } from '../motifs'
import { MotifRegistry } from '../motifs'
import type { ModeRuleSet, ModeRules } from '../modes'
import { DEFAULT_MODE_RULES } from '../modes'
import { assembleOpus, resolveConcert } from '../concert'

export interface ReactionEngineOptions {
  state: NarrativeState
  motifs: MotifRegistry | readonly MotifDef[]
  rules?: ModeRuleSet
}

export interface ContentEntry {
  entityId: string
  stimulus: StimulusType
  entry: ReactionEntry
}

/** Return false to stop the stimulus before registry dispatch (input rejected). */
type StimulusEffect<K extends StimulusType> = (
  ev: Extract<StimulusEvent, { type: K }>,
  ctx: ReactionContext,
  engine: ReactionEngine,
) => boolean | void

export class ReactionEngine {
  private readonly registry = new ReactionRegistry()
  private readonly executor = new ReactionExecutor()
  private readonly bus = new EventBus()
  private readonly ruleSet: ModeRuleSet
  readonly motifs: MotifRegistry
  private _state: NarrativeState

  constructor(opts: ReactionEngineOptions) {
    this._state = opts.state
    this.motifs = opts.motifs instanceof MotifRegistry ? opts.motifs : new MotifRegistry(opts.motifs)
    this.ruleSet = opts.rules ?? DEFAULT_MODE_RULES
  }

  // ─── State ──────────────────────────────────────────────────────────────────

  get state(): NarrativeState { return this._state }

  /** Swap in a loaded state. Running sequences are dropped (they are not part of a save). */
  setState(state: NarrativeState): void {
    this._state = state
    this.executor.clearAll()
  }

  get rules(): ModeRules { return this.ruleSet[this._state.enums.mode] }

  // ─── Registration ───────────────────────────────────────────────────────────

  /** @returns a function that removes this entry. */
  register(entityId: string, stimulus: StimulusType, entry: ReactionEntry): () => void {
    this.registry.register(entityId, stimulus, entry)
    return () => this.registry.unregisterEntry(entry.id)
  }

  registerAll(entries: readonly ContentEntry[]): void {
    for (const e of entries) this.register(e.entityId, e.stimulus, e.entry)
  }

  unregisterEntity(entityId: string): void {
    this.registry.unregisterAll(entityId)
  }

  // ─── Events ─────────────────────────────────────────────────────────────────

  /** Subscribe to outbound events (REACTION_EVENTS / NARRATIVE_EVENTS). */
  on(event: string, handler: (payload: unknown) => void): () => void {
    return this.bus.on(event, handler as (...a: unknown[]) => void)
  }

  /** Inbound: the station / UI emits stimuli here. Dispatch is synchronous. */
  emitStimulus(stimulus: StimulusEvent): void {
    if (!STIMULUS_TYPES.includes(stimulus.type)) {
      this.warn(`unknown stimulus type "${String(stimulus.type)}"`, stimulus)
      return
    }
    const ctx = this.buildContext(stimulus)
    const effect = STIMULUS_EFFECTS[stimulus.type] as StimulusEffect<StimulusType> | undefined
    if (effect && effect(stimulus as never, ctx, this) === false) return

    for (const entry of this.registry.lookup(stimulus.entityId, stimulus.type)) {
      const state = entryState(ctx, entry.id)
      if (!evaluateConditions(entry.conditions, ctx, state)) continue
      recordFired(state, ctx.now)
      this.executor.execute(entry.reaction, ctx)
      if (entry.stopPropagation !== false) break
    }
  }

  /** Advance story time and running sequences. delta in seconds. */
  tick(delta: number): void {
    this._state.time += delta
    this.executor.tick(delta, this.buildContext())
  }

  get busy(): boolean {
    return this.executor.hasActiveSequences()
  }

  /** Evaluate a condition against the current state (no entry state: once/cooldown always fresh). */
  evaluate(condition: Parameters<typeof evaluateOne>[0], stimulus?: StimulusEvent): boolean {
    return evaluateOne(condition, this.buildContext(stimulus), newConditionState())
  }

  /** @internal used by STIMULUS_EFFECTS */
  _resolveChoice(ev: Extract<StimulusEvent, { type: 'choice_made' }>, ctx: ReactionContext): boolean {
    const pending = ctx.state.pendingChoice
    const { choiceId, option } = ev.payload
    if (!pending || pending.choiceId !== choiceId) {
      this.warn(`choice_made "${choiceId}" with no matching pending choice`, ev)
      return false
    }
    const def = this.registry.choice(choiceId)
    const opt = def?.options[option]
    if (!def || !opt) {
      this.warn(`choice_made "${choiceId}" option ${option} not found`, ev)
      return false
    }
    applyChoice(def, opt, option, ctx, this.executor)
    return true
  }

  /** Emit NARRATIVE_EVENTS.WARNING (ignored input). */
  warn(message: string, stimulus?: unknown): void {
    this.bus.emit(NARRATIVE_EVENTS.WARNING, { message, stimulus })
  }

  private buildContext(stimulus?: StimulusEvent): ReactionContext {
    return {
      state: this._state,
      rules: this.rules,
      motifs: this.motifs,
      emit: (event, payload) => this.bus.emit(event, payload),
      now: this._state.time,
      stimulus,
    }
  }
}

// ─── Built-in store effects per stimulus (SCENARIO §5.4) ──────────────────────

const STIMULUS_EFFECTS: { [K in StimulusType]?: StimulusEffect<K> } = {
  visit_started: (ev, ctx) => {
    const { type, index } = ev.payload as StimulusPayloads['visit_started']
    ctx.state.visit = { type, index }
    appendLog(ctx.state, { kind: 'visit', label: type })
    // Countdown announced at the introduction (SCENARIO §4a, Opening writes visits_left = N).
    if (type === 'opening' && ctx.rules.pacing.kind === 'countdown') {
      ctx.state.counters[COUNTERS.visitsLeft] = ctx.rules.pacing.visits
    }
  },
  visit_ended: (ev, ctx) => {
    const { type } = ev.payload
    appendLog(ctx.state, { kind: 'visit_end', label: type })
    if ((type === 'zoo' || type === 'reception') && ctx.rules.pacing.kind === 'countdown') {
      const left = ctx.state.counters[COUNTERS.visitsLeft] ?? 0
      ctx.state.counters[COUNTERS.visitsLeft] = Math.max(0, left - 1)
    }
  },
  proximity_enter: (ev, ctx) => {
    const m = npc(ctx.state, ev.entityId)
    m.met = true
    m.lastSeenVisit = ctx.state.visit.index
  },
  dwell: (ev, ctx) => {
    const m = npc(ctx.state, ev.entityId)
    m.dwellSeconds = Math.max(m.dwellSeconds, ev.payload.seconds)
  },
  played_for: (ev, ctx, engine) => {
    const { motifId } = ev.payload
    if (!ctx.state.motifs.includes(motifId)) {
      engine.warn(`played_for: motif "${motifId}" is not held`, ev)
      return false
    }
    appendLog(ctx.state, { kind: 'play', npcId: ev.entityId, motifId })
  },
  choice_made: (ev, ctx, engine) => engine._resolveChoice(ev, ctx),
  // The finale begins; the verdict waits for the tape (N1: the concert word and the tape must count).
  concert_started: (ev, ctx) => {
    ctx.state.visit = { type: 'concert', index: ev.payload.index }
  },
  // The tape has ended. Idempotent: a second resolve with an outcome set does nothing, content included.
  concert_resolve: (_ev, ctx, engine) => {
    const s = ctx.state
    if (s.outcome) return false
    s.opus = assembleOpus(s)
    s.outcome = resolveConcert(s, ctx.rules, c => engine.evaluate(c))
    appendLog(s, { kind: 'concert', label: s.outcome.screen })
    ctx.emit(NARRATIVE_EVENTS.OUTCOME, s.outcome)
  },
}
