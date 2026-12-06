/**
 * The Opening's interview as the scene and the headless playthrough both build it. Since Q131 (owner 2026-12-05, option
 * A; playthrough N5) it is the Doctor's greeting alone: answering it (OK, or OK after her detail) ends the Opening and
 * logs B3:leave. The chain (O86) and the 3-yes exit are gone; everything after the greeting waits for E in the first
 * roam (`PhaseTalk`), where her compliance check (Q64, B21) now runs: `denyHandler` is shared with it.
 */
import { logBranch, logOpeningLeft } from '@/narrative/branchLog'
import { disableHim } from '@/narrative/deny'
import type { ChoicePresentedPayload } from '@/narrative/engine/types'
import type { NarrativeState } from '@/narrative/store'
import { LabInterview, type DenyStep } from './labInterview'
import type { Line } from './personnel'

export interface OpeningInterviewOptions {
  present: (p: ChoicePresentedPayload) => void
  state: () => NarrativeState
  /** A line was put to `npcId` (the speaker turns to him). */
  asked?: (npcId: string) => void
  /** A counted answer (the speaker's reaction). */
  answered?: (npcId: string, line: Line, option: number) => void
  /** The Opening's exit: her greeting answered, the Doctor on board. Called after B3:leave is logged. */
  left: () => void
  /** The fatal no (Q64): called after the losing outcome is written; `npcId`: who stopped the trial (the capture beat). */
  lost: (npcId: string) => void
}

export function openingInterview(o: OpeningInterviewOptions): LabInterview {
  return new LabInterview({
    present: o.present,
    onAsk: (id) => o.asked?.(id),
    onAnswer: (id, line, option) => o.answered?.(id, line, option),
    followUps: true, // N1: "Can I ask more?" brings the Doctor's detail next
    endWhenHeard: true, // Q131 A: the greeting ends it
    goal: Infinity, // no yes count (the hint shows none)
    onComplete: () => (logOpeningLeft(o.state()), o.left()),
    onDeny: denyHandler(o.state, 'Opening', o.lost),
  })
}

/** The Doctor's compliance check (Q64): B21 comply / warned / disabled; the fatal no writes the losing outcome (Q65) and hands over to `lost`. */
export function denyHandler(state: () => NarrativeState, episode: string, lost: (npcId: string) => void): (step: DenyStep, npcId: string, line: Line) => void {
  return (step, npcId, line) => {
    logBranch(state(), `B21:${step}`, { npcId })
    if (step !== 'disabled') return
    disableHim(state(), { episode, line: line.text })
    lost(npcId)
  }
}
export type { LabInterview }
