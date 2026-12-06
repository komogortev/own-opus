/**
 * Melody keyboard (SCENARIO §3, §5.5): the headless half of the keyboard screen. While open it captures the
 * keyboard (window, capture phase) so nothing else in the scene hears a key: most of the two-octave rows
 * (z s x d c v … q 2 w 3 e …) are also movement and scene bindings. Key down/up → `MelodyRecorder` → a take;
 * Enter commits the take to the opus through `recordMelody` (quantised there): the opus is the cassette's medium,
 * so a commit is the recording (EPISODES §4i). No DOM drawing here (`melodyKeyboardView.ts`) and no audio: the
 * live tone is whatever `onNote` feeds (the cassette player's monitor in the Station scene).
 *
 * Keys while open: the 24 note keys · Enter save the take · Backspace clear it · `/` mode add ↔ replace · K close. Escape closes it
 * and keeps the press (owner 2026-12-03: an open keyboard keeps Escape, so the shell menu does not open over it; the next
 * Escape opens the menu). Ctrl/Alt/Meta combos pass untouched.
 *
 * Silence over a saved melody asks first (owner 2026-12-04): a take with no notes that would replace one with notes is
 * not committed at the first Enter; the next Enter commits it, any other key, Backspace or closing keeps the melody.
 *
 * Close rule [proposal]: closing (K, Escape, `close()`, the window losing focus) ENDS every held note at the close
 * instant: the note is kept in the take, its key-up is then ignored. Closing never commits and never drops the
 * take: it waits, across close and reopen, for Enter (commit) or Backspace (clear).
 */
import type { NarrativeState, Note } from '@/narrative/store'
import { MelodyRecorder, QWERTY_TWO_OCTAVES, recordMelody } from '@/narrative/melody'
import { keyBindings, layoutKey } from '@/input/keyBindings'

export { layoutKey }

/** The default open/close key; the live one is the `melody` binding (`src/input/keyBindings.ts`), never a note key. */
export const MELODY_TOGGLE_KEY = 'k'

/** The subset of a KeyboardEvent the capture reads (tests dispatch plain Events with these fields). */
export interface KeyLike {
  key: string
  code?: string
  repeat?: boolean
  timeStamp: number
  ctrlKey?: boolean
  altKey?: boolean
  metaKey?: boolean
}

export type MelodyMode = 'add' | 'replace'

export interface MelodyKeyboardOptions {
  /** Where the commit goes (the narrative engine's state). */
  state: () => NarrativeState | undefined
  keymap?: Readonly<Record<string, number>>
  /** The take's recorder (default a fresh `MelodyRecorder` over `keymap`). */
  recorder?: MelodyRecorder
  /** Event time → seconds. Default `timeStamp / 1000` (the event's own clock, not the frame's). */
  clock?: (e: KeyLike) => number
  /** The page's clock, s: times a take that has no notes. Default `performance.now() / 1000`. */
  now?: () => number
  /** Called whenever what the view shows changed. */
  onChange?: () => void
  /** Note on/off hooks (the cassette player's live monitor listens here). */
  onNote?: (pitch: number, on: boolean) => void
  /** Called on open (the scene clears its held movement keys). */
  onOpen?: () => void
  /**
   * True while a layer above the keyboard owns the keys (`src/input/keyOwner.ts`: a choice dialog presented over it).
   * The keyboard stays open but captures nothing: presses reach the scene's listener, which routes them to the dialog.
   * Only the key-up of a note already held is still taken, so no note sticks.
   */
  outranked?: () => boolean
}

export class MelodyKeyboard {
  readonly keymap: Readonly<Record<string, number>>
  /** The open/close key: the player's `melody` binding, read live. */
  get toggleKey(): string {
    return keyBindings.get('melody')
  }
  readonly recorder: MelodyRecorder
  mode: MelodyMode = 'add'
  /** The last commit: notes stored and the mode, for the view and the HUD. */
  lastSaved?: { count: number; mode: MelodyMode; silenceS?: number }
  /** True after an Enter that would replace a saved melody with silence: the next Enter does it. */
  confirmingSilence = false
  /** The take's running time with the recorder open, s: banked on close, and since when it has been open. */
  private banked = 0
  private openedAt = 0
  private target?: EventTarget
  private unbind?: () => void

  constructor(private readonly opts: MelodyKeyboardOptions) {
    this.keymap = opts.keymap ?? QWERTY_TWO_OCTAVES
    this.recorder = opts.recorder ?? new MelodyRecorder(this.keymap)
  }

  get isOpen(): boolean {
    return this.unbind !== undefined
  }

  /** Raw notes of the current take (held keys left out). */
  take(): Note[] {
    return this.recorder.notes()
  }

