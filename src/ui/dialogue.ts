/**
 * The dialogue bar's scene side (dialogue pass 2026-12-05): the bar, its lines, and the keys it owns, mounted in one
 * call so the station scene (size ratchet) only wires it.
 *
 * Keys, in order, before the choice dialog sees them (`StationInput.consume`):
 *  - the history key (H by default) toggles the history, also over an open question, but not while the melody
 *    keyboard owns the keys (H is a note there);
 *  - with no question open, a spoken line on the bar takes the advance keys (the interact key, Space, Enter), never a
 *    held key's repeat: the line comes down and `onAdvance` lets the voice queue press on. A bark takes no key.
 * Everything else goes on to the choice dialog (`ChoiceDialog.handleKey`: 1–n, `CLOSE_KEYS`) and then the scene.
 */
import type { ChoiceDialog } from '@/episodes/choiceDialog'
import { keyBindings } from '@/input/keyBindings'
import { DialogueLines, type LineKind } from './dialogueLines'
import { mountDialogueBar, type DialogueBarMount } from './dialogueBar'

/** How often the bar takes down lines past their time, ms. */
const TICK_MS = 250

export interface DialogueUi {
  readonly lines: DialogueLines
  readonly bar: DialogueBarMount
  say(speaker: string, text: string, kind?: LineKind, ms?: number): void
  /** A key press: true when the bar took it (nothing else may act on it). */
  key(k: string, repeat?: boolean): boolean
  render(): void
  dispose(): void
}

export interface DialogueUiOptions {
  /** The melody keyboard owns the keys (and no question is open over it). */
  melodyOpen?: () => boolean
  /** He pressed on past `line` (the Concert's voice queue says its next line now, if the line was its own). */
  onAdvance?: (line: { speaker: string; text: string }) => void
  /** Seconds, the clock the lines are timed by. */
  now?: () => number
}

export function mountDialogue(container: HTMLElement, dialog: ChoiceDialog, o: DialogueUiOptions = {}): DialogueUi {
  const now = o.now ?? (() => performance.now() / 1000)
  const lines: DialogueLines = new DialogueLines({ onChange: () => bar.render(), now })
  const bar = mountDialogueBar(container, dialog, lines)
  const timer = setInterval(() => lines.tick(now()), TICK_MS)
  /** The key that advanced the last line: its held repeats are the bar's too (a held Space must not jump after). */
  let advancedBy = ''
  return {
    lines,
    bar,
    say: (speaker, text, kind = 'line', ms) => lines.say(speaker, text, kind, ms),
    key(k, repeat = false) {
      if (o.melodyOpen?.() && !dialog.open) return false
      if (k === keyBindings.get('dialogHistory')) return repeat || (bar.toggleHistory(), true)
      if (repeat && k === advancedBy) return true
      advancedBy = ''
      if (dialog.open || repeat || !lines.awaitsReader) return false
      if (k !== ' ' && k !== 'enter' && k !== keyBindings.get('interact')) return false
      const l = lines.current!
      lines.advance()
      advancedBy = k
      o.onAdvance?.(l)
      return true
    },
    render: () => bar.render(),
    dispose: () => (clearInterval(timer), bar.dispose()),
  }
}

/** The history line for an answered question: the prompt under its speaker, then his answer. */
export function rememberAnswer(lines: DialogueLines, c: { speakerId: string; prompt: string; options: readonly { text: string }[] }, pos: number): void {
  lines.answered(c.speakerId, c.prompt, c.options[pos]?.text ?? '')
}
