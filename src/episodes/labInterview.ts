/**
 * Staff conversations through the choice dialog (owner 2026-12-02). Each person has a list of lines; walking up to
 * them asks their next line. Two uses:
 *  - the Opening's exit condition: the Doctor and the historian (the technician is on her round, O42) greet and
 *    introduce; a "yes" moves that person on to the next line, a "no" counts and they ask again on the next approach;
 *    YES_TO_LEAVE yes answers end the Opening (the director's `complete()`), which opens the free roam;
 *  - the free roam's "additional conversation": any answer moves on, nothing gates.
 * Headless: no DOM, no three. The scene feeds `approach(npcId)` from the crowd's `near:<npcId>` stimulus and routes
 * choices with this instance's prefix to `answer()`.
 */
import type { ChoicePresentedPayload } from '@/narrative/engine/types'
import type { Line } from './personnel'

export const YES_TO_LEAVE = 3
/** The Opening's prefix (the roam talk uses its own). */
export const CHOICE_PREFIX = 'lab:'

export interface InterviewCounts {
  interactions: number
  yes: number
  no: number
}

export interface Speaker {
  npcId: string
  /** Who this is, whatever body they are in (a personnel id): `rebind` follows them to a new body. Absent: the body. */
  who?: string
  /** The end waits for them: while `rebind` finds them off board, the goal cannot be reached (needs `who`). */
  endNeeds?: true
  /** Shown as the dialog's speaker. */
  speaker: string
  lines: readonly Line[]
}

/** Deny slice 1 (Q64): what a compliance line's answer did. `comply`: the first yes ends the check. */
export type DenyStep = 'comply' | 'warned' | 'disabled'

export interface LabInterviewOptions {
  present: (p: ChoicePresentedPayload) => void
  /** Every counted answer, with the line it answered (e.g. a line that grants a motif). */
  onAnswer?: (npcId: string, line: Line, option: number) => void
  /** A line was put to `npcId` (the speaker turns to him: Opening pass T-A). */
  onAsk?: (npcId: string) => void
  /** Called once, when the yes count reaches the goal. */
  onComplete?: () => void
  /** Yes answers that complete it (Infinity: never, the roam talk). */
  goal?: number
  /** true: any answer moves the person on (the roam talk); false: only a yes does. */
  anyAnswerAdvances?: boolean
  prefix?: string
  /** What a line says now, read as it is put (default: its `text`). */
  wording?: (line: Line) => string
  /** False: the line is held for now; nothing of this person's is asked until it is ready. */
  ready?: (line: Line) => boolean
  /**
   * O86 (owner 2026-12-05): after a yes, the same person's next line is put at once, so her questions run as one chain
   * without the dialog closing between them. A no ends the chain (the line waits for the next approach: never a loop).
   */
  chain?: boolean
  /**
   * Deny slice 1 (Q64): a compliance line (`Line.deny`) was answered: `comply` (his first yes to the speaker's
   * compliance lines), `warned` (the warning is put), `disabled` (the fatal no: the interview stops; the game is lost).
   */
  onDeny?: (step: DenyStep, npcId: string, line: Line) => void
  /**
   * N1 (2026-12-05): a line's `followUp` is put next, after the answer it waits for (the Opening). Off: the caller
   * inserts follow-ups into the list it gave (`PhaseTalk` keeps its own queues).
   */
  followUps?: boolean
  /**
   * Q131 (owner 2026-12-05, option A): it completes when he has answered every line of each `endNeeds` speaker (the
   * Doctor's greeting, and her detail if he asked for it), not on the yes count.
   */
  endWhenHeard?: boolean
}

export class LabInterview {
  readonly counts: InterviewCounts = { interactions: 0, yes: 0, no: 0 }
  private readonly staff = new Map<string, { who?: string; endNeeds?: true; speaker: string; lines: readonly Line[]; next: number; complied?: true; warned?: true }>()
  /** Someone the end needs is off board. */
  private away = false
  private asking: string | null = null
  private active = false
  private completed = false
  private readonly goalN: number
  private readonly prefix: string
  /** Opening pass T-A: the others wait (no marker, no line) until this person's first line is answered. */
  private first: string | null = null
  private readonly answered = new Map<string, Line[]>()

  constructor(private readonly o: LabInterviewOptions) {
    this.goalN = o.goal ?? YES_TO_LEAVE
    this.prefix = o.prefix ?? CHOICE_PREFIX
  }

  get isActive(): boolean {
    return this.active
  }

  get done(): boolean {
    return this.completed
  }

  /** A line is out and waiting for its answer. */
  get busy(): boolean {
    return this.asking !== null
  }

  get goal(): number {
    return this.goalN
  }

  get choicePrefix(): string {
    return this.prefix
  }

  /** Who talks now, with their lines; `first`: who speaks before the others. Resets the counts. */
  begin(staff: readonly Speaker[], first?: string): void {
    this.staff.clear()
    this.first = first && staff.some((s) => s.npcId === first) ? first : null
    for (const s of staff) this.staff.set(s.npcId, { who: s.who, endNeeds: s.endNeeds, speaker: s.speaker, lines: s.lines, next: 0 })
    this.away = false
    Object.assign(this.counts, { interactions: 0, yes: 0, no: 0 })
    this.answered.clear()
    this.asking = null
    this.completed = false
    this.active = true
  }

