/**
 * Narrative engine — shared types, interfaces, and event name constants.
 *
 * Source: copied from three-dreams `src/reaction/types.ts` at three-dreams
 * commit f86eade (src/reaction last changed in 1a30047), then extended for the station
 * scenario (docs/SCENARIO.md §5.2–§5.4). The verbatim copy is commit 68865e6 on
 * slice/narrative; `git diff 68865e6 -- src/narrative/engine` shows every change.
 *
 * Changes against the source:
 * - `phase_is` is gone (three-dreams' GamePhase does not exist here); use `enum_is` / `visit_is`.
 * - every ReactionEntry carries a stable `id`: `once` / `cooldown` state lives in the store,
 *   keyed by that id, so it survives save/load (§5.5). The source kept it in a WeakMap.
 * - stimuli carry typed payloads (`StimulusPayloads`).
 * - ReactionContext reads and writes the serialisable NarrativeState instead of flag callbacks.
 *
 * Stimulus → Condition → Reaction stays the single dispatch path. No three / Rapier imports.
 */

import type { NarrativeState } from '../store'
import type { ModeRules } from '../modes'
import type { MotifRegistry } from '../motifs'

// ─── Scenario vocabulary ──────────────────────────────────────────────────────

export type Mode = 'easy' | 'normal' | 'hard'
export type Substrate = 'clone' | 'ai'
export type Stance = 'expected' | 'himself' | 'evasive'
export const STANCES: readonly Stance[] = ['expected', 'himself', 'evasive']
/** One segment of station time (SCENARIO §4a). Zoo, reception and concert are public visits. */
export type EpisodeKind = 'opening' | 'resident' | 'zoo' | 'reception' | 'concert'
export type VisitKind = 'zoo' | 'reception'
export type MotifSource = 'record' | 'lived' | 'own'

/** The entity id episode-level stimuli are addressed to (`visit_*`, `concert_started`). */
export const EPISODE_ENTITY = 'episode'

// ─── Stimulus ─────────────────────────────────────────────────────────────────

/**
 * Every trigger input that can wake a registered reaction. Payload shape per type is in
 * StimulusPayloads; the station side's contract is documented at the top of ../index.ts.
 */
export interface StimulusPayloads {
  proximity_enter: undefined   // player entered the NPC's trigger radius (entityId = npc)
  proximity_exit:  undefined   // player left it
  interact:        undefined
  look_at:         undefined
  scene_entered:   undefined
  flag_changed:    { key: string; value: boolean }
  custom:          { name: string; data?: unknown }
  /** Fires for EVERY episode, opening and resident included; `type` says which. entityId = 'episode'. */
  visit_started:   { type: EpisodeKind; index: number }
  visit_ended:     { type: EpisodeKind; index: number }
  /** Continuous seconds near the NPC in this stay, emitted when a threshold is crossed. */
  dwell:           { seconds: number }
  /** A held motif was performed for the NPC (entityId = npc). */
  played_for:      { motifId: string }
  /** The player answered a presented choice (entityId = the choice's speaker). */
  choice_made:     { choiceId: string; option: number }
  /** The finale begins (sets the visit; the outcome waits for the tape). entityId = 'episode'. */
  concert_started: { index: number }
  /**
   * The tape has ended: opus assembled, outcome resolved, OUTCOME emitted. Idempotent: once an outcome is set, a
   * second emit does nothing (N1, docs/specs/narrative-release.md §N1.1). entityId = 'episode'.
   */
  concert_resolve: { index: number }
}

export type StimulusType = keyof StimulusPayloads

export const STIMULUS_TYPES: readonly StimulusType[] = [
  'proximity_enter', 'proximity_exit', 'interact', 'look_at', 'scene_entered', 'flag_changed',
  'custom', 'visit_started', 'visit_ended', 'dwell', 'played_for', 'choice_made', 'concert_started',
  'concert_resolve',
]

type StimulusOf<K extends StimulusType> = {
  type: K
  /** The entity that receives this stimulus (registry lookup key). */
  entityId: string
  /** Who or what caused it — 'player', another entityId, or omitted. */
  sourceId?: string
} & (StimulusPayloads[K] extends undefined
  ? { payload?: undefined }
  : { payload: StimulusPayloads[K] })

export type StimulusEvent = { [K in StimulusType]: StimulusOf<K> }[StimulusType]

// ─── Conditions ───────────────────────────────────────────────────────────────

