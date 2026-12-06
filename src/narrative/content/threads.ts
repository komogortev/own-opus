/**
 * N4 — threads for a release-sized cast (D3-B `[assumed 2026-12-04]`; docs/specs/narrative-release.md §N4).
 * Every line is `[proposal]`: the owner edits in place after a playthrough (D7-A).
 *
 * What is here, as data (the routing is `PhaseTalk` + `ThreadBook`; the engine hears the pilot's dwell):
 *  - **4 personnel threads × 3 stages.** One stance choice per stage, on the person's body during a break: stage 1 in
 *    the roam after the Opening, 2 after the Zoo, 3 after the Reception. A stage needs the one before. Each reply moves
 *    the relationship (±1) and may grant a motif or move the public's mood (the fourth assistant's brochure).
 *  - **Scarcity.** At most `STAGES_PER_BREAK` personnel stages per break (`[proposal]`): whom he spends the day with is
 *    the choice, so no run finishes every thread and two runs hold different motifs.
 *  - **The homesick pilot.** Zoo: a stay of `PILOT_DWELL_S` at the glass beside him (engine `dwell`) → stage 1 and the
 *    lived *outside* motif. Reception: a choice (only after stage 1) → stage 2; the *as himself* reply opens the
 *    observation deck for the roam before the Concert. Concert: a front-row line keyed to the stage → stage 3.
 *    Deviation from the spec sketch (stage 3 opens the deck): the deck opened at the Concert would never be walked.
 *  - **The critic and the child recurring.** Zoo: a line at the glass (heard → stage 1). Reception: their existing
 *    choice (`visitContent.ts`) → stage 2 when stage 1 is held. Concert: a hall line keyed to that reply → stage 3.
 *  - **One Zoo choice at the glass.** The first other visitor he speaks to at the glass; moves `public_mood`.
 */
import type { ContentEntry } from '../engine/ReactionEngine'
import type { MotifDef } from '../motifs'
import { appendLog, FLAGS, npc, type NarrativeState } from '../store'
import type { ToneChoice } from './visitContent'
import { RECURRING_IDS } from '@/characters/cast'

/** The roster's visitor casting at the Reception and the Concert: arrival order = the guests' choice order. */
export const GUEST_CAST = RECURRING_IDS

/** The threads: the personnel by `CastId`, and the three recurring visitors. */
export const PERSONNEL_THREADS = ['director', 'technician', 'historian', 'pr'] as const
export type PersonnelThread = (typeof PERSONNEL_THREADS)[number]
export const RECURRING_THREADS = ['pilot', 'critic', 'child'] as const
export type RecurringThread = (typeof RECURRING_THREADS)[number]

/** The break a personnel stage is offered in (the episode the break follows). */
export type BreakAfter = 'Opening' | 'Zoo' | 'Reception'
export const STAGE_BREAK: Readonly<Record<1 | 2 | 3, BreakAfter>> = { 1: 'Opening', 2: 'Zoo', 3: 'Reception' }

/** Personnel stages he can take up in one break `[proposal]`. 3 breaks × 2 = 6 of 12: no run finishes them all. */
export const STAGES_PER_BREAK = 2
/** Seconds beside the pilot at the glass that open his thread `[proposal]` (the glass stop lasts 15–35 s). */
export const PILOT_DWELL_S = 10
/** The view the pilot's thread opens (`EpisodeWiring.OBS_VIEW`). */
export const OBS_DECK_VIEW = 'obs-deck'

