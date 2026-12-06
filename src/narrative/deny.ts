/**
 * Deny slice 1 (Q64, Q65, owner 2026-12-05): the game can be lost inside a conversation. The Opening's compliance
 * check (`Line.deny`, `episodes/labInterview.ts`) disables him on a no to every one of the Doctor's lines, after one
 * warning; this writes the losing outcome, and the scene shows the end card at once.
 *
 * Headless: no three / DOM.
 */
import { appendLog, type NarrativeState, type Outcome } from './store'
import { rulesFor } from './modes'

export const DISABLED_SCREEN = 'disabled'

/**
 * The losing outcome: `ending: 'disabled'` with its cause. A declared outcome is never replaced (returns the one there
 * is). `verdict` is `defy` and `rule` the mode's, so the `Outcome` contract holds; nobody judged a tape.
 */
export function disableHim(state: NarrativeState, cause: { episode: string; line: string }): Outcome {
  if (state.outcome) return state.outcome
  const substrate = state.enums.substrate
  state.outcome = {
    verdict: 'defy',
    rule: rulesFor(state).outcome.kind === 'faction_vote' ? 'faction_vote' : 'threshold',
    disclosure: substrate === 'ai' ? 'hidden' : 'n/a',
    substrate,
    screen: DISABLED_SCREEN,
    ending: 'disabled',
    cause,
  }
  appendLog(state, { kind: 'custom', label: `disabled: ${cause.episode}` })
  return state.outcome
}
