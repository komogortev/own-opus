/**
 * Lines said one after another on the bark toast, a fixed gap apart (the Concert: his inner lines while the tape
 * plays, then the Doctor's bow when it ends; source gaps 1 and 2). Headless: the scene feeds `tick(now)` with its
 * own seconds and shows what `say` receives.
 */
export interface QueuedLine {
  speaker: string
  /** Empty: a beat of silence (nothing shown; `hold` still counts, `cue` still fires). */
  text: string
  /** Seconds until the next line, instead of the queue's gap (the hush after the tape). */
  hold?: number
  /** How long the toast shows this line, ms (the inner line held through the tape). */
  ms?: number
  /** Something the scene does as the line is said (the Doctor rises; the hall reacts). */
  cue?: string
}

/** Seconds between two queued lines by default. */
export const LINE_GAP_S = 4

/** Seconds to read `text` at an unhurried pace: ~3.3 words a second plus a beat to find the line `[proposal]`. */
export function readingS(text: string): number {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  return 1.2 + words * 0.3
}

/**
 * The reader's pace (dialogue pass 2026-12-05): a line waits the queue's gap, or as long as it takes to read when that
 * is longer, so a long line is not replaced before it is read. Never shorter than before.
 */
export const readerGap = (gap = LINE_GAP_S) => (text: string): number => Math.max(gap, readingS(text))

export class LineQueue {
  private readonly pending: QueuedLine[] = []
  private nextAt = -Infinity
  private lastNow = -Infinity
  /** The line said last carried its own `hold` (a timed beat: the advance key does not cut it). */
  private timed = false
  readonly said: QueuedLine[] = []

  /**
   * @param gap seconds between two lines.
   * @param pace seconds a line's text holds the queue instead of `gap` (`readerGap`); absent: the fixed gap.
   */
  constructor(private readonly say: (speaker: string, text: string, line: QueuedLine) => void, private readonly gap = LINE_GAP_S, private readonly pace?: (text: string) => number) {}

  /** Lines still to say. */
  get size(): number {
    return this.pending.length
  }

  /** Appends lines after whatever is still pending. */
  push(lines: readonly QueuedLine[]): void {
    this.pending.push(...lines)
  }

  /** Lines are pending, or the last one said is still within its gap (on screen). */
  get busy(): boolean {
    return this.pending.length > 0 || this.lastNow < this.nextAt
  }

  clear(): void {
    this.pending.length = 0
    this.nextAt = -Infinity
  }

  /** Says the next line when its time has come. */
  tick(now: number): void {
    this.lastNow = now
    if (!this.pending.length || now < this.nextAt) return
    const l = this.pending.shift()!
    this.said.push(l)
    this.say(l.speaker, l.text, l)
    this.timed = l.hold !== undefined
    this.nextAt = now + (l.hold ?? (this.pace && l.text ? this.pace(l.text) : this.gap))
  }

  /**
   * He read the line and pressed on (the dialogue bar's advance key): the next line comes on the next tick instead of
   * after the gap. A timed beat (`hold`: the hush after the tape) keeps its time. True when it cut a wait short.
   */
  advance(): boolean {
    if (this.timed || this.lastNow >= this.nextAt) return false
    this.nextAt = this.lastNow
    return true
  }
}