export const THREAD_MOTIFS: readonly MotifDef[] = [
  { id: 'th.record.dream-score', source: 'record', tags: [], from: 'director', title: 'A score heard in a dream' },
  { id: 'th.lived.corridor', source: 'lived', tags: [], from: 'director', title: 'A corridor with a window at the end' },
  { id: 'th.lived.no-one', source: 'lived', tags: [], from: 'director', title: 'Adjusted by no one' },
  { id: 'th.record.hands', source: 'record', tags: [], from: 'technician', title: 'Hands that know the keys' },
  { id: 'th.lived.new-hands', source: 'lived', tags: [], from: 'technician', title: 'New hands' },
  { id: 'th.lived.pumps', source: 'lived', tags: [], from: 'technician', title: 'The pumps at night' },
  { id: 'th.record.billiards', source: 'record', tags: [], from: 'historian', title: 'A billiard-table rondo' },
  { id: 'th.record.last-night', source: 'record', tags: [], from: 'historian', title: 'The last night in the record' },
  { id: 'th.lived.days-here', source: 'lived', tags: [], from: 'historian', title: 'The days on the station' },
  { id: 'th.lived.own-hair', source: 'lived', tags: [], from: 'pr', title: 'His own hair in the photograph' },
  { id: 'th.record.lost-works', source: 'record', tags: [], from: 'pr', title: 'The lost works' },
  { id: 'th.lived.new-works', source: 'lived', tags: [], from: 'pr', title: 'New works, from the station' },
  { id: 'th.lived.earthrise', source: 'lived', tags: ['outside'], from: 'pilot', title: 'Earthrise from a cockpit' },
  { id: 'th.lived.deck-window', source: 'lived', tags: ['outside'], from: 'pilot', title: 'The window on the top deck' },
  { id: 'zoo.record.serenade', source: 'record', tags: [], from: 'visitor', title: 'A serenade hummed through glass' },
  { id: 'zoo.lived.hand-glass', source: 'lived', tags: [], from: 'visitor', title: 'A hand flat on the glass' },
]

export interface ThreadStage {
  thread: PersonnelThread
  stage: 1 | 2 | 3
  choice: ToneChoice
}

const stage = (thread: PersonnelThread, n: 1 | 2 | 3, prompt: string, options: ToneChoice['options']): ThreadStage => ({
  thread,
  stage: n,
  choice: { id: `thread:${thread}:${n}`, speaker: thread, as: 'staff', prompt, options },
})

/** A stage whose prompt speaks of "tomorrow": what it says on easy while no date is named. */
const undated = (prompt: string, s: ThreadStage): ThreadStage => ({ ...s, choice: { ...s.choice, undated: prompt } })

/** A stage whose prompt speaks of the morning: what it says from noon to dawn (playtest C4). */
const pastMorning = (prompt: string, s: ThreadStage): ThreadStage => ({ ...s, choice: { ...s.choice, pastMorning: prompt } })

