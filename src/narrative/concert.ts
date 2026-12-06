/**
 * Concert: opus assembly + declared-outcome resolution by mode (SCENARIO §3, §5.5).
 * normal = threshold on the expectation counter; easy = faction vote; hard = DLC, parked.
 */

import type { ConditionDef } from './engine/types'
import type { ModeRules } from './modes'
import type { NarrativeState, Opus, Outcome } from './store'
import { COUNTERS, FLAGS, counter } from './store'

export class ParkedError extends Error {}

/** The opus: motifs held (in the order gained), plus the user's melody; `replace` drops the motifs. */
export function assembleOpus(state: NarrativeState): Opus {
  const melody = state.opus.userMelody
  return {
    motifIds: melody?.mode === 'replace' ? [] : [...state.motifs],
    ...(melody ? { userMelody: melody } : {}),
  }
}

/** He never recorded: nothing was ever committed to the tape (SCENARIO: "a player who never recorded"). */
export function neverRecorded(opus: Opus): boolean {
  return !opus.userMelody
}

/**
 * The silent tape (SCENARIO § The silent concert, owner 2026-12-04): a recording with nothing chosen, i.e. a take
 * committed with no notes. Never recording is not silence (`neverRecorded`).
 */
export function isSilentTape(opus: Opus): boolean {
  return !!opus.userMelody && opus.userMelody.notes.length === 0
}

/** How well he is liked across the people he dealt with (owner, 2026-12-04): the sum of `relationship`, not the public mood. */
export function liking(state: Pick<NarrativeState, 'npcs'>): number {
  return Object.values(state.npcs).reduce((sum, m) => sum + m.relationship, 0)
}

/** expected − as-himself replies: the expectation signal. */
export function expectationScore(state: NarrativeState): number {
  return counter(state, COUNTERS.stance('expected')) - counter(state, COUNTERS.stance('himself'))
}

export function disclosureState(state: NarrativeState): Outcome['disclosure'] {
  if (state.enums.substrate === 'clone') return 'n/a'
  return state.flags[FLAGS.disclosureBroken] ? 'known' : 'hidden'
}

/**
 * Reads `state.opus` as the tape: assemble it first (`concert_resolve` does).
 *  - Never recorded: the blank-tape defeat in every mode, whatever motifs are held and however well he is liked; the
 *    rule's working (score, factions) is still computed.
 *  - A silent recording is not judged by the mode's rule: the hall takes the silence if he is liked (`liking` > 0), and
 *    defies it otherwise; no score or faction split.
 * @param evaluate a condition evaluator over the current state (faction verdicts are conditions).
 * @throws ParkedError for the hard-mode rule (DLC).
 */
export function resolveConcert(
  state: NarrativeState,
  rules: ModeRules,
  evaluate: (c: ConditionDef) => boolean,
): Outcome {
  const disclosure = disclosureState(state)
  const substrate = state.enums.substrate
  const rule = rules.outcome
  if (isSilentTape(state.opus) && rule.kind !== 'weighted_mood') {
    const liked = liking(state)
    const verdict = liked > 0 ? 'confirm' : 'defy'
    const silentS = state.opus.userMelody!.silenceS
    return { verdict, rule: rule.kind, disclosure, substrate, screen: `${verdict}:${disclosure}`, silent: true, liked, silentS }
  }
  const blank = neverRecorded(state.opus)
  const settle = (v: Outcome['verdict']): Outcome['verdict'] => (blank ? 'defy' : v)
  const tail = blank ? { empty: true as const } : {}
  switch (rule.kind) {
    case 'threshold': {
      const score = expectationScore(state)
      const verdict = settle(score >= rule.cutoff ? 'confirm' : 'defy')
      return { verdict, rule: 'threshold', disclosure, substrate, screen: `${verdict}:${disclosure}`, score, ...tail }
    }
    case 'faction_vote': {
      const factions = rule.factions.map(f => ({ id: f.id, label: f.label, confirms: evaluate(f.verdict) }))
      const yes = factions.filter(f => f.confirms).length
      const no = factions.length - yes
      const verdict = settle(yes > no ? 'confirm' : no > yes ? 'defy' : rule.tie)
      return { verdict, rule: 'faction_vote', disclosure, substrate, screen: `${verdict}:${disclosure}`, factions, ...tail }
    }
    case 'weighted_mood':
      throw new ParkedError('parked: hard mode (expectation weighted with public mood) ships with the DLC')
  }
}
