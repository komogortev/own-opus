/**
 * F3 (playtest B4): on easy the concert has no date until he names it. Nobody in the second roam may speak of
 * "tomorrow" or an eve before that, and naming it gets a spoken reply.
 */
import { describe, expect, it } from 'vitest'
import { EASY_CONCERT_CALL } from '@/narrative/content/modeLines'
import type { ChoicePresentedPayload, Mode } from '@/narrative/engine/types'
import { MotifRegistry } from '@/narrative/motifs'
import { createState, npc } from '@/narrative/store'
import { PhaseTalk } from './phaseTalk'
import type { PersonnelId } from './personnel'

const STAFF = new Map<PersonnelId, string>([['director', 'b-dir'], ['technician', 'b-tech'], ['historian', 'b-his'], ['pr', 'b-pr']])
const DATED = /tomorrow(?!: )|\beve\b|last quiet evening/i

function setup(mode: Mode) {
  const shown: ChoicePresentedPayload[] = []
  const barks: string[] = []
  let t = 0
  const state = createState({ mode, substrate: 'clone' })
  npc(state, 'director').threadStage = 2 // the Doctor's third stage is due after the Reception
  const talk = new PhaseTalk({
    present: (p) => shown.push(p), bark: (_s, text) => barks.push(text), staff: () => STAFF,
    roleOf: () => null, visitors: () => [], state: () => state, motifs: new MotifRegistry(), showStance: () => false, now: () => (t += 100),
  })
  /** Everything one body asks until it is done, answered with `pick`. */
  const hear = (id: string, pick: (p: ChoicePresentedPayload) => number) => {
    const heard: string[] = []
    for (let i = 0; i < 8 && talk.hasDialog(id); i++) {
      talk.approach(id)
      const p = shown[shown.length - 1]!
      heard.push(p.prompt)
      talk.answer(p.choiceId, pick(p))
    }
    return heard
  }
  talk.breakStarted('Reception')
  return { talk, hear, barks }
}
const notYet = (p: ChoicePresentedPayload) => (p.prompt === EASY_CONCERT_CALL.text ? 1 : 0)

describe('F3 easy: no date, no "tomorrow"', () => {
  it('an undated second roam never speaks of tomorrow or an eve; the hall waits for a date', () => {
    const s = setup('easy')
    const heard = [...STAFF.values()].flatMap((id) => s.hear(id, notYet)).filter((p) => p !== EASY_CONCERT_CALL.text)
    expect(heard.length).toBeGreaterThanOrEqual(5)
    expect(heard.filter((p) => DATED.test(p))).toEqual([])
    expect(heard.some((p) => /waits for a date/.test(p))).toBe(true)
  })

  it('"Print it" is answered aloud, and from then on the lines speak of tomorrow', () => {
    const s = setup('easy')
    s.hear('b-pr', () => 0)
    expect(s.barks).toEqual(['Printed. The concert is tomorrow. Sleep when you are ready.'])
    expect(s.hear('b-dir', () => 0).some((p) => p.startsWith('Tomorrow the hall'))).toBe(true)
  })

  it('normal keeps the dated lines (its date is printed)', () => {
    const s = setup('normal')
    expect(s.hear('b-dir', () => 0).filter((p) => DATED.test(p)).length).toBe(2)
  })
})
