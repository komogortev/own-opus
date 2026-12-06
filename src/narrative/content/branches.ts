/**
 * The scenario branch register (owner 2026-12-05: "I want to track all the scenario branches and to be able to resolve
 * them through dialogue or actions"). One row per place where the player's input, or the draw, changes the run; each
 * row lists every way it resolves and what that resolution writes. Seeded from the systems inventory §3b (B1–B18),
 * corrected against the code (`fixed` says what changed and why), plus rows the inventory missed (B19, B20) and the
 * deny row B21 (Q64 / Q65), declared ahead of deny slice 1 and built by it (2026-12-05).
 *
 * How it is used:
 *  - in play, each seam that resolves a branch writes a `branch` event to `state.log` (`narrative/branchLog.ts`),
 *    labelled `<branch>:<resolution>`; nothing else changes;
 *  - a choice presented in play whose id no row claims (`on.choice`) is reported (dev: the story line; tests: a failure);
 *  - the reachability gate (`game/branchReach.test.ts`) checks that every resolution of every built row is reached
 *    by at least one scripted run;
 *  - `docs/BRANCHES.md` is checked against this file (`branchDoc.test.ts`).
 *
 * Headless data: no three, no DOM.
 */
import type { CastId } from '@/characters/cast'
import type { Stance } from '@/narrative/engine/types'

export type ResolutionKind = 'dialogue' | 'action' | 'time' | 'none'

/** What a seam knows about an answer beyond its id and option. */
export type ResolutionTag = 'disclosure' | 'concert'

/**
 * How a dialogue answer finds its resolution (`branchLog.resolveChoice`): `choice` is a prefix of the presented choice id
 * (with its router prefix: `tone:`, `talk:`, `lab:`, `pt:`, `item:`, `meditate:`); `option`, `stance` and `tag` narrow it.
 * The most specific match wins: the most narrowing fields first (a `tag` counts twice), then the longest prefix.
 */
export interface ChoiceMatch {
  choice: string
  option?: number
  stance?: Stance
  tag?: ResolutionTag
}

export interface Resolution {
  id: string
  kind: ResolutionKind
  /** The option or action that takes it. */
  takes: string
  /** What it writes: flag / counter / motif / thread stage / outcome / episode. */
  writes: string
  /** A dialogue answer that takes it (absent: a seam logs it by key). */
  on?: ChoiceMatch
}

export interface Branch {
  id: string
  title: string
  /** Episode / phase where it is open. */
  episode: string
  /** The person who owns it, where there is one. */
  owner?: CastId
  /** The condition or prompt point that opens it. */
  trigger: string
  resolutions: readonly Resolution[]
  /** The code that presents it and the code that logs it. */
  code: readonly string[]
  /** `declared`: on paper, not built (the gate skips it and lists it). */
  status: 'built' | 'declared'
  /** What changed from the inventory row, and why (read from the code). */
  fixed?: string
}

/** One resolution per stance; `ids` keep their literal types, so `BranchKey` stays exact (no `B6:${string}`). */
function stances<const E extends string = 'expected', const H extends string = 'himself', const V extends string = 'evasive'>(choice: string, writes: string, ids?: { expected: E; himself: H; evasive: V }) {
  const id = ids ?? ({ expected: 'expected', himself: 'himself', evasive: 'evasive' } as { expected: E; himself: H; evasive: V })
  const one = <I extends string>(i: I, stance: Stance) => ({ id: i, kind: 'dialogue' as const, takes: `the ${stance} reply`, writes, on: { choice, stance } })
  return [one(id.expected, 'expected'), one(id.himself, 'himself'), one(id.evasive, 'evasive')] as const
}

