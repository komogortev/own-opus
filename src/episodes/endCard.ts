/**
 * End of the game cycle (owner 2026-12-02: "full game cycle — start in the lab, play through"). When the director's
 * sequence is done, a card names the concert's declared outcome and offers a new game or more walking. The text is
 * in `src/narrative/content/endCards.ts` (`[proposal]`): the story's end screens are the owner's.
 */
import type { NarrativeEvent, Opus, Outcome } from '@/narrative/store'
import type { MotifRegistry } from '@/narrative/motifs'
import { DISABLED_CARD, DRAW_LINE, EMPTY_TAPE_LINE, END_CARDS, NO_OUTCOME, silentCardBody, silentTapeLine } from '@/narrative/content/endCards'
import { SILENT_TAPE_S } from './cassette'
import { endingLine } from '@/narrative/content/endBeats'
import { pageFlag } from '@/input/pageFlags'

export interface EndCardActions {
  newGame(): void
  title(): void
}

/** What the card may show of the tape (N1.5): the opus as resolved, and the registry that names its motifs. */
export interface EndCardExtra {
  opus?: Opus
  motifs?: Pick<MotifRegistry, 'get'>
  /** The event log: the end beats (T17, T18) are read from it (N5). */
  log?: readonly NarrativeEvent[]
}

export const TAPE_LINE_MAX = 120

/** `line` cut to at most `max` characters between words, ending in "…". */
function trimAtWord(line: string, max: number): string {
  if (line.length <= max) return line
  const cut = line.slice(0, max - 1)
  const whole = line[max - 1] === ' ' ? cut : cut.slice(0, cut.lastIndexOf(' '))
  return `${whole.replace(/[\s;,.]+$/, '')}…`
}

/** "On the tape: 1 record, 2 lived, 1 own. Title; Title; His own melody", trimmed between words to 120 characters. */
export function tapeLine(opus: Opus, motifs: Pick<MotifRegistry, 'get'>): string {
  const held = opus.motifIds.map((id) => motifs.get(id)).filter((m) => !!m)
  const own = opus.userMelody?.notes.length ? 1 : 0
  const n = { record: 0, lived: 0, own: own }
  for (const m of held) n[m.source]++
  const counts = (['record', 'lived', 'own'] as const).filter((k) => n[k] > 0).map((k) => `${n[k]} ${k}`)
  if (!counts.length) return 'On the tape: nothing.'
  const titles = [...held.map((m) => m.title), ...(own ? ['His own melody'] : [])].join('; ')
  const line = `On the tape: ${counts.join(', ')}. ${titles}`
  return trimAtWord(line, TAPE_LINE_MAX)
}

export interface EndCardLines {
  heading: string
  detail: string
  stats: string
  coda: string
  /** The blank-tape line above the body (D1-A); '' unless he never recorded. */
  empty: string
  /** The draw revealed (D2-A); '' without an outcome. */
  draw: string
  /** What was on the tape; '' when the card was not given it. */
  tape: string
  /** N5: what he told the Doctor and his gesture (T17, T18); '' when neither was asked. */
  ending: string
}

/** A faction's verdict in words, the verb agreeing with its label ("Critics defy", "The lab confirms"). */
const factionLine = (f: { label: string; confirms: boolean }) => {
  const plural = f.label.endsWith('s')
  return `${f.label} ${f.confirms ? (plural ? 'confirm' : 'confirms') : plural ? 'defy' : 'defies'}`
}

/** The card's lines for an outcome (null = the concert never resolved one). The rule's working shows under `?debug` `[assumed]`. */
export function endCardLines(outcome: Outcome | null, coda: string | null = null, extra: EndCardExtra = {}): EndCardLines {
  const silentS = outcome?.silentS ?? SILENT_TAPE_S
  const tape = outcome?.silent ? silentTapeLine(silentS) : outcome?.empty ? 'On the tape: nothing.' : extra.opus && extra.motifs ? tapeLine(extra.opus, extra.motifs) : ''
  if (!outcome) return { heading: NO_OUTCOME.heading, detail: NO_OUTCOME.body, stats: '', coda: coda ?? '', draw: '', tape: '', empty: '', ending: '' }
  // Q65: lost before the Concert: no tape, no hall, no coda; the draw is still revealed (D2-A).
  if (outcome.ending === 'disabled') return { heading: DISABLED_CARD.heading, detail: DISABLED_CARD.body, stats: '', coda: '', draw: DRAW_LINE[outcome.substrate] ?? '', tape: '', empty: '', ending: '' }
  const card = END_CARDS[`${outcome.verdict}:${outcome.disclosure}`]
  const parts: string[] = []
  if (outcome.factions) parts.push(outcome.factions.map(factionLine).join(' · '))
  if (outcome.score !== undefined && pageFlag('debug')) parts.push(`expected minus as-himself: ${outcome.score}`)
  return {
    heading: card.heading,
    detail: outcome.silent ? silentCardBody(outcome.verdict, silentS) : card.body,
    stats: parts.join(' · '),
    coda: coda ?? '',
    draw: DRAW_LINE[outcome.substrate] ?? '',
    tape,
    empty: outcome.empty ? EMPTY_TAPE_LINE : '',
    ending: extra.log ? endingLine(extra.log) : '',
  }
}

