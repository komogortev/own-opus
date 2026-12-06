/**
 * The branch register at run time (`content/branches.ts`): the seams that resolve a branch write one `branch` event to
 * `state.log`, labelled `<branch>:<resolution>`. Nothing else changes: no flag, counter or motif is written here, and
 * no reader of the log looks for `branch` events but the register's own checks.
 *
 * Headless: no three / DOM.
 */
import { BRANCHES, type Branch, type BranchKey, type ChoiceMatch, type ResolutionTag } from './content/branches'
import type { Stance } from './engine/types'
import { appendLog, type NarrativeEvent, type NarrativeState } from './store'

export interface BranchDetail {
  choiceId?: string
  option?: number
  npcId?: string
}

const KEYS: ReadonlySet<string> = new Set(BRANCHES.flatMap((b) => b.resolutions.map((r) => `${b.id}:${r.id}`)))

/** Write `key` to the log. A key the register does not hold throws: a seam must name a registered resolution. */
export function logBranch(state: NarrativeState, key: BranchKey, d: BranchDetail = {}): NarrativeEvent {
  if (!KEYS.has(key)) throw new Error(`branch register: no resolution ${key}`)
  return appendLog(state, { kind: 'branch', label: key, ...d })
}

/** The run's start: the secret draw (B1) and the mode (B2). Returns `state` (so it wraps `createState`). */
export function logRunStart(state: NarrativeState): NarrativeState {
  logBranch(state, `B1:${state.enums.substrate}` as BranchKey)
  if (state.enums.mode !== 'hard') logBranch(state, `B2:${state.enums.mode}` as BranchKey)
  return state
}

/** The Opening ended (B3:leave): the interview's `onComplete`, whether the last yes or the Doctor's return (`rebind`) ended it. */
export function logOpeningLeft(state: NarrativeState): void {
  logBranch(state, 'B3:leave')
}

export interface AnswerFacts {
  option: number
  stance?: Stance
  tag?: ResolutionTag
}

/** A tag outranks an option or a stance: the journalist's machine reply is also a "himself" reply, and it is the machine one. */
const score = (m: ChoiceMatch): number => m.choice.length + 100 * (+(m.option !== undefined) + +(m.stance !== undefined) + 2 * +(m.tag !== undefined))

/** The resolution a dialogue answer takes: the most specific `on` that fits, or null. */
export function resolveChoice(choiceId: string, a: AnswerFacts, rows: readonly Branch[] = BRANCHES): BranchKey | null {
  let best: { key: string; s: number } | null = null
  for (const b of rows) {
    if (b.status !== 'built') continue
    for (const r of b.resolutions) {
      const m = r.on
      if (!m || !choiceId.startsWith(m.choice)) continue
      if ((m.option !== undefined && m.option !== a.option) || (m.stance !== undefined && m.stance !== a.stance) || (m.tag !== undefined && m.tag !== a.tag)) continue
      const s = score(m)
      if (!best || s > best.s) best = { key: `${b.id}:${r.id}`, s }
    }
  }
  return (best?.key as BranchKey | undefined) ?? null
}

/** Log the resolution `choiceId` takes; returns the key, or null when no row claims it (the caller reports it). */
export function logChoice(state: NarrativeState, choiceId: string, a: AnswerFacts, npcId?: string): BranchKey | null {
  const key = resolveChoice(choiceId, a)
  if (key) logBranch(state, key, { choiceId, option: a.option, ...(npcId ? { npcId } : {}) })
  return key
}

/** The row that presents `choiceId` (a prefix of one of its resolutions' `on.choice`), or null: unregistered. */
export function branchOfChoice(choiceId: string, rows: readonly Branch[] = BRANCHES): Branch | null {
  return rows.find((b) => b.resolutions.some((r) => r.on && choiceId.startsWith(r.on.choice))) ?? null
}

/** The register check on a presented choice: null when a row claims it, else the problem to report. */
export function unregisteredChoice(choiceId: string, rows: readonly Branch[] = BRANCHES): string | null {
  return branchOfChoice(choiceId, rows) ? null : `branch register: choice ${choiceId} is presented but no branch claims it`
}

/** The resolutions a run took, in order (`<branch>:<resolution>`). */
export function branchesTaken(log: readonly NarrativeEvent[]): string[] {
  return log.filter((e) => e.kind === 'branch').map((e) => e.label!)
}
