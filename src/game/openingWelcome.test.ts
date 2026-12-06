/**
 * Playthrough notes 2026-12-05. N1 (owner, option A): the Doctor opens the Opening with a welcome; "OK" is the skip,
 * "Can I ask more?" brings her detail first; neither is a refusal. N2: his wording, in paragraphs. N3 + Q131 (option A):
 * the greeting alone is the Opening; her "stay up here" (with the deny check, Q64) and Feld's body check wait for E in
 * the first roam. Register: `docs/playthrough/2026-12-05-notes.md` N1-N5.
 */
import { describe, expect, it, vi } from 'vitest'
import { LabInterview } from '@/episodes/labInterview'
import { denyHandler, openingInterview } from '@/episodes/openingInterview'
import { OPENING_LINES, type PersonnelId } from '@/episodes/personnel'
import { PhaseTalk } from '@/episodes/phaseTalk'
import { STAFF_LINES } from '@/narrative/content/staffLines'
import { INTENTS } from '@/narrative/content/intents'
import type { ChoicePresentedPayload } from '@/narrative/engine/types'
import { MotifRegistry } from '@/narrative/motifs'
import { createState } from '@/narrative/store'

const DOC = OPENING_LINES.director!
const WELCOME = DOC[0]!
const DETAIL = WELCOME.followUp!.line

function opening() {
  const shown: ChoicePresentedPayload[] = []
  const left = vi.fn()
  const state = createState({ mode: 'normal', substrate: 'clone' })
  const iv = openingInterview({ present: (p) => shown.push(p), state: () => state, left, lost: vi.fn() })
  iv.begin([{ npcId: 'doc', who: 'director', endNeeds: true, speaker: 'Doctor', lines: DOC }], 'doc')
  iv.approach('doc')
  const answer = (o: number) => iv.answer(shown[shown.length - 1]!.choiceId, o)
  return { iv, shown, answer, left }
}

describe('N1, N2: the Doctor\'s welcome', () => {
  it('the content: his wording in four paragraphs; OK or ask more; the detail hints at his work', () => {
    expect(WELCOME.text.split('\n\n')).toHaveLength(4)
    expect(WELCOME.text).toMatch(/^Good morning\.\n\nYou are Mr\. Mozart\./)
    expect(WELCOME.text).toMatch(/Tomorrow we meet/)
    expect(WELCOME.options).toEqual(['OK', 'Can I ask more?'])
    expect(WELCOME.ack).toBe(true)
    expect(WELCOME.deny).toBeUndefined() // never a refusal
    expect(DETAIL.text).toMatch(/snapshot/)
    expect(DETAIL.options).toEqual(['OK'])
  })

  it('KNOWN NEGATIVE: without `followUps` (the roam talk keeps its own queues) "ask more" brings no detail', () => {
    const shown: ChoicePresentedPayload[] = []
    const iv = new LabInterview({ present: (p) => shown.push(p), chain: true })
    iv.begin([{ npcId: 'doc', speaker: 'Doctor', lines: DOC }], 'doc')
    iv.approach('doc')
    iv.answer(shown[0]!.choiceId, 1)
    expect(shown.map((p) => p.prompt)).not.toContain(DETAIL.text)
  })

  it('Q131 "OK": the Opening ends on it; nothing else is asked', () => {
    const { iv, shown, answer, left } = opening()
    answer(0)
    expect(left).toHaveBeenCalledOnce()
    expect(iv.done).toBe(true)
    expect(shown).toHaveLength(1)
  })

  it('Q131 "Can I ask more?": the detail next, then the Opening ends on its OK', () => {
    const { shown, answer, left } = opening()
    answer(1)
    expect(shown[1]!.prompt).toBe(DETAIL.text)
    expect(left).not.toHaveBeenCalled()
    answer(0)
    expect(left).toHaveBeenCalledOnce()
    expect(shown).toHaveLength(2)
  })
})

