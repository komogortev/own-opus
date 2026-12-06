import { describe, expect, it } from 'vitest'
import { MotifRegistry } from '@/narrative/motifs'
import { createState, type Outcome } from '@/narrative/store'
import { ARCHIVE_MOTIFS, ARCHIVE_VOICE, LAB_CHEER, MAKERS_BOW, makersBow, pieceNotMade, RECOGNITION_LINES, recognitionLines } from './playbackContent'
import { STAFF_LINES } from './staffLines'
import { VISIT_MOTIFS } from './visitContent'

const registry = new MotifRegistry([...VISIT_MOTIFS, ...ARCHIVE_MOTIFS])
const confirm = (o: Partial<Outcome> = {}): Outcome => ({ verdict: 'confirm', rule: 'threshold', disclosure: 'n/a', substrate: 'clone', screen: 'confirm:n/a', ...o })

describe('gap 1: self-recognition at playback (T14)', () => {
  it('every record motif the visits grant has one inner line; no lived motif has one', () => {
    for (const m of VISIT_MOTIFS) expect(!!RECOGNITION_LINES[m.id], m.id).toBe(m.source === 'record')
  })
  it('a tape gives one line per record motif, in tape order, and none for lived motifs', () => {
    const opus = { motifIds: ['rc.lived.window', 'rc.record.night-music', 'rc.lived.guard-hum', 'rc.record.requiem'] }
    expect(recognitionLines(opus, registry)).toEqual([RECOGNITION_LINES['rc.record.night-music'], RECOGNITION_LINES['rc.record.requiem']])
  })
  it('an all-lived tape, and a replace tape, are silent', () => {
    expect(recognitionLines({ motifIds: ['rc.lived.window', 'rc.lived.last-week', ARCHIVE_VOICE] }, registry)).toEqual([])
    expect(recognitionLines({ motifIds: [], userMelody: { mode: 'replace', notes: [] } } as never, registry)).toEqual([])
  })
})

describe('gap 2: the maker\'s bow (T15, T16)', () => {
  it('on confirm the Doctor bows and credits him and the lab in one line', () => {
    const bow = makersBow(confirm())
    expect(bow.map((l) => l.speaker)).toEqual(['director', 'director'])
    expect(bow[1].text).toMatch(/his/)
    expect(bow[1].text).toMatch(/ours/)
  })
  it('on defy, or with no outcome, nobody bows', () => {
    expect(makersBow({ ...confirm(), verdict: 'defy', screen: 'defy:n/a' })).toEqual([])
    expect(makersBow(null)).toEqual([])
  })
  it('the credit shifts to the lab only when the public knows (disclosure decided 2026-12-03)', () => {
    const shift = MAKERS_BOW.find((l) => l.disclosure === 'known')!
    expect(makersBow(confirm({ disclosure: 'known', screen: 'confirm:known' }))).toContain(shift)
    for (const disclosure of ['n/a', 'hidden'] as const) expect(makersBow(confirm({ disclosure }))).not.toContain(shift)
  })
  it('the lab faction confirming adds the cheer from the lab\'s table', () => {
    const factions = [{ id: 'lab', label: 'The lab', confirms: true }, { id: 'critics', label: 'Critics', confirms: true }]
    expect(makersBow(confirm({ rule: 'faction_vote', factions }))).toContain(LAB_CHEER)
    expect(makersBow(confirm({ rule: 'faction_vote', factions: [{ ...factions[0], confirms: false }, factions[1]] }))).not.toContain(LAB_CHEER)
  })
})

describe('gap 3: the unfinished song from the archive (T13, T18)', () => {
  it('the archive voice is a lived outside motif, granted by the historian\'s Roam line', () => {
    const m = registry.get(ARCHIVE_VOICE)!
    expect([m.source, m.tags]).toEqual(['lived', ['outside']])
    expect(STAFF_LINES.Roam.historian!.some((l) => l.grants === ARCHIVE_VOICE)).toBe(true)
  })
  it('the end card names the piece he did not make only when he took the cassette', () => {
    const s = createState({ mode: 'normal' })
    expect(pieceNotMade(s)).toBeNull()
    s.motifs.push(ARCHIVE_VOICE)
    expect(pieceNotMade(s)).toMatch(/never finished/)
    s.opus = { motifIds: [ARCHIVE_VOICE], userMelody: { notes: [{ pitch: 60, t: 0, dur: 0.5 }], mode: 'add' } }
    expect(pieceNotMade(s)).toMatch(/breath .* is on the tape/)
  })
})
