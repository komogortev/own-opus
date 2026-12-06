/**
 * What the Opening says about the mode (N3.2, D4-A). `[proposal]`: the owner writes the story.
 * Hard is parked (DLC); it counts down like normal, so it borrows that line.
 */
import { NAMED_CAST } from '@/characters/cast'
import type { Mode } from '@/narrative/engine/types'
import type { Line } from './staffLines'

const COUNTDOWN = 'Two visits, then the concert. The date is printed already.'

export const MODE_LINES: Readonly<Record<Mode, string>> = {
  easy: 'There is no date. The concert is when you say.',
  normal: COUNTDOWN,
  hard: COUNTDOWN,
}

/** The line as the line queue takes it: the Doctor, after the lab interview. */
export function modeAnnouncement(mode: Mode): { speaker: string; text: string } {
  return { speaker: NAMED_CAST.director.title, text: MODE_LINES[mode] }
}

/**
 * D4-A `[assumed 2026-12-04]`: easy's "the concert is when you say" as a control. While he has not named it, the
 * fourth assistant asks in every roam; sleeping without naming it gives another day on board (`PhaseTalk.holdConcert`).
 * `[proposal]`
 */
export const EASY_CONCERT_CALL: Line = {
  text: 'The hall is free any night you like. Say the word and I print the date for tomorrow. Shall I?',
  options: ['Print it: tomorrow', 'Not yet'],
  callsConcert: true,
}
/** Said when he names the date (playtest B4: "Print it" had no reply). `[proposal]` */
export const EASY_CONCERT_PRINTED = 'Printed. The concert is tomorrow. Sleep when you are ready.'

/** Said when he sleeps with no date named (easy). `[proposal]` */
export const EASY_CONCERT_HELD = 'No date yet, so no concert tomorrow. Tell me when, and I print it.'