/** The personnel's ladders, in each role's voice (`staffLines.ts` header). `[proposal]` */
export const PERSONNEL_STAGES: readonly ThreadStage[] = [
  pastMorning('Once a day I ask you one thing and write the answer down. It is late for it, but here is the first: what did you dream last night?', stage('director', 1, 'Every morning I will ask you one thing and write the answer down. Today: what did you dream?', [
    { text: 'Music. It is always music.', stance: 'expected', relationship: 1, grants: 'th.record.dream-score' },
    { text: 'A corridor, with a window at the end.', stance: 'himself', relationship: -1, grants: 'th.lived.corridor' },
    { text: 'I do not remember.', stance: 'evasive' },
  ])),
  stage('director', 2, 'The board watched the Zoo feed. They ask whether you were performing. Were you?', [
    { text: 'I gave them Mozart.', stance: 'expected', relationship: 1 },
    { text: 'I was waiting for them to leave.', stance: 'himself', relationship: -1 },
    { text: 'Does it matter what I was doing?', stance: 'evasive' },
  ]),
  undated('The hall waits for a date. If the concert goes badly they will ask me to adjust you. I would rather not. What do I tell them?', stage('director', 3, 'If tomorrow goes badly they will ask me to adjust you. I would rather not. What do I tell them?', [
    { text: 'Tell them I am ready to be Mozart.', stance: 'expected', relationship: 1 },
    { text: 'Tell them I would rather be adjusted by no one.', stance: 'himself', relationship: -1, grants: 'th.lived.no-one' },
    { text: 'Tell them nothing yet.', stance: 'evasive' },
  ])),
  stage('technician', 1, 'I log every part of you that wears. Hands first. Do they feel like yours yet?', [
    { text: 'They know the keys already.', stance: 'expected', relationship: -1, grants: 'th.record.hands' },
    { text: 'They feel new. I like that.', stance: 'himself', relationship: 1, grants: 'th.lived.new-hands' },
    { text: 'Ask me in a week.', stance: 'evasive' },
  ]),
  stage('technician', 2, 'The glass held fine. I watched the pressure log, not you. Should I have watched you?', [
    { text: 'No. The log is your job.', stance: 'expected', relationship: -1 },
    { text: 'Yes. Somebody should.', stance: 'himself', relationship: 1 },
    { text: 'Watch whatever you like.', stance: 'evasive' },
  ]),
  stage('technician', 3, 'I could record something onto the end of your tape tonight. Something of yours, not his. Want me to?', [
    { text: 'No. One tape, his themes.', stance: 'expected', relationship: -1 },
    { text: 'Yes. Record the pumps at night for me.', stance: 'himself', relationship: 1, grants: 'th.lived.pumps' },
    { text: 'Leave the tape as it is.', stance: 'evasive' },
  ]),
  stage('historian', 1, 'The letters say he loved puns and billiards. Do you?', [
    { text: 'Of course. Fetch the cues.', stance: 'expected', relationship: 1, grants: 'th.record.billiards' },
    { text: 'I do not know yet. Teach me billiards like a stranger.', stance: 'himself', relationship: 1 },
    { text: 'Who told you that?', stance: 'evasive', relationship: -1 },
  ]),
  stage('historian', 2, 'They quoted biographies at you on the balcony. Do you want the true account of his last night, or none?', [
    { text: 'The true one. It is mine.', stance: 'expected', relationship: 1, grants: 'th.record.last-night' },
    { text: 'None. I would rather keep the days I have here.', stance: 'himself', relationship: 1, grants: 'th.lived.days-here' },
    { text: 'Later.', stance: 'evasive', relationship: -1 },
  ]),
  stage('historian', 3, 'After the concert I am meant to hold the tape against the record. I could lose my notes. Shall I?', [
    { text: 'Keep them. Compare.', stance: 'expected', relationship: -1 },
    { text: 'Lose them. Hear it fresh.', stance: 'himself', relationship: 1 },
    { text: 'Do as you are told.', stance: 'evasive' },
  ]),
  stage('pr', 1, 'Brochure photo tomorrow. Powdered wig or your own hair?', [
    { text: 'The wig.', stance: 'expected', relationship: 1, mood: 1 },
    { text: 'My own hair.', stance: 'himself', relationship: -1, mood: -1, grants: 'th.lived.own-hair' },
    { text: 'Whatever sells.', stance: 'evasive' },
  ]),
  stage('pr', 2, 'The Zoo clip went round the station net. The comments want a wave. Do I promise them one?', [
    { text: 'Promise them.', stance: 'expected', relationship: 1, mood: 1 },
    { text: 'Promise them nothing.', stance: 'himself', relationship: -1, mood: -1 },
    { text: 'Promise them a maybe.', stance: 'evasive' },
  ]),
  stage('pr', 3, "Last chance for the programme. 'Mozart: the lost works', or 'New works, from the station'?", [
    { text: 'The lost works.', stance: 'expected', relationship: 1, mood: 1, grants: 'th.record.lost-works' },
    { text: 'New works, from the station.', stance: 'himself', relationship: -1, mood: -1, grants: 'th.lived.new-works' },
    { text: 'Print no title.', stance: 'evasive' },
  ]),
]

/** The pilot at the Reception, only once his thread has begun at the glass. The *as himself* reply opens the deck. */
export const PILOT_RECEPTION: ToneChoice = {
  id: 'thread:pilot:2',
  speaker: 'pilot',
  as: 'pilot',
  prompt: 'We met at the glass. I fly out at dawn. The top deck has the best window on the station. Have you been up?',
  options: [
    { text: 'Mozart never needed a window.', stance: 'expected', mood: 1, relationship: -1 },
    { text: 'Not yet. Show me where to stand.', stance: 'himself', mood: -1, relationship: 1, grants: 'th.lived.deck-window', opensView: OBS_DECK_VIEW },
    { text: 'Perhaps after the concert.', stance: 'evasive' },
  ],
}

/** The one Zoo choice at the glass (a visitor raps on it). Moves the public's mood. */
export const ZOO_GLASS_CHOICE: ToneChoice = {
  id: 'zoo:glass',
  speaker: 'visitor.1',
  as: 'visitor',
  prompt: 'A visitor raps on the glass. "Go on, do something!"',
  options: [
    { text: 'Hum the famous serenade for them.', stance: 'expected', mood: 1, grants: 'zoo.record.serenade' },
    { text: 'Put a hand flat on the glass, and wait.', stance: 'himself', mood: -1, grants: 'zoo.lived.hand-glass' },
    { text: 'Turn away.', stance: 'evasive' },
  ],
}

