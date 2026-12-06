// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { TAPE_LINE_MAX, endCardLines, mountEndCard, tapeLine } from './endCard'
import { DISABLED_CARD, DRAW_LINE, EMPTY_TAPE_LINE, silentCardBody, silentTapeLine } from '@/narrative/content/endCards'
import { MotifRegistry } from '@/narrative/motifs'
import type { Outcome } from '@/narrative/store'

describe('end card', () => {
  it('names the verdict and the rule', () => {
    expect(endCardLines({ verdict: 'confirm', rule: 'threshold', disclosure: 'n/a', substrate: 'clone', screen: 'confirm:n/a', score: 2 }).heading).toMatch(/confirms/)
    const defy = endCardLines({ verdict: 'defy', rule: 'faction_vote', disclosure: 'known', substrate: 'ai', screen: 'defy:known', factions: [{ id: 'a', label: 'Critics', confirms: false }] })
    expect(defy.heading).toMatch(/defies/)
    expect(defy.stats).toContain('Critics defy')
    expect(defy.detail).toMatch(/knew he was made/)
  })
  it('says so when no outcome was declared', () => {
    expect(endCardLines(null).detail).toMatch(/No outcome/)
  })
  it('buttons call their actions; Keep walking removes the card', () => {
    const c = document.createElement('div')
    const a = { newGame: vi.fn(), title: vi.fn() }
    mountEndCard(c, null, a)
    ;(c.querySelector('[data-testid=end-new-game]') as HTMLButtonElement).click()
    ;(c.querySelector('[data-testid=end-title]') as HTMLButtonElement).click()
    expect(a.newGame).toHaveBeenCalledOnce()
    expect(a.title).toHaveBeenCalledOnce()
    ;(c.querySelector('[data-testid=end-keep-walking]') as HTMLButtonElement).click()
    expect(c.querySelector('[data-testid=end-card]')).toBeNull()
  })
})

describe('end card coda (source gap 3)', () => {
  it('shows the piece he did not make under the verdict, and nothing when there is none', () => {
    const c = document.createElement('div')
    mountEndCard(c, null, { newGame() {}, title() {} }, 'He never finished it.')
    expect(c.querySelector('[data-testid=end-coda]')?.textContent).toBe('He never finished it.')
    const d = document.createElement('div')
    mountEndCard(d, null, { newGame() {}, title() {} })
    expect(d.querySelector('[data-testid=end-coda]')).toBeNull()
  })
})