export type Cmp =
  | { op: 'gte' | 'lte' | 'eq'; value: number }
  | { op: 'between'; min: number; max: number }

export type NpcNumericField =
  | 'relationship' | 'threadStage' | 'dwellSeconds' | 'lastSeenVisit'
  | 'stance.expected' | 'stance.himself' | 'stance.evasive'

/**
 * Guards evaluated before a reaction fires. An entry's array is an implicit AND;
 * `any` gives OR without duplicating entries.
 */
export type ConditionDef =
  | { kind: 'flag_is';      key: string; value: boolean }
  | { kind: 'once' }
  | { kind: 'cooldown';     seconds: number }
  | { kind: 'not';          condition: ConditionDef }
  | { kind: 'any';          conditions: ConditionDef[] }
  | { kind: 'all';          conditions: ConditionDef[] }
  | { kind: 'counter_cmp';  key: string; cmp: Cmp }
  /** counters[a] − counters[b] compared, e.g. the expectation signal. */
  | { kind: 'counter_diff'; a: string; b: string; cmp: Cmp }
  | { kind: 'enum_is';      key: string; value: string }
  | { kind: 'has_motif';    id: string }
  | { kind: 'motif_count';  source?: MotifSource; tag?: string; cmp: Cmp }
  /**
   * Counts what is on the TAPE (`state.opus`, assembled at resolve time), not the motifs held: motifs of `source`
   * (one or several; default all) minus motifs of `minus`. A user melody with notes counts as one `own`.
   */
  | { kind: 'tape_count';   source?: MotifSource | MotifSource[]; minus?: MotifSource | MotifSource[]; cmp: Cmp }
  | { kind: 'npc_cmp';      npcId: string; field: NpcNumericField; cmp: Cmp }
  | { kind: 'npc_is';       npcId: string; field: 'met' | 'knowsAi'; value: boolean }
  | { kind: 'thread_stage'; npcId: string; cmp: Cmp }
  | { kind: 'visit_is';     type?: EpisodeKind; index?: number }
  /** Reads the current stimulus payload (e.g. choice_made.choiceId). */
  | { kind: 'payload_is';   key: string; value: string | number | boolean }
  | { kind: 'payload_cmp';  key: string; cmp: Cmp }

// ─── Reactions ────────────────────────────────────────────────────────────────

export type ReactionDef =
  | DialogReactionDef
  | AnimationReactionDef
  | SetFlagReactionDef
  | EmitReactionDef
  | SequenceReactionDef
  | WaitReactionDef
  | ChoiceReactionDef
  | AddCounterReactionDef
  | SetCounterReactionDef
  | SetEnumReactionDef
  | GrantMotifReactionDef
  | AdvanceThreadReactionDef
  | NpcMemoryReactionDef
  | LogEventReactionDef
  | OpenViewReactionDef

/** What a choice option may apply: anything immediate (no nested choice or sequence). */
export type EffectDef = Exclude<ReactionDef, SequenceReactionDef | ChoiceReactionDef>

/** Emits REACTION_EVENTS.DIALOG_START; the UI renders it. */
export interface DialogReactionDef {
  kind: 'dialog'
  speakerId: string
  lines: DialogLine[]
}

export interface DialogLine {
  text: string
  autoAdvanceSeconds?: number
  animationClip?: string
  mood?: 'neutral' | 'sad' | 'happy' | 'angry' | 'fearful'
}

/** Emits REACTION_EVENTS.PLAY_ANIMATION; the pawn layer drives the mixer. */
export interface AnimationReactionDef {
  kind: 'animation'
  entityId: string
  clipName?: string
  clipIndex?: number
  loop?: boolean
  transient?: boolean
}

export interface SetFlagReactionDef { kind: 'set_flag'; key: string; value: boolean }

/** Escape hatch: emits an arbitrary event on the engine's bus. */
export interface EmitReactionDef { kind: 'emit'; event: string; payload?: unknown }

/** Ordered steps with delays, driven by tick(); one level of nesting. */
export interface SequenceReactionDef { kind: 'sequence'; steps: SequenceStep[] }

export interface SequenceStep {
  reaction: Exclude<ReactionDef, SequenceReactionDef>
  delaySeconds?: number
}

export interface WaitReactionDef { kind: 'wait'; seconds: number }

/**
 * Tone choice (SCENARIO §4 verbs). 2–3 options, each carrying a stance. The stance is
 * always recorded; its label is shown only where the mode's `stanceHints` is true.
 * `id` must be unique across the content pack (it keys the pending choice in saves).
 */