  held(): string[] {
    return this.recorder.held()
  }

  /** Starts capturing keys on `target` (window by default). No-op when open already. */
  open(target: EventTarget = window): void {
    if (this.unbind) return
    const down = (e: Event) => this.onKey(e as unknown as KeyLike & Event, true)
    const up = (e: Event) => this.onKey(e as unknown as KeyLike & Event, false)
    const blur = (e: Event) => this.close(this.clock(e as unknown as KeyLike))
    target.addEventListener('keydown', down, true)
    target.addEventListener('keyup', up, true)
    target.addEventListener('blur', blur)
    this.target = target
    this.unbind = () => {
      target.removeEventListener('keydown', down, true)
      target.removeEventListener('keyup', up, true)
      target.removeEventListener('blur', blur)
    }
    this.openedAt = this.now()
    this.opts.onOpen?.()
    this.opts.onChange?.()
  }

  /** Stops capturing; held notes end at `t` (seconds; default now). See the close rule above. */
  close(t: number = this.now()): void {
    if (!this.unbind) return
    this.confirmingSilence = false
    this.banked += Math.max(0, t - this.openedAt)
    this.endHeld(t)
    this.unbind()
    this.unbind = this.target = undefined
    this.opts.onChange?.()
  }

  /**
   * Commits the take (held notes end at `t`) to the opus, replacing what was there; a take with no notes is kept as
   * silence (SCENARIO § The silent concert). Returns the notes stored, or null when nothing was recorded: no state, or
   * silence over a saved melody, which asks first (`confirmingSilence`).
   */
  save(t: number = this.now()): Note[] | null {
    this.endHeld(t)
    const state = this.opts.state()
    if (!state) return null
    if (!this.confirmingSilence && this.recorder.notes().length === 0 && state.opus.userMelody?.notes.length) {
      this.confirmingSilence = true
      this.opts.onChange?.()
      return null
    }
    this.confirmingSilence = false
    recordMelody(state, this.recorder.notes(), this.mode, { takeS: this.banked + (this.isOpen ? Math.max(0, t - this.openedAt) : 0) })
    const { notes, silenceS } = state.opus.userMelody!
    this.lastSaved = { count: notes.length, mode: this.mode, ...(silenceS ? { silenceS } : {}) }
    this.restartTake(t)
    this.recorder.clear()
    this.opts.onChange?.()
    return state.opus.userMelody!.notes
  }

  clear(): void {
    for (const k of this.recorder.held()) this.opts.onNote?.(this.keymap[k], false)
    this.recorder.clear()
    this.confirmingSilence = false
    this.restartTake(this.now())
    this.opts.onChange?.()
  }

  private restartTake(t: number): void {
    this.banked = 0
    this.openedAt = t
  }

  private now(): number {
    return this.opts.now?.() ?? performance.now() / 1000
  }

  private endHeld(t: number): void {
    for (const k of this.recorder.held()) this.opts.onNote?.(this.keymap[k], false)
    this.recorder.release(t)
  }

  private clock(e: KeyLike): number {
    return this.opts.clock ? this.opts.clock(e) : e.timeStamp / 1000
  }

  private onKey(e: KeyLike & Event, isDown: boolean): void {
    if (this.opts.outranked?.() && (isDown || !this.recorder.held().includes(layoutKey(e)))) return
    if (e.key === 'Escape') {
      e.stopImmediatePropagation()
      e.preventDefault()
      if (isDown) this.close(this.clock(e))
      return
    }
    if (e.ctrlKey || e.altKey || e.metaKey) return
    e.stopImmediatePropagation()
    e.preventDefault()
    const k = layoutKey(e)
    const t = this.clock(e)
    if (!isDown) {
      if (this.keymap[k] !== undefined && this.recorder.held().includes(k)) {
        this.recorder.up(k, t)
        this.opts.onNote?.(this.keymap[k], false)
        this.opts.onChange?.()
      }
      return
    }
    if (e.repeat) return
    if (this.confirmingSilence && e.key !== 'Enter') {
      this.confirmingSilence = false
      this.opts.onChange?.()
    }
    if (this.keymap[k] !== undefined) {
      if (this.recorder.held().includes(k)) return   // the recorder ignores it too; no second note-on
      this.recorder.down(k, t)
      this.opts.onNote?.(this.keymap[k], true)
      this.opts.onChange?.()
      return
    }
    if (k === this.toggleKey) this.close(t)
    else if (e.key === 'Enter') this.save(t)
    else if (e.key === 'Backspace') this.clear()
    else if (e.code === 'Slash' || e.key === '/') {
      this.mode = this.mode === 'add' ? 'replace' : 'add'
      this.opts.onChange?.()
    }
  }
}