/** What the recurring visitors say at the glass (heard once → stage 1). The pilot's line is a hint to stay. */
export const ZOO_LINES: Readonly<Record<RecurringThread, string>> = {
  pilot: 'Do not mind me. I fly the supply run; the glass reminds me of the cockpit. I will stand here a while.',
  critic: 'He paces in three-four. Interesting. Or I want it to be.',
  child: 'Do you ever get to go outside?',
}

/** The engine's side: the pilot's dwell at the glass (stage 0 → 1). Replaces the placeholder `ph.pilot.stage1`. */
export const THREAD_ENTRIES: readonly ContentEntry[] = [
  { entityId: 'pilot', stimulus: 'dwell', entry: {
    id: 'thread.pilot.stage1',
    conditions: [
      { kind: 'visit_is', type: 'zoo' },
      { kind: 'payload_cmp', key: 'seconds', cmp: { op: 'gte', value: PILOT_DWELL_S } },
      { kind: 'thread_stage', npcId: 'pilot', cmp: { op: 'eq', value: 0 } },
    ],
    reaction: { kind: 'sequence', steps: [
      { reaction: { kind: 'grant_motif', motifId: 'th.lived.earthrise' } },
      { reaction: { kind: 'advance_thread', npcId: 'pilot', to: 1 } },
      { reaction: { kind: 'log_event', label: 'pilot: a stay at the glass', npcId: 'pilot' } },
      { reaction: { kind: 'log_event', label: 'B7:dwell', npcId: 'pilot', branch: true } },
    ] },
  } },
]

/** The Concert: what the recurring visitors say after the hall, keyed to how far their thread got. `[proposal]` */
const CONCERT_LINES = {
  pilot: { opened: 'I could hear the top deck in the middle bit. I will think of it on the way down.', met: 'I fly out at dawn. I will tell the cockpit about you.' },
  critic: { expected: 'He finished what he was told to. I shall say so, kindly.', himself: 'He told me he would begin something else. He did.', evasive: 'I asked him after the concert. Now I know less.' },
  child: { expected: 'Mozart was never scared. He was not, was he?', himself: 'The window part was the best part.', evasive: 'In where? He never told me.' },
} as const

/** The two lines that name a part of the music, as heard over a silent tape `[proposal]`. */
const SILENT_LINES = { pilot: 'I could hear the top deck in all that quiet. I will think of it on the way down.', child: 'The quiet part was the best part.' } as const

const RECEPTION_ID: Readonly<Record<'critic' | 'child', string>> = { critic: 'reception:critic', child: 'reception:child' }

/**
 * Stage 3 of the recurring threads: one hall line each for the visitors whose thread reached stage 2 (the pilot: 1),
 * advancing them to 3 and logging it. Mutates `state`; call once, after the hall's own lines.
 */
export function recurringConcertLines(state: NarrativeState): { speaker: RecurringThread; text: string }[] {
  const out: { speaker: RecurringThread; text: string }[] = []
  const pilot = npc(state, 'pilot').threadStage
  const silent = !state.opus.userMelody?.notes.length // no notes: silent or never recorded
  if (pilot >= 1) out.push({ speaker: 'pilot', text: pilot >= 2 && state.flags[FLAGS.view(OBS_DECK_VIEW)] ? (silent ? SILENT_LINES.pilot : CONCERT_LINES.pilot.opened) : CONCERT_LINES.pilot.met })
  for (const who of ['critic', 'child'] as const) {
    if (npc(state, who).threadStage < 2) continue
    const said = [...state.log].reverse().find((e) => e.kind === 'choice' && e.choiceId === RECEPTION_ID[who])
    const stance = said?.stance ?? 'evasive'
    out.push({ speaker: who, text: silent && who === 'child' && stance === 'himself' ? SILENT_LINES.child : CONCERT_LINES[who][stance] })
  }
  for (const l of out) advanceStage(state, l.speaker, 3)
  return out
}

/** Raise a thread to `to` (never lowers it) and log the stage, as the engine's `advance_thread` does. */
export function advanceStage(state: NarrativeState, who: string, to: number): boolean {
  const m = npc(state, who)
  if (to <= m.threadStage) return false
  m.threadStage = to
  appendLog(state, { kind: 'stage', npcId: who, stage: to })
  return true
}
