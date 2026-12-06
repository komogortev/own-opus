/**
 * Reception and Concert content (SCENARIO §3, §4, §4a, §4b). `[proposal]` throughout: the owner writes the story.
 *
 * Rules this content keeps (stated 2026-12-01):
 *  - every tone choice offers one reply per stance: *as expected* (the Mozart of legend), *as himself* (the new mind),
 *    *evasive*; the game records the stance, and normal mode's threshold reads expected − himself;
 *  - motifs are the trace of his deviation: a reply that plays the record grants a *record* motif, a reply that draws
 *    on life on the station grants a *lived* one (*outside* when it carries the world beyond); evasive grants nothing;
 *  - the Reception is where tone choices weigh most (patrons, critics); the Concert plays the opus back on the cassette.
 * Guests are generic `visitor.N` cast entries (the contract has no recurring-visitor ids yet); `as` names the archetype
 * from SCENARIO §4 for the text only. Replies also move the public's mood (`mood`, values `[proposal]`): guests report
 * what he said to the public, which easy mode's listeners judge.
 */
import { isSilentTape, neverRecorded } from '../concert'
import type { CastId } from '@/characters/cast'
import type { ChoicePresentedPayload, Substrate } from '@/narrative/engine/types'
import type { MotifDef } from '@/narrative/motifs'
import type { Opus } from '@/narrative/store'
import type { OpenDecision, Stance } from './staffLines'

export interface ToneOption {
  text: string
  stance: Stance
  /** Motif id granted by this reply (registered in `VISIT_MOTIFS`). */
  grants?: string
  /** AI draw: this reply tells the public what he is made of. */
  breaksDisclosure?: boolean
  /** Added to `public_mood` when picked. */
  mood?: number
  dependsOn?: OpenDecision
  substrate?: Substrate
  /** N4 threads: added to the speaker's relationship (±1) when picked. */
  relationship?: number
  /** N4: opens a view (the observation deck) when picked. */
  opensView?: string
}

export interface ToneChoice {
  /** Easy (D4-A): the prompt while no concert date is named (playtest B4). */
  undated?: string
  /** The prompt outside the morning (05:00–12:00), where `prompt` speaks of it (playtest C4). */
  pastMorning?: string
  id: string
  speaker: CastId
  /** SCENARIO §4 archetype, for the text only. */
  as: 'critic' | 'patron' | 'journalist' | 'young musician' | 'child' | 'host' | 'pilot' | 'visitor' | 'staff' | 'hall'
  prompt: string
  options: readonly ToneOption[]
}

/** The motifs the visits can grant. Titles are working names. */
export const VISIT_MOTIFS: readonly MotifDef[] = [
  { id: 'rc.record.requiem', source: 'record', tags: [], from: 'critic', title: 'The unfinished requiem' },
  { id: 'rc.lived.blank-page', source: 'lived', tags: [], from: 'critic', title: 'Something else, from the start' },
  { id: 'rc.record.patron-air', source: 'record', tags: [], from: 'patron', title: 'An air they will recognise' },
  { id: 'rc.lived.unheard', source: 'lived', tags: [], from: 'patron', title: 'Nobody has heard it yet' },
  { id: 'rc.lived.last-week', source: 'lived', tags: [], from: 'journalist', title: 'Born last week' },
  { id: 'rc.record.night-music', source: 'record', tags: [], from: 'musician', title: 'The famous serenade' },
  { id: 'rc.lived.guard-hum', source: 'lived', tags: [], from: 'musician', title: 'What the night guard hums' },
  { id: 'rc.lived.window', source: 'lived', tags: ['outside'], from: 'child', title: 'The window helps' },
  { id: 'cc.lived.made-here', source: 'lived', tags: [], from: 'pr', title: 'Made here, this month' },
]

