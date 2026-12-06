/**
 * His goals (owner playthrough 2026-12-05, O96; ledger Q53 `[assumed]`). `given` is what the Doctor says, `hint` the
 * line the HUD shows while it is his goal. Since the playthrough-notes pass N1 (owner 2026-12-05, option A): the first
 * roam's goal is his bed (she meets him tomorrow); the Concert's music is given at that meeting, after the Zoo.
 * The music room is deck 1's former workshop (`work`, O97; built in a parallel session).
 */
export interface Goal {
  id: string
  given: string
  hint: string
}

/** The first roam (N1): her last line at the end of the Opening. */
export const BED_GOAL: Goal = {
  id: 'bed',
  given: 'Rest now. Your bed is in your quarters; sleep there tonight, and we meet tomorrow.',
  hint: 'Go to bed: the Doctor meets you tomorrow',
}

/** The meeting after the Zoo (N1): the task she hinted at in the Opening. */
export const CONCERT_GOAL: Goal = {
  id: 'concert-music',
  given: 'Our meeting, as I promised. There will be a Concert on this station, and it is yours: prepare the music for it. The music room on deck 1 has instruments; start there.',
  hint: 'Prepare the music for the Concert: the music room, deck 1',
}
