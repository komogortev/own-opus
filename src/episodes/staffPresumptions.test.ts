/**
 * F10 (playtest C4): four staff lines said something about play that was not so. One assert per line: the lift, the
 * third shelf, his sister, the morning question.
 */
import { describe, expect, it } from 'vitest'
import type { ChoicePresentedPayload } from '@/narrative/engine/types'
import { MotifRegistry } from '@/narrative/motifs'
import { createState } from '@/narrative/store'
import { GATE_SETS } from '@/station/venueGates'
import { PhaseTalk } from './phaseTalk'
import { OPENING_LINES, type PersonnelId } from './personnel'
import type { EpisodeId } from '@/station/venueDirector'

const STAFF = new Map<PersonnelId, string>([['director', 'b-dir'], ['technician', 'b-tech'], ['historian', 'b-his'], ['pr', 'b-pr']])
const at = (h: number, m = 0) => h * 60 + m

function setup(after: EpisodeId, start: number) {
  const shown: ChoicePresentedPayload[] = []
  const clock = { minutes: start }
  let t = 0
  const state = createState({ mode: 'normal', substrate: 'clone' })
  const talk = new PhaseTalk({
    present: (p) => shown.push(p), bark: () => {}, staff: () => STAFF, roleOf: () => null, visitors: () => [],
    state: () => state, motifs: new MotifRegistry(), showStance: () => false, now: () => (t += 100), clock: () => clock.minutes,
  })
  /** Everything one body asks now, each answered with the first reply. */
  const hear = (id: string) => {
    const heard: string[] = []
    for (let i = 0; i < 8 && talk.hasDialog(id); i++) {
      talk.approach(id)
      const p = shown[shown.length - 1]!
      heard.push(p.prompt)
      talk.answer(p.choiceId, 0)
    }
    return heard.join('\n')
  }
  talk.breakStarted(after)
  return { hear, clock }
}

describe('F10 staff lines say only what play bears out', () => {
  it('the lift: nothing closes it to him, so nobody says it is not his', () => {
    expect(Object.values(GATE_SETS).flat()).not.toContain('dock-gate')
    const said = (OPENING_LINES.director ?? []).map((l) => `${l.text} ${l.closing ?? ''}`).join('\n')
    expect(said).not.toMatch(/lift is not yours/i)
  })

  it('the third shelf: not seconds after "Will you look with me?", only once an hour has passed', () => {
    const s = setup('Opening', at(9))
    const first = s.hear('b-his')
    expect(first).toMatch(/Will you look with me/)
    expect(first).not.toMatch(/third shelf after all/)
    s.clock.minutes += 61
    expect(s.hear('b-his')).toMatch(/third shelf after all/)
  })

  it('his sister: the line does not claim he asked', () => {
    const said = setup('Zoo', at(14)).hear('b-his')
    expect(said).toMatch(/sister/)
    expect(said).not.toMatch(/You asked about your sister/)
  })

  it('the morning question: "Every morning" and a dream "today" only in the morning', () => {
    expect(setup('Opening', at(9)).hear('b-dir')).toMatch(/Every morning I will ask you one thing/)
    const night = setup('Opening', at(20, 6)).hear('b-dir')
    expect(night).toMatch(/dream/)
    expect(night).not.toMatch(/Every morning/)
  })
})
