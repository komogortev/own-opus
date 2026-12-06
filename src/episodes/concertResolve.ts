/**
 * The Concert's spoken order (N1, docs/specs/narrative-release.md §N1.1, §N1.5), headless so the order is tested:
 *
 *   tape starts at the stage → what is on the tape (`describeOpus`, once) → his recognition lines (record motifs)
 *   tape ends → the verdict resolves (`concert_resolve`) → the maker's bow (on confirm) → the hall's reaction
 *
 * The bow and the hall read the outcome, so resolving first is the whole fix for "the verdict ignores the concert"
 * (gap G1): the concert word and the tape are in by then. The scene pushes what these return onto its line queue.
 */
import type { CastId } from '@/characters/cast'
import { assembleOpus } from '@/narrative/concert'
import { logBranch } from '@/narrative/branchLog'
import { INNER_VOICE, makersBow, recognitionLines } from '@/narrative/content/playbackContent'
import { CONCERT_REACTIONS, describeOpus } from '@/narrative/content/visitContent'
import type { MotifRegistry } from '@/narrative/motifs'
import type { NarrativeState, Outcome } from '@/narrative/store'
import type { QueuedLine } from './lineQueue'
import { recurringConcertLines } from '@/narrative/content/threads'

export interface ConcertFlowOptions {
  wiring: { resolveConcert(): Outcome | null }
  state: () => NarrativeState
  motifs: MotifRegistry
  /** A cast id's on-screen title (`castEntry(id).title`). */
  title: (id: CastId) => string
}

/** What the hall says after the bow. */
export function hallLines(outcome: Outcome | null, title: (id: CastId) => string): QueuedLine[] {
  if (!outcome) return []
  return CONCERT_REACTIONS[outcome.verdict].map((l) => ({ speaker: title(l.speaker), text: l.text }))
}

/** The cue on the bow's stage direction: the scene stands the Doctor up and bows him as the line shows. */
export const BOW_CUE = 'bow'
/** Show time for his inner lines while the tape plays, ms: up until the next line or past the tape's end. */
export const TAPE_LINE_MS = 6000

export class ConcertFlow {
  private played = false
  private ended = false
  /** The verdict resolved at the tape's end (null before, or when nothing resolved). */
  outcome: Outcome | null = null

  constructor(private readonly o: ConcertFlowOptions) {}

  /** The tape starts at the stage: the opus described, then his recognition lines. Once per concert. */
  onPlay(): QueuedLine[] {
    if (this.played) return []
    this.played = true
    if (!this.o.state().opus.userMelody) logBranch(this.o.state(), 'B14:blank') // never recorded: the blank tape
    const opus = assembleOpus(this.o.state())
    return [
      { speaker: INNER_VOICE, text: describeOpus(opus, this.o.motifs.all()), ms: TAPE_LINE_MS },
      ...(opus.userMelody?.notes.length ? recognitionLines(opus, this.o.motifs) : []).map((text) => ({ speaker: INNER_VOICE, text, ms: TAPE_LINE_MS })),
    ]
  }

  /** The tape has ended: resolve the verdict, then the bow (it reads the outcome), then the hall. Once per concert. */
  onEnd(): QueuedLine[] {
    if (this.ended) return []
    this.ended = true
    const outcome = this.o.wiring.resolveConcert()
    this.outcome = outcome
    // The stage direction ("[The Doctor rises …]") is acted: it carries the bow cue.
    const bow = makersBow(outcome).map((l): QueuedLine => ({ speaker: this.o.title(l.speaker), text: l.text, ...(l.text.startsWith('[') ? { cue: BOW_CUE } : {}) }))
    // N4: the recurring visitors' last stage, keyed to how far each thread got.
    const recurring = outcome ? recurringConcertLines(this.o.state()).map((l) => ({ speaker: this.o.title(l.speaker), text: l.text })) : []
    return [...bow, ...hallLines(outcome, this.o.title), ...recurring]
  }
}