describe('Q131: the first roam, each person on E (the intent table)', () => {
  const STAFF = new Map<PersonnelId, string>([['director', 'b-dir'], ['technician', 'b-tech'], ['historian', 'b-his'], ['pr', 'b-pr']])
  function roam() {
    const shown: ChoicePresentedPayload[] = []
    const state = createState({ mode: 'normal', substrate: 'clone' })
    const lost = vi.fn()
    const talk = new PhaseTalk({
      present: (p) => shown.push(p), bark: () => {}, staff: () => STAFF, roleOf: () => null, visitors: () => [], state: () => state,
      motifs: new MotifRegistry(), showStance: () => false, now: () => 0, rnd: () => 0,
      onDeny: denyHandler(() => state, 'Roam', lost),
    })
    talk.breakStarted('Opening')
    /** One E at `id`: the prompt put, answered `o` (a thread stage is left unanswered). */
    const e = (id: string, o: number) => {
      const n = shown.length
      if (!talk.approach(id) || shown.length === n) return undefined
      const p = shown[n]!
      if (!p.choiceId.startsWith('tone:')) talk.answer(p.choiceId, o)
      return p.prompt
    }
    return { talk, shown, state, lost, e }
  }

  it('the table: the Opening has one row, the Doctor\'s greeting, which ends it; in the roam everyone waits for E', () => {
    expect(Object.keys(INTENTS.Opening)).toEqual(['director'])
    expect(INTENTS.Opening.director!.ends).toBe(true)
    for (const row of Object.values(INTENTS.Roam)) expect(row!.opens).toBe('E')
    expect(INTENTS.Roam.historian!.interest).toMatch(/body and persona/)
  })

  it('Feld (N9): his introduction first, then the claim, then "Can you stand?", then his memory lines, one per E', () => {
    const { e } = roam()
    expect(e('b-his', 0)).toMatch(/^Second assistant\. I mapped/)
    expect(e('b-his', 0)).toBe('Your heart and lungs read normal. Your hands may feel borrowed for a day or two.')
    expect(e('b-his', 0)).toBe('Can you stand?')
    expect(e('b-his', 0)).toMatch(/^Close your eyes/)
  })

  it('the Doctor: "stay up here" first; a yes ends her check (B21:comply), and nothing is lost', () => {
    const { e, state, lost } = roam()
    expect(e('b-dir', 0)).toMatch(/stayed up here/)
    expect(state.log.some((l) => l.kind === 'branch' && (l as { label?: string }).label === 'B21:comply')).toBe(true)
    expect(lost).not.toHaveBeenCalled()
  })

  it('the deny check in the roam: no, the warning at once, no again: he is disabled (cause: Roam)', () => {
    const { e, shown, talk, state, lost } = roam()
    e('b-dir', 1)
    expect(shown[shown.length - 1]!.prompt).toBe(STAFF_LINES.Roam.director![0]!.deny!.warn)
    expect(lost).not.toHaveBeenCalled()
    talk.answer(shown[shown.length - 1]!.choiceId, 1)
    expect(lost).toHaveBeenCalledWith('b-dir')
    expect(state.outcome).toMatchObject({ ending: 'disabled', cause: { episode: 'Roam' } })
  })
})

describe('N8 (owner 2026-12-05): the Doctor replies to "Something does"', () => {
  const STAFF = new Map<PersonnelId, string>([['director', 'b-dir']])
  const LINE = STAFF_LINES.Roam.director![1]!
  function asked(o: number) {
    const shown: ChoicePresentedPayload[] = []
    const state = createState({ mode: 'normal', substrate: 'clone' })
    const talk = new PhaseTalk({
      present: (p) => shown.push(p), bark: () => {}, staff: () => STAFF, roleOf: () => null, visitors: () => [], state: () => state,
      motifs: new MotifRegistry(), showStance: () => false, now: () => 0, rnd: () => 0,
    })
    talk.breakStarted('Opening')
    talk.approach('b-dir')
    talk.answer(shown[0]!.choiceId, 0) // "stay up here": agreed
    talk.approach('b-dir')
    expect(shown[1]!.prompt).toBe(LINE.text)
    talk.answer(shown[1]!.choiceId, o)
    return { shown, talk }
  }
  it('"Something does": her reply at once, on the same card, one OK', () => {
    const { shown } = asked(1)
    expect(shown).toHaveLength(3)
    expect(shown[2]!.prompt).toBe(LINE.followUp!.line.text)
    expect(shown[2]!.options.map((x) => x.text)).toEqual(['OK'])
  })
  it('KNOWN NEGATIVE: "Nothing yet" brings no reply', () => {
    const { shown } = asked(0)
    expect(shown).toHaveLength(2) // nothing put after her line (her thread waits for the next E)
  })
})

describe('N10 (owner 2026-12-05): Feld replies to "I hear something"', () => {
  const STAFF = new Map<PersonnelId, string>([['historian', 'b-his']])
  const LINE = STAFF_LINES.Roam.historian!.find((l) => l.text.startsWith('Close your eyes'))!
  function asked(o: number) {
    const shown: ChoicePresentedPayload[] = []
    const state = createState({ mode: 'normal', substrate: 'clone' })
    const talk = new PhaseTalk({
      present: (p) => shown.push(p), bark: () => {}, staff: () => STAFF, roleOf: () => null, visitors: () => [], state: () => state,
      motifs: new MotifRegistry(), showStance: () => false, now: () => 0, rnd: () => 0,
    })
    talk.breakStarted('Opening')
    for (let i = 0; i < 6 && shown[shown.length - 1]?.prompt !== LINE.text; i++) {
      const n = shown.length
      talk.approach('b-his')
      if (shown.length > n && shown[n]!.prompt !== LINE.text && !shown[n]!.choiceId.startsWith('tone:')) talk.answer(shown[n]!.choiceId, 0)
    }
    const at = shown.length
    expect(shown[at - 1]!.prompt).toBe(LINE.text)
    talk.answer(shown[at - 1]!.choiceId, o)
    return { shown, at }
  }
  it('"I hear something": his reply at once, on the same card, one OK', () => {
    const { shown, at } = asked(0)
    expect(shown).toHaveLength(at + 1)
    expect(shown[at]!.prompt).toBe(LINE.followUp!.line.text)
    expect(shown[at]!.options.map((x) => x.text)).toEqual(['OK'])
  })
  it('KNOWN NEGATIVE: "Only silence" brings no reply', () => {
    const { shown, at } = asked(1)
    expect(shown).toHaveLength(at)
  })
})