export const RECEPTION_CHOICES: readonly ToneChoice[] = [
  {
    id: 'reception:critic',
    speaker: 'critic',
    as: 'critic',
    prompt: 'Your requiem was finished by another hand. Will you finish it now, properly?',
    options: [
      { text: 'If they wish it, I will finish it.', stance: 'expected', mood: 1, grants: 'rc.record.requiem' },
      { text: 'I do not remember starting it. I would rather begin something else.', stance: 'himself', mood: -1, grants: 'rc.lived.blank-page' },
      { text: 'Ask me after the concert.', stance: 'evasive' },
    ],
  },
  {
    id: 'reception:patron',
    speaker: 'patron',
    as: 'patron',
    prompt: 'I paid for the lab\'s second year. What will you write for the people who paid?',
    options: [
      { text: 'Something you will recognise.', stance: 'expected', mood: 1, grants: 'rc.record.patron-air' },
      { text: 'Something none of us has heard yet.', stance: 'himself', mood: -1, grants: 'rc.lived.unheard' },
      { text: 'Whatever fits on the tape.', stance: 'evasive' },
    ],
  },
  {
    id: 'reception:journalist',
    speaker: 'journalist',
    as: 'journalist',
    prompt: 'Off the record: are you a person, or a product?',
    options: [
      { text: 'I am Mozart. Print that.', stance: 'expected', mood: 1 },
      { text: 'A person who started last week.', stance: 'himself', mood: -1, grants: 'rc.lived.last-week' },
      { text: 'Ask the fourth assistant.', stance: 'evasive' },
      { text: 'A machine that remembers being a man.', stance: 'himself', mood: -1, breaksDisclosure: true, substrate: 'ai' },
    ],
  },
  {
    id: 'reception:musician',
    speaker: 'musician',
    as: 'young musician',
    prompt: 'Would you play me the famous one? The little night music?',
    options: [
      { text: 'Of course. It goes like this.', stance: 'expected', mood: 1, grants: 'rc.record.night-music' },
      { text: 'I will play you what the night guard hums instead.', stance: 'himself', mood: -1, grants: 'rc.lived.guard-hum' },
      { text: 'Not tonight.', stance: 'evasive' },
    ],
  },
  {
    id: 'reception:child',
    speaker: 'child',
    as: 'child',
    prompt: 'Are you scared in there?',
    options: [
      { text: 'Mozart was never scared.', stance: 'expected', mood: 1 },
      { text: 'Sometimes. The window helps.', stance: 'himself', mood: -1, grants: 'rc.lived.window' },
      { text: 'In where?', stance: 'evasive' },
    ],
  },
]

/** The Concert: one word to the hall before the tape plays (the fourth assistant asks), then the tape. */
export const CONCERT_CHOICE: ToneChoice = {
  id: 'concert:word',
  speaker: 'pr',
  as: 'host',
  prompt: 'The hall is waiting. A word before it plays?',
  options: [
    { text: '"Here is Mozart."', stance: 'expected', mood: 1 },
    { text: '"This was made here, this month, by me."', stance: 'himself', mood: -2, grants: 'cc.lived.made-here' },
    { text: 'Say nothing. Press play.', stance: 'evasive' },
  ],
}

/** What the hall says when the tape ends, by the declared verdict (the surge to the stage). */
export const CONCERT_REACTIONS: Readonly<Record<'confirm' | 'defy', readonly { speaker: CastId; text: string }[]>> = {
  confirm: [
    { speaker: 'critic', text: 'Well. That was him.' },
    { speaker: 'patron', text: 'Worth every year of it.' },
    { speaker: 'pr', text: 'Encore! Somebody start an encore.' },
  ],
  defy: [
    { speaker: 'critic', text: 'Whoever that was, it was not Mozart.' },
    { speaker: 'musician', text: 'I liked it. Is that allowed?' },
    { speaker: 'director', text: 'Let them talk. It was his.' },
  ],
}

/** The stage line over a tape with no recorded melody: it hears silence `[proposal]`. */
export const SILENT_STAGE_LINE = 'Nothing comes off the tape. The hall hears its own breathing, the air plant, one chair.'

/** The stage line over a tape he never recorded on `[proposal]`. */
export const BLANK_STAGE_LINE = 'Only hiss comes off the tape. Nothing was ever recorded on it.'

/** One line on what the tape holds, for the stage (the opus = motifs held + the user's melody; `replace` drops the motifs). */
export function describeOpus(opus: Opus, motifs: readonly MotifDef[]): string {
  if (neverRecorded(opus)) return BLANK_STAGE_LINE
  if (isSilentTape(opus)) return SILENT_STAGE_LINE
  const held = opus.motifIds.map((id) => motifs.find((m) => m.id === id)).filter((m): m is MotifDef => !!m)
  const record = held.filter((m) => m.source === 'record').length
  const lived = held.filter((m) => m.source === 'lived').length
  const melody = opus.userMelody
  if (melody?.mode === 'replace') return 'The tape holds one melody, played on the keyboard in his quarters, and nothing else.'
  const own = melody ? ' Under it runs a melody of his own, from the keyboard in his quarters.' : ''
  if (record + lived === 0) return `The tape is almost empty: he gathered nothing to build from.${own}`
  if (lived === 0) return `Themes the hall knows by heart, joined well.${own}`
  if (record === 0) return `Nothing the hall knows: things heard on the station, set to music.${own}`
  return record >= lived
    ? `Mostly the themes the hall knows, with something of the station in between.${own}`
    : `Mostly the station: the guard, the window, the people. The known themes come and go.${own}`
}

/** A tone choice as the dialog's payload: playable options only; stance labels only when the mode shows hints (easy). */
export function toChoicePayload(c: ToneChoice, speakerTitle: string, o: { substrate?: Substrate; showStance: boolean }): ChoicePresentedPayload {
  const opts = c.options.filter((x) => !x.dependsOn && (!x.substrate || x.substrate === o.substrate))
  return {
    choiceId: c.id,
    speakerId: speakerTitle,
    prompt: c.prompt,
    options: opts.map((x, index) => ({ index, text: x.text, ...(o.showStance ? { stance: x.stance } : {}) })),
  }
}