/**
 * Mounts the card over the scene; returns its remover. Buttons only: it takes no keys, so walking stays possible after
 * "Keep walking". `coda`: the piece he did not make (`pieceNotMade`, source gap 3), under the verdict's text.
 */
export function mountEndCard(
  container: HTMLElement,
  outcome: Outcome | null,
  actions: EndCardActions,
  coda: string | null = null,
  extra: EndCardExtra = {},
): () => void {
  const { heading, detail, stats, coda: codaText, draw, tape, empty, ending } = endCardLines(outcome, coda, extra)
  const card = document.createElement('div')
  card.dataset.testid = 'end-card'
  card.style.cssText =
    'position:absolute;left:50%;top:30%;transform:translateX(-50%);min-width:360px;padding:20px 24px;border-radius:12px;' +
    'background:rgba(9,9,11,.92);border:1px solid rgba(255,255,255,.15);color:#f4f4f5;font:14px/1.5 system-ui,sans-serif;text-align:center;z-index:20'
  const h = document.createElement('div')
  h.style.cssText = 'font-size:20px;font-weight:600;margin-bottom:6px'
  h.textContent = heading
  const d = document.createElement('div')
  d.style.cssText = 'font-size:13px;color:#d4d4d8;margin-bottom:16px;max-width:420px;margin-left:auto;margin-right:auto'
  d.textContent = detail
  const st = document.createElement('div')
  st.style.cssText = 'font-size:11px;color:#71717a;margin:-10px 0 16px'
  st.textContent = stats
  const line = (testid: string, text: string, css: string) => {
    const el = document.createElement('div')
    el.dataset.testid = testid
    el.style.cssText = `margin:0 auto 12px;max-width:420px;${css}`
    el.textContent = text
    return el
  }
  const dr = line('end-draw', draw, 'font-size:13px;color:#e4e4e7')
  const tp = line('end-tape', tape, 'font-size:12px;color:#a1a1aa')
  const em = line('end-empty', empty, 'font-size:13px;color:#fca5a5')
  const en = line('end-ending', ending, 'font-size:13px;color:#e4e4e7;font-style:italic')
  const cd = document.createElement('div')
  cd.dataset.testid = 'end-coda'
  cd.style.cssText = 'font-size:13px;font-style:italic;color:#c4b5fd;margin:0 auto 16px;max-width:420px'
  cd.textContent = codaText
  const row = document.createElement('div')
  row.style.cssText = 'display:flex;gap:8px;justify-content:center'
  const button = (label: string, testid: string, run: () => void) => {
    const b = document.createElement('button')
    b.textContent = label
    b.dataset.testid = testid
    b.style.cssText = 'padding:8px 14px;border-radius:8px;border:1px solid rgba(255,255,255,.15);background:#4f46e5;color:#fff;cursor:pointer;font:inherit;font-size:13px'
    b.addEventListener('click', run)
    row.appendChild(b)
  }
  const remove = () => card.remove()
  button('New game', 'end-new-game', () => actions.newGame())
  if (outcome?.ending !== 'disabled') button('Keep walking', 'end-keep-walking', remove) // disabled: there is no more walking `[assumed]`
  button('Title', 'end-title', () => actions.title())
  // Verdict, the blank-tape line above the body, the body, then the draw and the tape under it (N1.4, N1.5).
  card.append(h, ...(empty ? [em] : []), d, ...(ending ? [en] : []), ...(draw ? [dr] : []), ...(tape ? [tp] : []), ...(codaText ? [cd] : []), ...(stats ? [st] : []), row)
  container.appendChild(card)
  return remove
}
