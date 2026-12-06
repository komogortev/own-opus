/**
 * What the dialogue bar says when no question is open (dialogue pass 2026-12-05, Q63 taken as Recommended): the line a
 * person put to him, or a passing bark. Headless: no DOM, the scene feeds `tick(now)` with its own seconds.
 *
 *  - A spoken line (`'line'`) stays on the bar until he advances it (the interact key, Space or Enter), the next line
 *    replaces it, or it has been up `lineLingerS(text)` (a generous cap, so a line said behind his back does not wait
 *    forever). Owner 2026-12-05: "tough to get through all the lines", the 3.5 s toast vanished before he had read them.
 *  - A bark (`'bark'`: a guard he walks past, a notice) stays `BARK_S` and never takes a key.
 *  - Every line and every answered question goes to a short history (`HISTORY_MAX`), shown on a toggle.
 */
import { readingS } from '@/episodes/lineQueue'

export type LineKind = 'line' | 'bark'

export interface BarLine {
  speaker: string
  text: string
  kind: LineKind
  /** `now` when it went up, s. */
  at: number
  /** `now` after which it comes down by itself, s. */
  until: number
}

export interface HistoryEntry {
  speaker: string
  text: string
  /** His own answer (drawn apart from what was said to him). */
  mine?: boolean
}

/** A passing bark's time on the bar, s (the old toast's 3.5 s). */
export const BARK_S = 3.5
/** Lines kept for reading back. */
export const HISTORY_MAX = 8

export { readingS }

/** The longest a spoken line waits on the bar for his key, s: three readings, at least 12 s `[proposal]`. */
export const lineLingerS = (text: string): number => Math.max(12, readingS(text) * 3)

export class DialogueLines {
  private cur: BarLine | null = null
  /** A bark or notice said while a spoken line waits: shown beside it, small, for its own time (review 2026-12-05). */
  private side: BarLine | null = null
  private readonly hist: HistoryEntry[] = []
  private lastNow = 0

  constructor(private readonly o: { onChange?: () => void; now?: () => number } = {}) {}

  /** The line on the bar, or null. */
  get current(): BarLine | null {
    return this.cur
  }

  /** A passing bark or notice shown beside an unread spoken line, or null. */
  get aside(): BarLine | null {
    return this.side
  }

  /** Oldest first, at most `HISTORY_MAX`. */
  get history(): readonly HistoryEntry[] {
    return this.hist
  }

  /** A spoken line waits for his key: the advance keys are the bar's while this is true. */
  get awaitsReader(): boolean {
    return this.cur?.kind === 'line'
  }

  /**
   * Puts a line on the bar. A bark never replaces a spoken line he has not read yet: it shows beside it, small, for its
   * own time (`aside`); `ms` holds a line at least so long (the Concert's inner line, held through the tape).
   */
  say(speaker: string, text: string, kind: LineKind = 'line', ms?: number): void {
    if (!text) return
    const now = this.now()
    this.remember({ speaker, text })
    if (kind === 'bark' && this.cur?.kind === 'line') {
      this.side = { speaker, text, kind, at: now, until: now + (ms !== undefined ? ms / 1000 : BARK_S) }
      return this.o.onChange?.()
    }
    const stay = ms !== undefined ? Math.max(ms / 1000, kind === 'line' ? lineLingerS(text) : 0) : kind === 'line' ? lineLingerS(text) : BARK_S
    this.cur = { speaker, text, kind, at: now, until: now + stay }
    this.o.onChange?.()
  }

  /** He answered a question: the prompt and his answer go to the history. */
  answered(speaker: string, prompt: string, answer: string): void {
    this.remember({ speaker, text: prompt })
    this.remember({ speaker: 'You', text: answer, mine: true })
  }

  /** He pressed an advance key: the spoken line comes down. True when there was one to take down. */
  advance(): boolean {
    if (this.cur?.kind !== 'line') return false
    this.cur = this.side = null
    this.o.onChange?.()
    return true
  }

  /** Takes down whatever is up (a scene change). */
  clear(): void {
    if (!this.cur && !this.side) return
    this.cur = this.side = null
    this.o.onChange?.()
  }

  /** Once a frame (or a few times a second): lines past their time come down. */
  tick(now: number): void {
    this.lastNow = now
    const down = !!this.cur && now >= this.cur.until
    const sideDown = !!this.side && now >= this.side.until
    if (down) this.cur = null
    if (sideDown || (this.side && !this.cur)) this.side = null
    if (down || sideDown) this.o.onChange?.()
  }

  private now(): number {
    return this.o.now?.() ?? this.lastNow
  }

  private remember(e: HistoryEntry): void {
    const last = this.hist[this.hist.length - 1]
    if (last && last.speaker === e.speaker && last.text === e.text && last.mine === e.mine) return
    this.hist.push(e)
    if (this.hist.length > HISTORY_MAX) this.hist.shift()
  }
}
