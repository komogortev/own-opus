/**
 * The three source-work gaps (docs/research/source-inventory.md §5; homage to Blish, "A Work of Art", 1956: ideas
 * echoed, no text, names or staging reproduced). `[proposal]` throughout: the owner writes the story.
 *
 *  1. Self-recognition at playback (T14, I12): each `record` motif on the tape gives him one inner line while the
 *     Concert tape plays; `lived` motifs stay silent. Reads the existing motif tags, no similarity check.
 *  2. The maker's bow (T15, T16, I13, I14): on `confirm` the Doctor rises and takes the bow, crediting him and the lab
 *     in one breath. When the public knows what he is, the credit shifts to the lab (SCENARIO §2, stated 2026-12-03).
 *  3. The unfinished song from the archive (T13, T18, I9, R13): a voice cassette on the historian's skipped shelf
 *     grants a lived `outside` motif (the historian's Roam line in `staffLines.ts` carries `grants`); the end card
 *     names it as the piece he did not make.
 */
import type { CastId } from '@/characters/cast'
import type { MotifDef, MotifRegistry } from '@/narrative/motifs'
import type { NarrativeState, Opus, Outcome } from '@/narrative/store'
import type { OpenDecision } from './staffLines'

/** The speaker label of his own thoughts on screen. */
export const INNER_VOICE = 'His thought'

/** Gap 1: one inner line per record motif the visits can grant. A record motif without a line stays silent. */
export const RECOGNITION_LINES: Readonly<Record<string, string>> = {
  'rc.record.requiem': 'That turn into the minor. I have made it before, for somebody else\'s grief, and my hand made it again without asking me.',
  'rc.record.patron-air': 'They are humming it before it arrives. Of course they are: they have known it longer than I have.',
  'rc.record.night-music': 'The serenade. Every note of it is old. The habit came back with me, and the habit is all that is playing.',
}

/**
 * The inner lines for a tape, in tape order: a record motif with a line gives it once; lived (and own) motifs give
 * nothing. `replace` tapes hold no motifs, so they give none.
 */
export function recognitionLines(opus: Opus, motifs: Pick<MotifRegistry, 'get'>): string[] {
  const out: string[] = []
  for (const id of opus.motifIds) {
    if (motifs.get(id)?.source !== 'record') continue
    const line = RECOGNITION_LINES[id]
    if (line && !out.includes(line)) out.push(line)
  }
  return out
}

export interface BowLine {
  speaker: CastId
  text: string
  /** Held out of play until the owner settles it (SCENARIO §8). */
  dependsOn?: OpenDecision
  /** Only when the public knows what he is (the AI draw, disclosure broken). */
  disclosure?: Outcome['disclosure']
}

/** Gap 2: the hall turns to the lab. Stage directions are in brackets. */
export const MAKERS_BOW: readonly BowLine[] = [
  { speaker: 'director', text: '[The Doctor rises in the front row and bows. The applause turns to the Doctor.]' },
  { speaker: 'director', text: 'Thank you. Every note you heard is his, and every hour of him is ours. Tonight both are true.' },
  {
    speaker: 'director',
    disclosure: 'known',
    text: 'You know what he is made of, and you stood anyway. Then stand for the people who made him.',
  },
]

/** The bow's credit after a silent tape: there were no notes to credit. `[proposal]` */
export const SILENT_BOW = 'Thank you. The quiet you just held is his, and every hour of him is ours. Tonight both are true.'

/** Said when the lab is among the confirming factions (easy mode's vote). */
export const LAB_CHEER: BowLine = { speaker: 'pr', text: 'The lab\'s table is on its feet first. Somebody photograph that.' }

/** The bow for a declared outcome: nothing on `defy`; held lines left out. */
export function makersBow(outcome: Outcome | null): BowLine[] {
  if (outcome?.verdict !== 'confirm') return []
  const lines = MAKERS_BOW.filter((l) => !l.dependsOn && (!l.disclosure || l.disclosure === outcome.disclosure))
    .map((l) => (outcome.silent && l.text.startsWith('Thank you.') ? { ...l, text: SILENT_BOW } : l))
  if (outcome.factions?.some((f) => f.id === 'lab' && f.confirms)) lines.push(LAB_CHEER)
  return lines
}

/** Gap 3: the voice on the archive's skipped shelf. */
export const ARCHIVE_VOICE = 'ar.lived.poet-voice'
export const ARCHIVE_MOTIFS: readonly MotifDef[] = [
  { id: ARCHIVE_VOICE, source: 'lived', tags: ['outside'], from: 'historian', title: 'An old poet\'s voice from the third shelf' },
]

/**
 * The end card's last line: the song he began on the archive voice and did not make. Null when he never took the
 * cassette. The voice itself may be on the tape (a held motif); the song is not.
 */
export function pieceNotMade(state: Pick<NarrativeState, 'motifs' | 'opus'>): string | null {
  if (!state.motifs.includes(ARCHIVE_VOICE)) return null
  const onTape = !!state.opus.userMelody?.notes.length && state.opus.motifIds.includes(ARCHIVE_VOICE) // a tape with no notes carries no breath
  return onTape
    ? "A breath of the old poet's voice from the third shelf is on the tape. The song he began on it is not: he never finished it."
    : "He began a song on the old poet's voice from the third shelf. It is not on the tape: he never finished it."
}
