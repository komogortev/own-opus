import { describe, expect, it } from 'vitest'
import { castEntry } from '@/characters/cast'
import { STANCES } from '@/narrative/engine/types'
import { contentCastRefs, resolveCastRef } from './castRefs'
import { END_CARDS } from './endCards'
import { BARKS, barkFor, playable, STAFF_LINES, type Phase } from './staffLines'
import { CONCERT_CHOICE, describeOpus, RECEPTION_CHOICES, toChoicePayload, VISIT_MOTIFS } from './visitContent'

const PHASES: Phase[] = ['Opening', 'Roam', 'Zoo', 'Reception', 'Concert']

describe('cast references in content', () => {
  it('known positive: an id outside the contract fails', () => {
    expect(() => resolveCastRef('stagehand.1')).toThrow(/stagehand\.1/)
    expect(() => resolveCastRef('third')).toThrow()
    expect(() => resolveCastRef('visitor.x')).toThrow()
    expect(() => castEntry('stagehand.1' as never)).toThrow(/stagehand\.1/)
  })
  it('every CastId the content names resolves', () => {
    const refs = contentCastRefs()
    expect(refs.length).toBeGreaterThan(20)
    for (const r of refs) expect(() => resolveCastRef(r.id), r.where).not.toThrow()
  })
})

describe('staff lines', () => {
  it('each of the four personnel speaks in every phase they are on board for', () => {
    // Q131: the Opening is the Doctor's greeting alone; the others speak from the first roam on.
    for (const p of PHASES.filter((x) => x !== 'Opening')) for (const id of ['director', 'technician', 'historian', 'pr'] as const) expect(playable(STAFF_LINES[p][id]).length, `${p}.${id}`).toBeGreaterThan(0)
    expect(playable(STAFF_LINES.Opening.director).length).toBeGreaterThan(0)
  })
  it('Q131: the Opening plays one line, her greeting (OK / Can I ask more?); Feld\'s body check opens his roam pool, the claim before the question', () => {
    expect(playable(STAFF_LINES.Opening.director).map((l) => l.options)).toEqual([['OK', 'Can I ask more?']])
    expect(STAFF_LINES.Opening.historian).toBeUndefined()
    const his = STAFF_LINES.Roam.historian!.map((l) => l.text)
    expect(his[0]).toMatch(/^Second assistant\. I mapped/) // N9: he introduces himself first
    expect(his.slice(1, 3)).toEqual(['Your heart and lungs read normal. Your hands may feel borrowed for a day or two.', 'Can you stand?'])
    expect(STAFF_LINES.Roam.director![0]!.deny?.warn).toBeTruthy() // her check moved with "stay up here"
  })
  it('F2 is decided (2026-12-03): the Doctor tells him who he is (N1 2026-12-05: her welcome names him)', () => {
    expect(playable(STAFF_LINES.Opening.director).some((l) => /Mr\. Mozart/.test(l.text))).toBe(true)
  })
  it('lines resting on an open decision stay out of play; the other draw\'s lines too', () => {
    // No line is held today; the gate stays for the next open decision.
    expect(playable([{ text: 'held', dependsOn: 'F2' }, { text: 'free' }]).map((l) => l.text)).toEqual(['free'])
    for (const p of PHASES) for (const lines of Object.values(STAFF_LINES[p])) {
      for (const sub of ['clone', 'ai'] as const) for (const l of playable(lines, sub)) expect(l.dependsOn).toBeUndefined()
      expect(playable(lines, 'clone').every((l) => l.substrate !== 'ai')).toBe(true)
    }
  })
  it('nobody names the third assistant', () => {
    const text = JSON.stringify([STAFF_LINES, BARKS, RECEPTION_CHOICES, CONCERT_CHOICE]).toLowerCase()
    expect(text).not.toMatch(/third assistant/)
  })
})

describe('barks', () => {
  it('every role has lines in every phase', () => {
    for (const role of ['guard', 'barista', 'visitor'] as const) for (const p of PHASES) expect(barkFor(role, p, () => 0.999)).toBeTruthy()
  })
})

describe('reception and concert', () => {
  it('every tone choice offers one playable reply per stance; motifs follow the stance', () => {
    const ids = new Set(VISIT_MOTIFS.map((m) => m.id))
    for (const c of [...RECEPTION_CHOICES, CONCERT_CHOICE]) {
      const opts = c.options.filter((o) => !o.dependsOn && !o.substrate)
      expect(opts.map((o) => o.stance).sort(), c.id).toEqual([...STANCES].sort())
      for (const o of c.options) {
        if (o.grants) expect(ids.has(o.grants), o.grants).toBe(true)
        const m = VISIT_MOTIFS.find((x) => x.id === o.grants)
        if (o.stance === 'expected' && m) expect(m.source).toBe('record')
        if (o.stance === 'himself' && m) expect(m.source).toBe('lived')
        if (o.stance === 'evasive') expect(o.grants).toBeUndefined()
      }
    }
  })
  it('the payload hides stance unless hints are on; only the AI journalist gets the fourth reply', () => {
    const j = RECEPTION_CHOICES.find((c) => c.id === 'reception:journalist')!
    const hard = toChoicePayload(j, 'Visitor', { substrate: 'ai', showStance: false })
    expect(hard.options).toHaveLength(4)
    expect(toChoicePayload(j, 'Visitor', { substrate: 'clone', showStance: false }).options).toHaveLength(3)
    expect(hard.options.every((o) => o.stance === undefined)).toBe(true)
    expect(toChoicePayload(j, 'Visitor', { showStance: true }).options[0].stance).toBe('expected')
  })
  it('describes the opus by what it holds', () => {
    const userMelody = { notes: [{ pitch: 60, t: 0, dur: 0.5 }], mode: 'add' as const }
    expect(describeOpus({ motifIds: [] }, VISIT_MOTIFS)).toMatch(/Nothing was ever recorded/)
    expect(describeOpus({ motifIds: [], userMelody: { notes: [], mode: 'add' } }, VISIT_MOTIFS)).toMatch(/Nothing comes off the tape/)
    expect(describeOpus({ motifIds: [], userMelody }, VISIT_MOTIFS)).toMatch(/almost empty/)
    expect(describeOpus({ motifIds: ['rc.record.requiem'], userMelody }, VISIT_MOTIFS)).toMatch(/knows by heart/)
    expect(describeOpus({ motifIds: ['rc.lived.window'], userMelody }, VISIT_MOTIFS)).toMatch(/Nothing the hall knows/)
    expect(describeOpus({ motifIds: ['rc.lived.window'], userMelody: { ...userMelody, mode: 'replace' } }, VISIT_MOTIFS)).toMatch(/one melody/)
  })
})

describe('end cards', () => {
  it('one card per verdict × disclosure, each asking the user rather than answering', () => {
    expect(Object.keys(END_CARDS)).toHaveLength(6)
    for (const c of Object.values(END_CARDS)) expect(c.body).toMatch(/\?$/)
  })
})