  /**
   * The bodies changed (a shift change, a time skip): each speaker's lines, answers, turn and open question move to the
   * body `bodyOf(who)` names now. Someone not on board keeps the old id (he can still catch them on their way out). An
   * end that was waiting for someone happens once they are back.
   */
  rebind(bodyOf: (who: string) => string | undefined): void {
    for (const [old, s] of [...this.staff]) {
      const now = s.who === undefined ? undefined : bodyOf(s.who)
      if (!now || now === old) continue
      this.staff.delete(old)
      this.staff.set(now, s)
      const heard = this.answered.get(old)
      this.answered.delete(old)
      if (heard) this.answered.set(now, heard)
      if (this.first === old) this.first = now
      if (this.asking === old) this.asking = now
    }
    this.away = [...this.staff.values()].some((s) => s.endNeeds && s.who !== undefined && !bodyOf(s.who))
    this.completeIfDue()
  }

  stop(): void {
    this.active = false
    this.asking = null
  }

  /** True when `npcId` has a line waiting for him (nothing is asked; the marker and the interact hint read it). */
  has(npcId: string): boolean {
    if (!this.active || this.completed) return false
    const s = this.staff.get(npcId)
    return !!s && s.next < s.lines.length && this.mayAsk(npcId) && this.isReady(s.lines[s.next]!)
  }

  /** The lines each person has had put to him and answered, in order (`next` counts yes answers only). */
  heard(npcId: string): readonly Line[] {
    return this.answered.get(npcId) ?? []
  }


  private isReady(line: Line): boolean {
    return this.o.ready?.(line) ?? true
  }

  /** Named after the person where known, so an answer still lands after a `rebind`. */
  private choiceIdFor(npcId: string): string {
    return `${this.prefix}${this.staff.get(npcId)?.who ?? npcId}`
  }

  private mayAsk(npcId: string): boolean {
    // Owner 2026-12-04: the Opening waits for the Doctor, so nobody puts the line whose yes would end it while she is away.
    if (this.away && this.counts.yes >= this.goalN - 1) return false
    return this.first === null || npcId === this.first
  }

  private completeIfDue(): void {
    if (!this.active || this.completed || this.away) return
    if (this.o.endWhenHeard) {
      const needed = [...this.staff.values()].filter((s) => s.endNeeds)
      if (!needed.length || needed.some((s) => s.next < s.lines.length)) return
    } else if (this.counts.yes < this.goalN) return
    this.completed = true
    this.active = false
    this.o.onComplete?.()
  }

  /** He pressed interact at a body (owner 2026-12-03: no longer on proximity). Returns true when a line was put to him. */
  approach(npcId: string): boolean {
    if (!this.active || this.completed || this.asking) return false
    const s = this.staff.get(npcId)
    if (!s || s.next >= s.lines.length || !this.mayAsk(npcId) || !this.isReady(s.lines[s.next]!)) return false
    this.put(npcId, s.lines[s.next])
    return true
  }

  /** Put `line` to him (`prompt`: other wording, the warning). */
  private put(npcId: string, line: Line, prompt?: string): void {
    const s = this.staff.get(npcId)!
    const options = line.options ?? ['Yes', 'No']
    this.asking = npcId
    this.o.present({ choiceId: this.choiceIdFor(npcId), speakerId: s.speaker, prompt: prompt ?? this.o.wording?.(line) ?? line.text, options: options.map((text, index) => ({ index, text })) })
    this.o.onAsk?.(npcId)
  }

  /**
   * Q64: a compliance line answered while the check runs. The answer to the warning is a second answer to the same line:
   * it counts, is heard and reaches `onAnswer` again (the speaker reacts to each no) `[assumed]`. Returns what the caller does next: `advance` (move on, as a
   * yes does), `held` (the warning is out, or he is disabled: nothing more happens here), or `normal`.
   */
  private denyCheck(npcId: string, line: Line, option: number): 'advance' | 'held' | 'normal' {
    const s = this.staff.get(npcId)!
    if (!line.deny || s.complied) return 'normal'
    if (option === 0) {
      s.complied = true
      this.o.onDeny?.('comply', npcId, line)
      return 'normal'
    }
    if (!line.deny.warn) return 'advance'
    if (!s.warned) {
      s.warned = true
      this.o.onDeny?.('warned', npcId, line)
      this.put(npcId, line, line.deny.warn)
      return 'held'
    }
    this.stop()
    this.o.onDeny?.('disabled', npcId, line)
    return 'held'
  }

  /** True for every choice with this prefix (a stale one is consumed, not counted), false otherwise. */
  answer(choiceId: string, option: number): boolean {
    if (!choiceId.startsWith(this.prefix)) return false
    const npcId = this.asking
    if (npcId === null || choiceId !== this.choiceIdFor(npcId)) return true
    this.asking = null
    const s = this.staff.get(npcId)!
    const line = s.lines[s.next]
    this.counts.interactions++
    // N1: an acknowledged line (`ack`) takes every answer as a yes.
    const yes = option === 0 || !!line?.ack
    if (yes) this.counts.yes++
    else this.counts.no++
    if (line) this.answered.set(npcId, [...this.heard(npcId), line])
    if (npcId === this.first) this.first = null
    if (line) this.o.onAnswer?.(npcId, line, option)
    const deny = line ? this.denyCheck(npcId, line, option) : 'normal'
    if (deny === 'held') return true
    const followed = !!this.o.followUps && line?.followUp?.on === option
    if (followed) s.lines = [...s.lines.slice(0, s.next + 1), line!.followUp!.line, ...s.lines.slice(s.next + 1)]
    if (yes || this.o.anyAnswerAdvances || deny === 'advance') s.next++
    this.completeIfDue()
    // A follow-up is the same card going on (Q131: her detail after "Can I ask more?"), with or without the chain.
    if ((this.o.chain && yes) || followed) this.approach(npcId)
    return true
  }
}