export const BRANCHES = [
  {
    id: 'B1', title: 'The secret draw: clone or AI', episode: 'New game', trigger: 'the station mounts (createState)', status: 'built',
    resolutions: [
      { id: 'clone', kind: 'none', takes: 'the draw (random, no input)', writes: 'enums.substrate = clone: no disclosure lines; the card reads n/a' },
      { id: 'ai', kind: 'none', takes: 'the draw (random, no input)', writes: 'enums.substrate = ai: the AI lines, three disclosure channels, the card reads hidden / known' },
    ],
    code: ['narrative/store.ts createState', 'narrative/branchLog.ts logRunStart'],
  },
  {
    id: 'B2', title: 'Mode: Easy or Normal', episode: 'New game', trigger: 'the landing page New game menu', status: 'built',
    resolutions: [
      { id: 'easy', kind: 'action', takes: 'New game → Easy', writes: 'enums.mode = easy: the faction vote; no concert date until he names it (B17); stances shown' },
      { id: 'normal', kind: 'action', takes: 'New game → Normal', writes: 'enums.mode = normal: the threshold rule, expected − himself ≥ 0' },
    ],
    code: ['narrative/newGame.ts', 'narrative/modes.ts', 'narrative/branchLog.ts logRunStart'],
    fixed: 'Hard is not offered (parked DLC, throws); the row has two resolutions.',
  },
  {
    id: 'B3', title: 'Opening: the Doctor\'s greeting', episode: 'Opening', owner: 'director', trigger: 'E at the Doctor in the lab (Q131: the Opening is her greeting alone)', status: 'built',
    resolutions: [
      { id: 'yes', kind: 'dialogue', takes: '"OK" (to the greeting or to her detail)', writes: 'counts.yes + 1', on: { choice: 'lab:', option: 0 } },
      { id: 'no', kind: 'dialogue', takes: '"Can I ask more?"', writes: 'counts.yes + 1 too (`ack`); her detail is put at once', on: { choice: 'lab:', option: 1 } },
      { id: 'leave', kind: 'dialogue', takes: 'the greeting answered (after "ask more": the detail\'s OK), while the Doctor is on board', writes: 'the Opening ends (director.complete); her bed line; the free roam opens' },
    ],
    code: ['episodes/labInterview.ts endWhenHeard', 'episodes/openingInterview.ts', 'game/episodeFlow.ts (begin)', 'content/intents.ts Opening', 'content/staffLines.ts Opening', 'game/choiceRouter.ts (log)'],
    fixed: 'Q131 (owner 2026-12-05, option A; playthrough N5): "only the greeting card is mandatory". Before: 3 yes from the Doctor\'s chain and the historian ended it. Everything after the greeting waits for E in the first roam (B5; her check B21). The row B4 (the Doctor\'s chain, O86) went with the chain; ids are not reused.',
  },
  {
    id: 'B5', title: 'Staff lines: roam, night, Zoo roam, Reception, roam 2, Concert', episode: 'breaks + Reception + Concert', trigger: 'E at a personnel body with a line due (night: the one on duty)', status: 'built',
    resolutions: [
      { id: 'first', kind: 'dialogue', takes: 'the first option', writes: 'moves on; may grant the line\'s motif (the archive voice); may bring a follow-up', on: { choice: 'talk:', option: 0 } },
      { id: 'second', kind: 'dialogue', takes: 'the second option', writes: 'moves on; may bring a follow-up', on: { choice: 'talk:', option: 1 } },
      { id: 'slip', kind: 'dialogue', takes: 'AI draw: the first option of a disclosure line with a guest in earshot', writes: 'flags.disclosure_broken', on: { choice: 'talk:', option: 0, tag: 'disclosure' } },
    ],
    code: ['episodes/phaseTalk.ts', 'content/staffLines.ts'],
    fixed: 'The Zoo episode has no staff talk (he is behind the glass); the Zoo lines play in the roam after it. Relationship does not move here (threads do, B6). The disclosure slip is a resolution of its own.',
  },
  {
    id: 'B6', title: 'Personnel threads: 4 people × 3 stages', episode: 'breaks (stage n from break n), at most 2 stages a break', trigger: 'E at a personnel body whose next stage is due and the break\'s budget lasts', status: 'built',
    resolutions: [
      ...stances('tone:thread:', 'stance counter; relationship ±1; maybe a motif; PR: public_mood ±1; thread stage + 1'),
    ],
    code: ['content/threads.ts PERSONNEL_STAGES', 'episodes/threadBook.ts', 'episodes/phaseTalk.ts'],
    fixed: '"Who he spends the day with" is the budget (two stages a break go to whoever he asks first), not a resolution; the pilot\'s stage 2 is B7.',
  },
  {
    id: 'B7', title: 'The pilot: the glass, the Reception, the deck', episode: 'Zoo → Reception → Concert', owner: 'pilot', trigger: 'the Zoo: the first visitor is cast as the pilot; the Reception: his choice joins the guests\' once his thread began', status: 'built',
    resolutions: [
      { id: 'dwell', kind: 'action', takes: 'stay near the pilot at the glass ≥ 10 s', writes: 'motif th.lived.earthrise; pilot stage 1' },
      { id: 'no-dwell', kind: 'time', takes: 'the Zoo ends without the stay', writes: 'nothing: his Reception choice and hall line never come' },
      ...stances('tone:thread:pilot:', 'stance counter; mood; pilot stage 2', { expected: 'decline', himself: 'deck', evasive: 'later' }),
    ],
    code: ['content/threads.ts THREAD_ENTRIES, PILOT_RECEPTION', 'episodes/threadBook.ts', 'episodes/phaseTalk.ts'],
    fixed: 'Three ways: the stay (action), the Zoo ending without it (time), and the Reception reply; only "himself" opens the deck (view.obs-deck + motif).',
  },
  {
    id: 'B8', title: 'The critic and the child at the glass', episode: 'Zoo', trigger: 'the Zoo: the second and third visitors are cast as the critic and the child', status: 'built',
    resolutions: [
      { id: 'heard', kind: 'action', takes: 'E at the recurring visitor: he hears their line at the glass', writes: 'their thread stage 1; at the Reception their B9 choice becomes stage 2; the Concert gives them a hall line' },
      { id: 'missed', kind: 'time', takes: 'the Zoo ends before he heard them', writes: 'stage stays 0: no Reception stage, no hall line' },
    ],
    code: ['episodes/threadBook.ts heardZooLine, breakStarted', 'content/threads.ts ZOO_LINES, recurringConcertLines'],
    fixed: 'The Zoo line is a bark heard on E (an action), not a dialogue; the Reception half is B9\'s choice, so this row holds the Zoo half only.',
  },
  {
    id: 'B9', title: 'Reception tone choices', episode: 'Reception', trigger: 'E at a guest: each guest takes the next unasked choice, in arrival order', status: 'built',
    resolutions: [
      ...stances('tone:reception:', 'stance counter (Normal\'s score); public_mood ±1; maybe a motif'),
      { id: 'machine', kind: 'dialogue', takes: 'AI draw: the journalist, "A machine that remembers being a man"', writes: 'flags.disclosure_broken', on: { choice: 'tone:reception:', tag: 'disclosure' } },
    ],
    code: ['content/visitContent.ts RECEPTION_CHOICES', 'episodes/phaseTalk.ts'],
  },
  {
    id: 'B10', title: 'The glass choice', episode: 'Zoo', trigger: 'E at the first non-recurring visitor at the glass', status: 'built',
    resolutions: [...stances('tone:zoo:glass', 'public_mood ±1; maybe a motif')],
    code: ['content/threads.ts ZOO_GLASS_CHOICE', 'episodes/threadBook.ts glassChoice'],
  },
  {
    id: 'B11', title: 'The Zoo\'s stop button', episode: 'Zoo', trigger: 'E at the button, once he has read its note (B18)', status: 'built',
    resolutions: [
      { id: 'stop', kind: 'action', takes: 'Yes', writes: 'no one else comes in; when the last visitor leaves the walls sink and the Zoo ends', on: { choice: 'pt:zoo-button', option: 0 } },
      { id: 'not-yet', kind: 'action', takes: 'No', writes: 'nothing: the visitors keep coming', on: { choice: 'pt:zoo-button', option: 1 } },
    ],
    code: ['episodes/dayCycle.ts PROMPT_POINTS', 'game/episodeFlow.ts onYes', 'game/choiceRouter.ts (log)'],
    fixed: 'Not "early": the button is the Zoo\'s only exit (no clock ends it).',
  },
  {
    id: 'B12', title: 'The Reception\'s dismiss button', episode: 'Reception', trigger: 'E at the button', status: 'built',
    resolutions: [
      { id: 'dismiss', kind: 'action', takes: 'Yes', writes: 'the guests leave table by table; the party murmur fades', on: { choice: 'pt:dismiss', option: 0 } },
      { id: 'not-yet', kind: 'action', takes: 'No', writes: 'nothing', on: { choice: 'pt:dismiss', option: 1 } },
    ],
    code: ['episodes/dayCycle.ts PROMPT_POINTS', 'game/episodeFlow.ts onYes', 'game/receptionDay.ts'],
    fixed: 'It does not end the Reception: the guests leave; the Reception ends when he sleeps (B13).',
  },
  {
    id: 'B13', title: 'The bed', episode: 'breaks + Reception', trigger: 'E at his bed (room 201)', status: 'built',
    resolutions: [
      { id: 'sleep', kind: 'action', takes: 'Yes', writes: 'the next morning; ends the Reception; starts the next episode (Easy with no date named: another day on board, B17)', on: { choice: 'pt:bed', option: 0 } },
      { id: 'stay-up', kind: 'action', takes: 'No', writes: 'nothing', on: { choice: 'pt:bed', option: 1 } },
    ],
    code: ['episodes/dayCycle.ts PROMPT_POINTS', 'game/episodeFlow.ts onYes'],
    fixed: 'Meditation ends nothing (an hour passes): split out as B20.',
  },
  {
    id: 'B14', title: 'The recording', episode: 'any, before the cassette plays', trigger: 'the melody keyboard (K) or an instrument in the music room', status: 'built',
    resolutions: [
      { id: 'melody', kind: 'action', takes: 'a keyboard take with notes', writes: 'opus.userMelody (his own melody)' },
      { id: 'silence', kind: 'action', takes: 'a keyboard take with no notes', writes: 'opus.userMelody, silenceS: the silent concert, judged by liking' },
      { id: 'tune', kind: 'action', takes: 'E again within 8 s at an instrument', writes: 'the tune appended to the tape; motif room.<instrument>.<tune> (counts for nothing yet, Q62)' },
      { id: 'blank', kind: 'time', takes: 'the cassette plays with nothing ever recorded', writes: 'outcome.empty: the blank-tape defeat' },
    ],
    code: ['episodes/melodyKeyboard.ts', 'narrative/melody.ts recordMelody', 'episodes/musicRoom.ts recordTune', 'episodes/concertResolve.ts onPlay'],
    fixed: 'Four ways, not two: a silent take and a never-touched tape end differently (silent vs empty).',
  },
  {
    id: 'B15', title: 'The cassette at the Concert', episode: 'Concert', trigger: 'E at the cassette player on the stage', status: 'built',
    resolutions: [
      { id: 'play', kind: 'action', takes: 'Yes', writes: 'the tape plays → the verdict (outcome)', on: { choice: 'pt:cassette', option: 0 } },
      { id: 'not-yet', kind: 'action', takes: 'No', writes: 'nothing: the hall waits', on: { choice: 'pt:cassette', option: 1 } },
    ],
    code: ['episodes/dayCycle.ts PROMPT_POINTS', 'game/episodeFlow.ts onYes', 'episodes/concertResolve.ts'],
  },
  {
    id: 'B16', title: 'End beats after the hall: tell or keep (T17), the gesture (T18)', episode: 'Concert, after the tape', owner: 'director', trigger: 'the Doctor comes up to the stage', status: 'built',
    resolutions: [
      { id: 'tell', kind: 'dialogue', takes: '"Somebody new. Not him."', writes: 'named on the end card', on: { choice: 'tone:end:tell', stance: 'himself' } },
      { id: 'keep', kind: 'dialogue', takes: '"Ask the hall."', writes: 'named on the end card', on: { choice: 'tone:end:tell', stance: 'evasive' } },
      { id: 'bow-hall', kind: 'dialogue', takes: 'Bow to the hall', writes: 'named on the end card', on: { choice: 'tone:end:gesture', stance: 'expected' } },
      { id: 'bow-doctor', kind: 'dialogue', takes: 'Bow to the Doctor', writes: 'named on the end card', on: { choice: 'tone:end:gesture', stance: 'evasive' } },
      { id: 'no-bow', kind: 'dialogue', takes: 'Raise a hand, and do not bow', writes: 'named on the end card', on: { choice: 'tone:end:gesture', stance: 'himself' } },
    ],
    code: ['content/endBeats.ts', 'game/concert.ts askBeats', 'episodes/phaseTalk.ts ask'],
  },
  {
    id: 'B17', title: 'Easy: the concert date ("Shall I?")', episode: 'roam 2 (Easy)', owner: 'pr', trigger: 'Easy, no date named: the fourth assistant\'s extra line in roam 2', status: 'built',
    resolutions: [
      { id: 'print', kind: 'dialogue', takes: '"Print it"', writes: 'flags.concert_requested: the next sleep starts the Concert', on: { choice: 'talk:', option: 0, tag: 'concert' } },
      { id: 'not-yet', kind: 'dialogue', takes: 'the second option', writes: 'nothing: sleep gives another day on board', on: { choice: 'talk:', option: 1, tag: 'concert' } },
    ],
    code: ['content/modeLines.ts EASY_CONCERT_CALL', 'episodes/phaseTalk.ts afterStaffAnswer', 'narrative/modes.ts requestConcert'],
  },
  {
    id: 'B18', title: 'Items: the Zoo note and the drops', episode: 'Zoo', trigger: 'E at the Zoo button (its note), or walking onto a drop that carries an item', status: 'built',
    resolutions: [
      { id: 'note', kind: 'action', takes: 'read the note on the button and leave it', writes: 'the button becomes live (B11)', on: { choice: 'item:zoo-note' } },
      { id: 'drop', kind: 'action', takes: 'read a found drop and put it away', writes: 'flavour (the folded note: a line)', on: { choice: 'item:' } },
    ],
    code: ['episodes/itemInspect.ts', 'episodes/zooDrops.ts', 'game/episodeFlow.ts onFound', 'content/items.ts'],
    fixed: 'Picking a drop up is walking onto it; only its reading is a choice. The note gates B11.',
  },
  {
    id: 'B19', title: 'The word to the hall', episode: 'Concert', owner: 'pr', trigger: 'E at the fourth assistant at the Concert, before the tape', status: 'built',
    resolutions: [...stances('tone:concert:word', 'stance counter; public_mood (+1 / −2 / 0); "himself" grants cc.lived.made-here')],
    code: ['content/visitContent.ts CONCERT_CHOICE', 'episodes/phaseTalk.ts begin'],
    fixed: 'Missing from the inventory.',
  },
  {
    id: 'B20', title: 'Meditation', episode: 'any', trigger: 'M', status: 'built',
    resolutions: [
      { id: 'meditate', kind: 'time', takes: 'Yes', writes: 'the clock + 1 h (night lines, waits, shifts)', on: { choice: 'meditate:', option: 0 } },
      { id: 'not-now', kind: 'time', takes: 'No', writes: 'nothing', on: { choice: 'meditate:', option: 1 } },
    ],
    code: ['game/choiceRouter.ts meditateQuestion'],
    fixed: 'Split from B13: it moves the clock, ends nothing.',
  },
  {
    id: 'B21', title: 'The Doctor\'s deny check (Q64, Q65)', episode: 'the first roam (Q131)', owner: 'director', trigger: 'E at the Doctor in the roam: her "stay up here. Agreed?" (`Line.deny`), before he has agreed', status: 'built',
    resolutions: [
      { id: 'comply', kind: 'dialogue', takes: 'his yes to "stay up here"', writes: 'the check ends: her lines run as B5' },
      { id: 'warned', kind: 'dialogue', takes: 'a no to "stay up here. Agreed?"', writes: 'her warning: the line asked again at once, worded `deny.warn`' },
      { id: 'disabled', kind: 'dialogue', takes: 'a no to the warning', writes: 'outcome ending = disabled (cause: Roam, the line); the director ends the sequence from the break; the end card at once, no "Keep walking" (Q65)' },
    ],
    code: ['content/staffLines.ts Roam (deny)', 'episodes/labInterview.ts denyCheck', 'episodes/openingInterview.ts denyHandler', 'episodes/phaseTalk.ts onDeny', 'narrative/deny.ts disableHim', 'station/venueDirector.ts lose', 'episodes/endCard.ts'],
    fixed: 'Q64 read against the mechanics `[assumed]` (Q71). Since Q131 (2026-12-05) it is one line in the first roam, on E: one no brings the warning (her warning text still says "no to everything I have asked", open in the playthrough register).',
  },
] as const satisfies readonly Branch[]

type Row = (typeof BRANCHES)[number]
/** `<branch>:<resolution>`: the label a `branch` event carries. */
export type BranchKey = Row extends infer B ? (B extends { id: infer I extends string; resolutions: readonly (infer R)[] } ? (R extends { id: infer J extends string } ? `${I}:${J}` : never) : never) : never

/** Every resolution key of the given rows. */
export function resolutionKeys(rows: readonly Branch[] = BRANCHES): string[] {
  return rows.flatMap((b) => b.resolutions.map((r) => `${b.id}:${r.id}`))
}
