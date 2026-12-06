/**
 * Where a dialog answer goes, and which presented choices reach the dialog (M4.6a, moved out of `StationModule`).
 * Order is behaviour: meditation, then the phase's talk, then the lab interview, then items, then the prompt points; whatever none
 * of them claims goes to the narrative engine.
 */
import type { ChoiceMadeStimulus } from '@/episodes/choiceDialog'
import { POINT_PREFIX } from '@/episodes/dayCycle'
import { CHOICE_PREFIX as LAB_PREFIX } from '@/episodes/labInterview'
import { ITEM_PREFIX } from '@/episodes/itemInspect'
import { logBranch, logChoice, unregisteredChoice } from '@/narrative/branchLog'
import type { ChoicePresentedPayload } from '@/narrative/engine/types'
import type { NarrativeState } from '@/narrative/store'
import type { StoryLog } from './storyLog'

/** The meditation question's choice id. */
export const MEDITATE_CHOICE = 'meditate:'

/** The question M asks (owner 2026-12-02: an hour passes); a new object per press, as before. */
export const meditateQuestion = (): ChoicePresentedPayload => ({ choiceId: MEDITATE_CHOICE, speakerId: 'Meditation', prompt: 'Sit and meditate? An hour passes.', options: [{ index: 0, text: 'Yes' }, { index: 1, text: 'No' }] })

/**
 * The quiet room's lectern (interior round 2, Q163; owner 2026-12-05: "comes to the pedestal, presses E to skip time,
 * reading the book … and we skip 1 or couple hours"): one hour, two hours, or not now. The skip is meditation's
 * (`meditate(min)`): the universe clock jumps, the shifts change at once, the orbit and the sky read the new time.
 */
export const QUIET_CHOICE = 'quiet:'
export const QUIET_HOURS: readonly number[] = [1, 2]
export const quietQuestion = (): ChoicePresentedPayload => ({
  choiceId: QUIET_CHOICE,
  speakerId: 'Quiet room',
  prompt: 'Sit with the book a while? Time passes.',
  options: [{ index: 0, text: 'One hour' }, { index: 1, text: 'Two hours' }, { index: 2, text: 'Not now' }],
})
/** Station utilities that ask through the dialog but are no story branch (the quiet room's hours, the elevator's floor). */
export const UTILITY_CHOICES: readonly string[] = [QUIET_CHOICE, 'lift:']

type Answers = { answer(choiceId: string, option: number): boolean }
/** The Opening interview: its counts tell a counted answer from a stale one; `busy` after a yes: the chain put her next line. */
type Interview = Answers & { readonly counts?: { readonly interactions: number }; readonly busy?: boolean }
/** The prompt points: only a live point's answer resolves its branch. */
type Prompts = Answers & { readonly liveIds?: readonly string[] }

export interface ChoiceHandlers {
  /** He said yes to meditating: skip the clock an hour (or `min` minutes: the quiet room). Returns the clock's new label. */
  meditate(min?: number): string
  /** The elevator's floor question (`station/publicElevator.ts`). */
  lift?: Answers
  /** A line on screen for the player (the bark toast). */
  notice?(speaker: string, text: string): void
  talk?: Answers
  interview?: Interview
  prompts?: Prompts
  /** Inspected items (O91): an `item:` answer puts the item away. */
  items?: Answers
  story: StoryLog
  /** The narrative state the branch register logs to (`narrative/branchLog.ts`); absent: nothing is logged. */
  state?: () => NarrativeState
}

/** 'handled' when meditation, talk, the interview or a prompt point claimed the answer; 'emit' = send it to the engine. */
export function routeChoice(s: ChoiceMadeStimulus, h: ChoiceHandlers): 'handled' | 'emit' {
  const { choiceId, option } = s.payload
  const st = h.state?.()
  if (choiceId === MEDITATE_CHOICE) {
    if (st) logChoice(st, choiceId, { option })
    if (option !== 0) return 'handled'
    const now = h.meditate()
    h.story.say(`he meditates: an hour passes (${now})`)
    h.notice?.('Meditation', `An hour passes. It is ${now}.`) // [proposal]
    return 'handled'
  }
  if (choiceId === QUIET_CHOICE) {
    const hours = QUIET_HOURS[option]
    if (!hours) return 'handled'
    const now = h.meditate(hours * 60)
    const span = hours === 1 ? 'an hour passes' : `${hours} hours pass`
    h.story.say(`he reads in the quiet room: ${span} (${now})`)
    h.notice?.('Quiet room', `He reads; ${span}. It is ${now}.`) // [proposal]
    return 'handled'
  }
  if (h.lift?.answer(choiceId, option)) return h.story.say(`elevator: answer ${option} to ${choiceId}`), 'handled'
  if (h.talk?.answer(choiceId, option)) {
    h.story.say(`talk: ${option === 0 ? 'first' : 'second'} answer to ${s.entityId}`)
    return 'handled'
  }
  const asked = h.interview?.counts?.interactions
  if (h.interview?.answer(choiceId, option)) {
    if (st && h.interview.counts?.interactions !== asked) logChoice(st, choiceId, { option }) // B3 yes / no
    h.story.say(`lab: ${option === 0 ? 'yes' : 'no'} to ${s.entityId}`)
    return 'handled'
  }
  if (h.items?.answer(choiceId, option)) {
    if (st) logChoice(st, choiceId, { option })
    h.story.say(`put away ${choiceId}`)
    return 'handled'
  }
  // Read before the answer: a yes may take the point off the live list.
  const resolves = choiceId.startsWith(ITEM_PREFIX) || (choiceId.startsWith(POINT_PREFIX) && !!h.prompts?.liveIds?.includes(choiceId.slice(POINT_PREFIX.length)))
  if (choiceId.startsWith(POINT_PREFIX)) h.story.say(`${choiceId}: ${option === 0 ? 'yes' : 'no'}`)
  if (h.prompts?.answer(choiceId, option)) {
    if (st && resolves) logChoice(st, choiceId, { option })
    return 'handled' // its onYes may say more on the HUD
  }
  if (st && !logChoice(st, choiceId, { option })) h.story.say(`branch register: answer to ${choiceId} resolves no branch`)
  return 'emit'
}

/**
 * A choice the engine presents: 'present' it, or hold it back. The placeholder pack's choices stay off the screen while
 * the lab interview runs (one dialog at a time). The placeholder pack's own choices (`ph.`) give way to the written
 * content (PhaseTalk: the Reception's guests, the Concert word) since 2026-12-03; two dialogs from two packs would ask
 * the critic's question twice — those are 'dropped' (the caller clears the engine's pending choice).
 */
export function gateChoice(c: ChoicePresentedPayload, interviewActive: boolean, story: StoryLog): 'present' | 'held' | 'dropped' {
  if (interviewActive) return story.say(`choice ${c.choiceId} held back: the lab interview runs`), 'held'
  if (c.choiceId.startsWith('ph.')) return story.say(`placeholder choice ${c.choiceId} held back: the written content asks instead`), 'dropped'
  story.say(`choice ${c.choiceId} (${c.speakerId}) presented`)
  return 'present'
}

/** The branch register's check on a presented choice (`narrative/branchLog.ts`): one no row claims is reported. */
export function checkPresented(p: ChoicePresentedPayload, story: StoryLog): void {
  if (UTILITY_CHOICES.some((u) => p.choiceId.startsWith(u))) return
  const problem = unregisteredChoice(p.choiceId)
  if (!problem) return
  story.say(problem)
  if (import.meta.env.DEV) console.warn(problem)
}