export interface ChoiceReactionDef {
  kind: 'choice'
  id: string
  speakerId: string
  prompt: string
  options: ChoiceOption[]
}

export interface ChoiceOption {
  text: string
  stance: Stance
  effects?: EffectDef[]
}

export interface AddCounterReactionDef { kind: 'add_counter'; key: string; delta: number }
export interface SetCounterReactionDef { kind: 'set_counter'; key: string; value: number }
/** `mode` and `substrate` are refused: the draw and the difficulty are not story-writable. */
export interface SetEnumReactionDef { kind: 'set_enum'; key: string; value: string }
/** Adds a motif from the registry to the held set; logs it. `from` overrides the registry's. */
export interface GrantMotifReactionDef { kind: 'grant_motif'; motifId: string; from?: string }
/** Raises an NPC's thread stage to `to` (never lowers it); logs the stage. */
export interface AdvanceThreadReactionDef { kind: 'advance_thread'; npcId: string; to: number }

export interface NpcMemoryReactionDef {
  kind: 'npc_memory'
  npcId: string
  set?: { met?: boolean; knowsAi?: boolean; relationship?: number }
  add?: { relationship?: number }
}

/** `branch`: the label is a branch register key (`content/branches.ts`) and the event is a `branch` event. */
export interface LogEventReactionDef { kind: 'log_event'; label: string; npcId?: string; branch?: true }
/** Sets flag `view.<viewId>` and emits NARRATIVE_EVENTS.OPEN_VIEW (e.g. the observation deck). */
export interface OpenViewReactionDef { kind: 'open_view'; viewId: string }

// ─── Registry entry ───────────────────────────────────────────────────────────

export interface ReactionEntry {
  /** Stable, pack-unique id: keys this entry's once/cooldown state in the store. */
  id: string
  conditions: ConditionDef[]
  reaction: ReactionDef
  /** Higher first; the first passing entry fires unless `stopPropagation: false`. */
  priority?: number
  stopPropagation?: boolean
}

// ─── Reaction context ─────────────────────────────────────────────────────────

export interface ReactionContext {
  state: NarrativeState
  rules: ModeRules
  motifs: MotifRegistry
  emit(event: string, payload?: unknown): void
  /** Story time in seconds (state.time) — cooldowns read it. */
  now: number
  /** The stimulus being handled, if any (payload_* conditions read it). */
  stimulus?: StimulusEvent
}

// ─── Bus event names ──────────────────────────────────────────────────────────

export const REACTION_EVENTS = {
  DIALOG_START:      'reaction:dialog-start',
  DIALOG_LINE:       'reaction:dialog-line',
  DIALOG_END:        'reaction:dialog-end',
  DIALOG_ADVANCE:    'reaction:dialog-advance',
  PLAY_ANIMATION:    'reaction:play-animation',
  SEQUENCE_START:    'reaction:sequence-start',
  SEQUENCE_END:      'reaction:sequence-end',
} as const

/** Outbound events the narrative layer adds (UI and station subscribe). */
export const NARRATIVE_EVENTS = {
  /** Payload: ChoicePresentedPayload. Stance labels present only when the mode shows hints. */
  CHOICE_PRESENTED: 'narrative:choice-presented',
  /** Payload: { choiceId, option, stance }. */
  CHOICE_RESOLVED:  'narrative:choice-resolved',
  /** Payload: { motifId }. */
  MOTIF_GRANTED:    'narrative:motif-granted',
  /** Payload: { viewId } — the station opens the place / view. */
  OPEN_VIEW:        'narrative:open-view',
  /** Payload: Outcome (../concert). */
  OUTCOME:          'narrative:outcome',
  /** Payload: { message, stimulus? } — ignored input, e.g. choice_made with no pending choice. */
  WARNING:          'narrative:warning',
} as const

export type ReactionEventName = (typeof REACTION_EVENTS)[keyof typeof REACTION_EVENTS]

export interface DialogStartPayload { speakerId: string; lines: DialogLine[] }

export interface PlayAnimationPayload {
  entityId: string
  clipName?: string
  clipIndex?: number
  loop: boolean
  transient: boolean
}

export interface ChoicePresentedPayload {
  choiceId: string
  speakerId: string
  prompt: string
  /** `stance` is set only when the mode's stanceHints is true. */
  options: { index: number; text: string; stance?: Stance }[]
}
