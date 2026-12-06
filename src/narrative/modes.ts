/**
 * Mode rules + visit scheduler (SCENARIO §3, §4, §4a, §5.5).
 *
 * Every per-mode choice is DATA in a ModeRuleSet, so the open questions of SCENARIO §8 (normal
 * mode's time pressure and stance hints) and the cutoffs / faction measures of §6 change by
 * editing a record, not code. Tags: [stated 2026-12-01] = owner decision; [proposal] = mine,
 * inert until the owner accepts it.
 */

import type { ConditionDef, EpisodeKind, Mode, VisitKind } from './engine/types'
import type { NarrativeState } from './store'
import { COUNTERS, FLAGS, counter } from './store'

/** open = visits keep coming until the player asks for the concert; countdown = N, announced. */
export type Pacing = { kind: 'open' } | { kind: 'countdown'; visits: number }

export interface Faction {
  id: string
  label: string
  /** The faction's verdict function, as data: it confirms when this condition passes. */
  verdict: ConditionDef
}

export type OutcomeRule =
  /** normal: (stance.expected − stance.himself) ≥ cutoff → confirm. */
  | { kind: 'threshold'; cutoff: number }
  /** easy: each faction judges; the majority decides; `tie` settles an even split. */
  | { kind: 'faction_vote'; factions: Faction[]; tie: 'confirm' | 'defy' }
  /** hard: expectation weighted with public mood — DLC, parked (SCENARIO §7). */
  | { kind: 'weighted_mood' }

export interface ModeRules {
  pacing: Pacing
  /** Show each tone choice's stance label. */
  stanceHints: boolean
  outcome: OutcomeRule
  /** Order public visit types are drawn in, cycled when the stream outruns it. */
  visitOrder: VisitKind[]
}

export type ModeRuleSet = Record<Mode, ModeRules>

/** Zoo before reception: SCENARIO §4a [inferred], the slice order. */
const SLICE_ORDER: VisitKind[] = ['zoo', 'reception']

/** [proposal] factions and cutoffs: placeholders for the owner's measures (SCENARIO §6). */
export const EASY_FACTIONS: Faction[] = [
  // critics hear the tape: something is on it, and lived + own ≥ record on it  [proposal] (N1, D1-A)
  { id: 'critics', label: 'Critics',
    verdict: { kind: 'all', conditions: [
      { kind: 'tape_count', cmp: { op: 'gte', value: 1 } },
      { kind: 'tape_count', source: ['lived', 'own'], minus: 'record', cmp: { op: 'gte', value: 0 } },
    ] } },
  // listeners follow the room: public mood not negative  [proposal]
  { id: 'listeners', label: 'Listeners',
    verdict: { kind: 'counter_cmp', key: COUNTERS.publicMood, cmp: { op: 'gte', value: 0 } } },
  // the lab wants the legend it sells: expected replies ≥ as-himself replies  [proposal]
  { id: 'lab', label: 'The lab',
    verdict: { kind: 'counter_diff', a: COUNTERS.stance('expected'), b: COUNTERS.stance('himself'),
      cmp: { op: 'gte', value: 0 } } },
]

export const DEFAULT_MODE_RULES: ModeRuleSet = {
  easy: {
    pacing: { kind: 'open' },                       // [stated 2026-12-01] open-ended is the easy end
    stanceHints: true,                              // [stated 2026-12-01] easy shows the stance
    outcome: { kind: 'faction_vote', factions: EASY_FACTIONS, tie: 'defy' },  // rule [stated]; data [proposal]
    visitOrder: SLICE_ORDER,
  },
  normal: {
    pacing: { kind: 'countdown', visits: 2 },       // [proposal] SCENARIO §8 open; slice = one zoo + one reception
    stanceHints: false,                             // [proposal] SCENARIO §8 open
    outcome: { kind: 'threshold', cutoff: 0 },      // rule [stated]; cutoff [proposal]
    visitOrder: SLICE_ORDER,
  },
  hard: {
    pacing: { kind: 'countdown', visits: 2 },       // [stated] countdown; N [proposal]
    stanceHints: false,                             // [stated 2026-12-01] hard gives no hints
    outcome: { kind: 'weighted_mood' },             // [stated] DLC — resolveConcert throws "parked"
    visitOrder: SLICE_ORDER,
  },
}

export function rulesFor(state: NarrativeState, set: ModeRuleSet = DEFAULT_MODE_RULES): ModeRules {
  return set[state.enums.mode]
}

// ─── Visit scheduler ──────────────────────────────────────────────────────────

export interface Episode {
  kind: EpisodeKind
  /** Public visits begun so far, counting this one if it is a visit. Payload of visit_started. */
  index: number
}

/**
 * The next episode after the current one (state.visit), or null after the concert.
 * Pure: reads the store, writes nothing. Sequence: Opening → (Resident → Visit)* → Resident → Concert.
 *
 * - countdown: the concert follows the resident episode in which visits_left reached 0
 *   (visits_left is set at the opening and decremented when a public visit ends).
 * - open: visits keep coming, cycling visitOrder, until flag `concert_requested` is set.
 */
export function nextEpisode(state: NarrativeState, rules: ModeRules): Episode | null {
  const { type, index } = state.visit
  switch (type) {
    case null:
      return { kind: 'opening', index: 0 }
    case 'opening':
    case 'zoo':
    case 'reception':
      return { kind: 'resident', index }
    case 'resident': {
      if (concertDue(state, rules)) return { kind: 'concert', index: index + 1 }
      const order = rules.visitOrder
      if (order.length === 0) throw new Error('visitOrder is empty')
      return { kind: order[index % order.length], index: index + 1 }
    }
    case 'concert':
      return null
  }
}

export function concertDue(state: NarrativeState, rules: ModeRules): boolean {
  return rules.pacing.kind === 'countdown'
    ? counter(state, COUNTERS.visitsLeft) <= 0
    : state.flags[FLAGS.concertRequested] === true
}

/** The player asks for the concert (open-ended pacing). Takes effect at the next resident → next. */
export function requestConcert(state: NarrativeState): void {
  state.flags[FLAGS.concertRequested] = true
}
