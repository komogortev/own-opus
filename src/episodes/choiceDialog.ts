/**
 * Choice dialog, headless (EPISODES §4g): the model behind the tone-choice screen. It hears
 * NARRATIVE_EVENTS.CHOICE_PRESENTED payloads, shows one at a time (later ones queue, FIFO), and on an
 * answer hands `submit` the `choice_made` stimulus the engine expects — the same stimulus the old
 * auto-answer sent. No DOM, no three: the dialogue bar (`ui/dialogueBar.ts`) renders it, `StationModule` routes keys to it.
 *
 * Input contract: while `open` is true the station must not feed movement keys to the pawn
 * (`capturesInput`). `dispose()` clears the queue and releases input.
 */
import type { ChoicePresentedPayload, StimulusEvent } from '@/narrative/engine/types'
import { keyBindings } from '@/input/keyBindings'

export type ChoiceMadeStimulus = Extract<StimulusEvent, { type: 'choice_made' }>

export interface ChoiceDialogOptions {
  /** Receives the choice_made stimulus (StationModule: engine.emitStimulus). */
  submit: (stimulus: ChoiceMadeStimulus) => void
  /**
   * Headless fallback: answer every presented choice with this option index, on a microtask, without
   * opening (the query param `?autoChoice=<n>`). Out-of-range indices clamp to the last option.
   */
  autoAnswer?: number
  /** Every choice presented, before it is queued (the branch register's check, `narrative/branchLog.ts`). */
  onPresent?: (p: ChoicePresentedPayload) => void
  /** Called whenever `current` / `open` changes (the dialogue bar re-renders). */
  onChange?: () => void
  /** He answered `c` with its option at `pos` (on screen order): the bar's history keeps the line and his answer. */
  onAnswered?: (c: ChoicePresentedPayload, pos: number) => void
  /** The interact key as bound now: it also puts away a one-option panel (an item). Default: the player's binding (Settings → Controls). */
  interactKey?: () => string
}

/** Keys that put away a one-option panel (an inspected item, O91), besides its number and the interact key. */
export const CLOSE_KEYS: readonly string[] = ['enter', 'escape', ' ']

export class ChoiceDialog {
  private readonly queue: ChoicePresentedPayload[] = []
  private disposed = false
  /** Every submitted stimulus, oldest first (debug handle + tests). */
  readonly answered: ChoiceMadeStimulus[] = []

  constructor(private readonly opts: ChoiceDialogOptions) {}

  /** The choice on screen, or null. */
  get current(): ChoicePresentedPayload | null {
    return this.queue[0] ?? null
  }

  get open(): boolean {
    return this.queue.length > 0
  }

  /** Choices waiting behind the one on screen. */
  get queued(): number {
    return Math.max(0, this.queue.length - 1)
  }

  /** True while the dialog owns the keyboard: movement keys must not reach the pawn. */
  get capturesInput(): boolean {
    return this.open
  }

  /** A CHOICE_PRESENTED payload arrived. */
  present(p: ChoicePresentedPayload): void {
    if (this.disposed || p.options.length === 0) return
    this.opts.onPresent?.(p)
    if (this.opts.autoAnswer !== undefined) {
      const option = Math.min(Math.max(0, this.opts.autoAnswer), p.options.length - 1)
      queueMicrotask(() => {
        if (!this.disposed) this.send(p, option)
      })
      return
    }
    this.queue.push(p)
    if (this.queue.length === 1) this.opts.onChange?.()
  }

  /** Answer the choice on screen with option `index` (0-based). Returns false when nothing was sent. */
  answer(index: number): boolean {
    const c = this.current
    if (!c || !Number.isInteger(index) || index < 0 || index >= c.options.length) return false
    this.queue.shift()
    this.opts.onAnswered?.(c, index)
    this.send(c, c.options[index].index)
    this.opts.onChange?.()
    return true
  }

  /**
   * A key press while open: '1'..'n' answers; a one-option panel (an item, O91) is also put away by the interact key,
   * Enter, Escape or Space, but not by a held key's repeat (the E that opened it). Returns true when the dialog consumed
   * the key, which is every key while open (so nothing leaks to movement), false when closed.
   */
  handleKey(key: string, repeat = false): boolean {
    if (!this.open) return false
    const k = key.toLowerCase()
    if (/^[1-9]$/.test(k)) this.answer(Number(k) - 1)
    else if (!repeat && this.current!.options.length === 1 && (CLOSE_KEYS.includes(k) || k === (this.opts.interactKey ?? (() => keyBindings.get('interact')))())) this.answer(0)
    return true
  }

  /** Takes back every queued choice `match` selects (its asker is gone: the episode ended). Returns how many. */
  withdraw(match: (c: ChoicePresentedPayload) => boolean): number {
    const wasCurrent = this.current
    let n = 0
    for (let i = this.queue.length - 1; i >= 0; i--) if (match(this.queue[i])) (this.queue.splice(i, 1), n++)
    if (this.current !== wasCurrent) this.opts.onChange?.()
    return n
  }

  /** Teardown: drop the queue, release input, ignore later presents. */
  dispose(): void {
    this.disposed = true
    const wasOpen = this.open
    this.queue.length = 0
    if (wasOpen) this.opts.onChange?.()
  }

  private send(c: ChoicePresentedPayload, option: number): void {
    const s: ChoiceMadeStimulus = { type: 'choice_made', entityId: c.speakerId, payload: { choiceId: c.choiceId, option } }
    this.answered.push(s)
    this.opts.submit(s)
  }
}

/** `?autoChoice=<n>` → n (0-based option index); absent or not a number → undefined. */
export function autoChoiceParam(search: string): number | undefined {
  const v = new URLSearchParams(search).get('autoChoice')
  if (v === null || v.trim() === '') return undefined
  const n = Number(v)
  return Number.isInteger(n) && n >= 0 ? n : undefined
}
