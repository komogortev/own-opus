/**
 * N5 — the ending's turn and the runner-up source beats (D6-A `[assumed 2026-12-04]`; docs/specs/narrative-release.md
 * §N5, source inventory T17 / T18 / T4 / T11). Every line is `[proposal]` (D7-A).
 *
 *  - **T17** after the hall: the Doctor asks what he heard in the tape; he tells the Doctor, or keeps it. Recorded as a stance.
 *  - **T18** the gesture: bow to the hall, bow to the Doctor, or raise a hand. Logged; the end card names it.
 *  - **T4** a roam line (after the Zoo): he asks the historian after his sister; the record on her is too thin to
 *    build from. Grants a lived motif (`staffLines.ts`, the Zoo phase).
 *  - **T11** the folded note in the Zoo enclosure carries a visitor's text. The other drops stay décor.
 * The verdict is already declared when T17 / T18 are asked (the tape's end); they colour the card, not the verdict.
 */
import type { MotifDef } from '../motifs'
import type { NarrativeEvent } from '../store'
import type { ToneChoice } from './visitContent'

export const T17_TELL: ToneChoice = {
  id: 'end:tell',
  speaker: 'director',
  as: 'staff',
  prompt: '[The Doctor comes up to the stage.] You heard it before any of us. What did you hear?',
  options: [
    { text: 'Tell the Doctor: "Somebody new. Not him."', stance: 'himself' },
    { text: 'Keep it. "Ask the hall."', stance: 'evasive' },
  ],
}

export const T18_GESTURE: ToneChoice = {
  id: 'end:gesture',
  speaker: 'subject',
  as: 'hall',
  prompt: 'The hall waits for him to do something.',
  options: [
    { text: 'Bow to the hall.', stance: 'expected' },
    { text: 'Bow to the Doctor.', stance: 'evasive' },
    { text: 'Raise a hand, and do not bow.', stance: 'himself' },
  ],
}

/** The beats asked after the hall's lines, in order. */
export const END_BEATS: readonly ToneChoice[] = [T17_TELL, T18_GESTURE]

const TELL_LINE = ['He told the Doctor what he heard.', 'He kept what he heard to himself.'] as const
const GESTURE_LINE = ['He bowed to the hall.', 'He bowed to the Doctor, not the hall.', 'He raised a hand and did not bow.'] as const

/** The end card's line for T17 + T18, read from the log ('' when neither was answered). */
export function endingLine(log: readonly NarrativeEvent[]): string {
  const picked = (id: string) => [...log].reverse().find((e) => e.kind === 'choice' && e.choiceId === id)?.option
  const tell = picked(T17_TELL.id)
  const gesture = picked(T18_GESTURE.id)
  return [tell !== undefined ? TELL_LINE[tell] : '', gesture !== undefined ? GESTURE_LINE[gesture] : ''].filter(Boolean).join(' ')
}

/** T4: the motif the historian's line on his sister grants. */
export const T4_SISTER = 'ar.lived.sister'
export const END_BEAT_MOTIFS: readonly MotifDef[] = [
  { id: T4_SISTER, source: 'lived', tags: [], from: 'historian', title: 'What is left of his sister' },
]

/** T11: what the folded note says (read when he picks it up). Other drops are décor. */
export const DROP_TEXTS: Readonly<Record<string, { speaker: string; text: string }>> = {
  note: {
    speaker: 'A folded note',
    text: '"Whoever you are in there: my grandfather played your sonatas badly every Sunday. He would have liked you better. — R."',
  },
}