describe('N1.4–N1.5: the draw and the tape on the card', () => {
  const base = (o: Partial<Outcome> = {}): Outcome =>
    ({ verdict: 'confirm', rule: 'threshold', disclosure: 'n/a', substrate: 'clone', screen: 'confirm:n/a', score: 0, ...o })
  const motifs = new MotifRegistry([
    { id: 'r1', source: 'record', tags: [], title: 'The unfinished requiem' },
    { id: 'l1', source: 'lived', tags: ['outside'], title: 'The window helps' },
    { id: 'l2', source: 'lived', tags: [], title: 'What the night guard hums, all night, every night, on every deck of the station' },
  ])

  it('reveals the draw: each substrate shows its own line', () => {
    expect(endCardLines(base({ substrate: 'clone' })).draw).toBe(DRAW_LINE.clone)
    expect(endCardLines(base({ substrate: 'ai', disclosure: 'hidden', screen: 'confirm:hidden' })).draw).toBe(DRAW_LINE.ai)
    expect(DRAW_LINE.clone).not.toBe(DRAW_LINE.ai)
  })

  it('an outcome must carry the draw (typed: a card built without the substrate does not compile)', () => {
    // @ts-expect-error substrate is required on Outcome (N1.4)
    const noDraw: Outcome = { verdict: 'defy', rule: 'threshold', disclosure: 'n/a', screen: 'defy:n/a' }
    expect(noDraw.substrate).toBeUndefined()
  })

  it('a silent tape shows the silent body and names the silence on the tape line', () => {
    const silent = base({ verdict: 'defy', screen: 'defy:n/a', silent: true, silentS: 12 })
    expect(endCardLines(silent).detail).toBe(silentCardBody('defy', 12))
    expect(endCardLines(base()).detail).not.toBe(silentCardBody('confirm', 12))
    const c = document.createElement('div')
    mountEndCard(c, silent, { newGame() {}, title() {} })
    expect(c.querySelector('[data-testid=end-tape]')?.textContent).toBe(silentTapeLine(12))
    expect(c.querySelector('[data-testid=end-draw]')?.textContent).toBe(DRAW_LINE.clone)
  })

  it('a tape never recorded on shows the blank-tape line above the body; others do not (D1-A)', () => {
    const blank = base({ verdict: 'defy', screen: 'defy:n/a', empty: true })
    expect(endCardLines(blank).empty).toBe(EMPTY_TAPE_LINE)
    expect(endCardLines(base()).empty).toBe('')
    const c = document.createElement('div')
    mountEndCard(c, blank, { newGame() {}, title() {} })
    const empty = c.querySelector('[data-testid=end-empty]')!
    expect(empty.textContent).toBe(EMPTY_TAPE_LINE)
    const body = [...empty.parentElement!.children].find((e) => e.textContent === endCardLines(blank).detail)!
    expect(empty.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(c.querySelector('[data-testid=end-draw]')?.textContent).toBe(DRAW_LINE.clone)
  })

  it('the tape line counts by source and names the motifs, at most 120 characters', () => {
    expect(tapeLine({ motifIds: [] }, motifs)).toBe('On the tape: nothing.')
    expect(tapeLine({ motifIds: ['r1', 'l1'] }, motifs)).toBe('On the tape: 1 record, 1 lived. The unfinished requiem; The window helps')
    expect(tapeLine({ motifIds: [], userMelody: { notes: [{ pitch: 60, t: 0, dur: 1 }], mode: 'replace' } }, motifs))
      .toBe('On the tape: 1 own. His own melody')
    const long = tapeLine({ motifIds: ['r1', 'l1', 'l2'], userMelody: { notes: [{ pitch: 60, t: 0, dur: 1 }], mode: 'add' } }, motifs)
    expect(long.length).toBeLessThanOrEqual(120)
    expect(long.endsWith('…')).toBe(true)
    expect(long.startsWith('On the tape: 1 record, 2 lived, 1 own.')).toBe(true)
  })

  it('the card shows the tape line when given the tape', () => {
    const c = document.createElement('div')
    mountEndCard(c, base(), { newGame() {}, title() {} }, null, { opus: { motifIds: ['r1'] }, motifs })
    expect(c.querySelector('[data-testid=end-tape]')?.textContent).toBe('On the tape: 1 record. The unfinished requiem')
  })

  describe('F6 the end card reads finished (playtest C5)', () => {
    const factions = [{ id: 'critics', label: 'Critics', confirms: false }, { id: 'listeners', label: 'Listeners', confirms: true }, { id: 'lab', label: 'The lab', confirms: true }]
    it('each verb agrees with its label', () => {
      history.replaceState(null, '', '/game')
      expect(endCardLines(base({ rule: 'faction_vote', factions })).stats).toBe('Critics defy · Listeners confirm · The lab confirms')
    })
    it("the rule's working is shown only with ?debug", () => {
      history.replaceState(null, '', '/game')
      expect(endCardLines(base({ score: -6 })).stats).toBe('')
      history.replaceState(null, '', '/game?debug')
      expect(endCardLines(base({ score: -6 })).stats).toBe('expected minus as-himself: -6')
      history.replaceState(null, '', '/game')
    })
    it('a long tape line is cut between words', () => {
      const long = tapeLine({ motifIds: ['r1', 'l1', 'l2', 'r1', 'l1', 'l2'] }, motifs)
      expect(long.length).toBeLessThanOrEqual(TAPE_LINE_MAX)
      expect(long.endsWith('…')).toBe(true)
      const full = `On the tape: 2 record, 4 lived. ${['r1', 'l1', 'l2', 'r1', 'l1', 'l2'].map((id) => motifs.get(id)!.title).join('; ')}`
      expect(full.startsWith(long.slice(0, -1))).toBe(true)
      expect(full[long.length - 1]).toMatch(/[ ;]/) // the next character of the full line ends a word
    })
  })
})

describe('deny slice 1: the disabled card (Q65)', () => {
  const lost: Outcome = { verdict: 'defy', rule: 'threshold', disclosure: 'hidden', substrate: 'ai', screen: 'disabled', ending: 'disabled', cause: { episode: 'Opening', line: 'x' } }
  it('shows the lab stopping the trial and the draw; no tape, no verdict text', () => {
    const l = endCardLines(lost)
    expect(l.heading).toBe(DISABLED_CARD.heading)
    expect(l.detail).toBe(DISABLED_CARD.body)
    expect(l.draw).toBe(DRAW_LINE.ai)
    expect([l.tape, l.stats, l.empty, l.coda]).toEqual(['', '', '', ''])
  })
  it('offers New game and Title, not Keep walking; a verdict card keeps Keep walking', () => {
    const c = document.createElement('div')
    mountEndCard(c, lost, { newGame() {}, title() {} })
    expect(c.querySelector('[data-testid=end-keep-walking]')).toBeNull()
    expect(c.querySelector('[data-testid=end-new-game]')).not.toBeNull()
    const d = document.createElement('div')
    mountEndCard(d, { ...lost, ending: undefined, screen: 'defy:hidden' }, { newGame() {}, title() {} })
    expect(d.querySelector('[data-testid=end-keep-walking]')).not.toBeNull()
  })
})
