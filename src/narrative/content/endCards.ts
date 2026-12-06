/**
 * End-card text per declared outcome (SCENARIO §3: one screen per verdict × disclosure). `[proposal]`: the owner's end
 * screens. The card states the surface result and hands the real question to the user (§1: is the new mind its own?);
 * it never answers it. The faction split (easy) and the score (normal) stay visible under the text.
 */
import type { Outcome } from '@/narrative/store'
import type { Substrate } from '@/narrative/engine/types'

export type Screen = `${Outcome['verdict']}:${Outcome['disclosure']}`

export const END_CARDS: Readonly<Record<Screen, { heading: string; body: string }>> = {
  'confirm:n/a': {
    heading: 'The public confirms: they heard Mozart',
    body: 'The hall stood for the man they came to see. The tape gave them the themes they knew, in the order they hoped. Was he on it?',
  },
  'confirm:hidden': {
    heading: 'The public confirms: they heard Mozart',
    body: 'The ticket said Mozart and nobody said otherwise. The hall applauded the name it paid for. Was the applause for him?',
  },
  'confirm:known': {
    heading: 'The public confirms, knowing what he is',
    body: 'Everyone in the hall knew what plays him, and they applauded the composer anyway. Acceptance, or did the name win again?',
  },
  'defy:n/a': {
    heading: 'The public defies: that was not Mozart',
    body: 'The hall wanted the man in the portraits and heard somebody else. Some left before the tape ended. A failure, or a debut?',
  },
  'defy:hidden': {
    heading: 'The public defies: that was not Mozart',
    body: 'They were told he is Mozart, and what they heard did not fit the story they were sold. Did he fail the name, or outgrow it?',
  },
  'defy:known': {
    heading: 'The public defies, knowing what he is',
    body: 'They knew he was made, and they would not hear him as Mozart. Did they refuse the machine, or meet a new composer?',
  },
}

/**
 * Deny slice 1 (Q64, Q65): the card when the lab disabled him in the Opening, shown at once. Like the others it states
 * the surface result and hands the question back. `[proposal]`: the owner's end screens.
 */
export const DISABLED_CARD = {
  heading: 'The lab stops the trial',
  body: 'He said no to every question the Doctor put, and no again after her warning. The record calls it a fault, and faults are switched off. Was it a fault, or his first answer?',
}

export const NO_OUTCOME = { heading: 'The sequence is over', body: 'No outcome was declared.' }

/** N1.4 (D2-A): the card reveals the secret draw, one line under the verdict's text. `[proposal]` */
export const DRAW_LINE: Readonly<Record<Substrate, string>> = {
  clone: 'The record will say: a body grown for him, a mind copied in.',
  ai: 'The record will say: an artificial persona in a made body.',
}

/** N1.2 (D1-A): shown above the body when he never recorded: the blank-tape defeat. `[proposal]` */
export const EMPTY_TAPE_LINE = 'They came for Mozart and heard the hiss of a blank tape.'

const seconds = (s: number) => `${s} second${s === 1 ? '' : 's'}`

/** The card's body when the tape was silent for `s` seconds (SCENARIO § The silent concert). `[proposal]` */
export const silentCardBody = (verdict: Outcome['verdict'], s: number) =>
  verdict === 'confirm'
    ? `The tape gave them ${seconds(s)} of nothing, and the hall stayed inside it with him. Was it the silence they liked, or him?`
    : `The tape gave them ${seconds(s)} of nothing, and they would not take it from him. An empty stage, or a piece they could not hear?`

/** The card's tape line when the tape was silent: the silence is named as the opus. `[proposal]` */
export const silentTapeLine = (s: number) => `On the tape: silence, ${seconds(s)}. That was the piece.`
