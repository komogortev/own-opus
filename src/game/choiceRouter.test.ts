/** M4.6a: dialog answers and presented choices out of `StationModule`; the order is behaviour. */
import { describe, expect, it, vi } from 'vitest'
import type { ChoiceMadeStimulus } from '@/episodes/choiceDialog'
import { branchesTaken } from '@/narrative/branchLog'
import { createState, type NarrativeState } from '@/narrative/store'
import { MEDITATE_CHOICE, checkPresented, gateChoice, meditateQuestion, routeChoice, type ChoiceHandlers } from './choiceRouter'
import { StoryLog } from './storyLog'

const answer = (choiceId: string, option: number, entityId = 'Doctor') => ({ type: 'choice_made', entityId, payload: { choiceId, option } }) as unknown as ChoiceMadeStimulus
const claims = (...ids: string[]) => ({ answer: vi.fn((id: string) => ids.includes(id)) })

function handlers(o: Partial<ChoiceHandlers> = {}) {
  return { meditate: vi.fn(() => 'Day 1 08:05'), story: new StoryLog(), ...o }
}

describe('routeChoice (M4.6a)', () => {
  it('meditation: yes skips and says so, no only closes; both handled, nobody else asked', () => {
    const talk = claims(MEDITATE_CHOICE)
    const h = handlers({ talk })
    expect(routeChoice(answer(MEDITATE_CHOICE, 0), h)).toBe('handled')
    expect(h.meditate).toHaveBeenCalledTimes(1)
    expect(h.story.last).toBe('he meditates: an hour passes (Day 1 08:05)')
    expect(routeChoice(answer(MEDITATE_CHOICE, 1), h)).toBe('handled')
    expect(h.meditate).toHaveBeenCalledTimes(1)
    expect(talk.answer).not.toHaveBeenCalled()
  })

  it('F1: meditating answers on screen with the new time (playtest C6)', () => {
    const notice = vi.fn()
    routeChoice(answer(MEDITATE_CHOICE, 0), handlers({ notice } as never))
    expect(notice).toHaveBeenCalledWith('Meditation', 'An hour passes. It is Day 1 08:05.')
  })

  it('an id claimed by both talk and the interview goes to talk only', () => {
    const talk = claims('x'), interview = claims('x')
    const h = handlers({ talk, interview })
    expect(routeChoice(answer('x', 1), h)).toBe('handled')
    expect(interview.answer).not.toHaveBeenCalled()
    expect(h.story.last).toBe('talk: second answer to Doctor')
  })

  it('the interview before the prompt points', () => {
    const interview = claims('lab:q1'), prompts = claims('lab:q1')
    const h = handlers({ interview, prompts })
    expect(routeChoice(answer('lab:q1', 0), h)).toBe('handled')
    expect(prompts.answer).not.toHaveBeenCalled()
    expect(h.story.last).toBe('lab: yes to Doctor')
  })

  it('a point answer is told even when no point claims it; unclaimed answers are emitted', () => {
    const h = handlers({ prompts: claims() })
    expect(routeChoice(answer('pt:bed', 1), h)).toBe('emit')
    expect(h.story.last).toBe('pt:bed: no')
    expect(routeChoice(answer('ph.critic', 0), handlers())).toBe('emit')
    const p = handlers({ prompts: claims('pt:bed') })
    expect(routeChoice(answer('pt:bed', 0), p)).toBe('handled')
  })
})

describe('gateChoice (M4.6a)', () => {
  const c = (choiceId: string) => ({ choiceId, speakerId: 'critic', prompt: '?', options: [] })
  it('held while the interview runs; ph. choices dropped; the rest presented', () => {
    const story = new StoryLog()
    expect(gateChoice(c('ph.a'), true, story)).toBe('held')
    expect(story.last).toBe('choice ph.a held back: the lab interview runs')
    expect(gateChoice(c('ph.a'), false, story)).toBe('dropped')
    expect(story.last).toBe('placeholder choice ph.a held back: the written content asks instead')
    expect(gateChoice(c('tone:1'), false, story)).toBe('present')
    expect(story.last).toBe('choice tone:1 (critic) presented')
  })

  it('the meditation question is a new object per press', () => {
    expect(meditateQuestion()).not.toBe(meditateQuestion())
    expect(meditateQuestion().choiceId).toBe(MEDITATE_CHOICE)
  })
})

describe('routeChoice: the branch register log (2026-12-05)', () => {
  const taken = (st: NarrativeState) => branchesTaken(st.log)

  it('a live prompt point logs its resolution; a stale one (not live) and a stale interview answer log nothing', () => {
    const st = createState({ mode: 'normal', substrate: 'clone' })
    const prompts = { answer: vi.fn((id: string) => id.startsWith('pt:')), liveIds: ['bed'] }
    routeChoice(answer('pt:bed', 1), handlers({ prompts, state: () => st }))
    routeChoice(answer('pt:cassette', 0), handlers({ prompts, state: () => st })) // not live: nothing resolved
    const interview = { answer: vi.fn(() => true), counts: { interactions: 0 }, done: false } // claims it, counts nothing: stale
    routeChoice(answer('lab:director', 0), handlers({ interview, state: () => st }))
    expect(taken(st)).toEqual(['B13:stay-up'])
  })

  it('a counted answer to the Doctor logs B3 only (Q131: the chain and its row B4 are gone), whether or not a line followed at once', () => {
    const st = createState({ mode: 'normal', substrate: 'clone' })
    const counts = { interactions: 0 }
    const interview = { counts, busy: false, answer: vi.fn(() => (counts.interactions++, true)) }
    interview.busy = true // "Can I ask more?": her detail was put at once
    routeChoice(answer('lab:director', 1), handlers({ interview, state: () => st }))
    interview.busy = false
    routeChoice(answer('lab:director', 0), handlers({ interview, state: () => st }))
    expect(taken(st)).toEqual(['B3:no', 'B3:yes'])
  })

  it('Q64: a no answered while the next line is out (busy) logs B3:no only', () => {
    const st = createState({ mode: 'normal', substrate: 'clone' })
    const counts = { interactions: 0 }
    const interview = { counts, busy: true, answer: vi.fn(() => (counts.interactions++, true)) }
    routeChoice(answer('lab:director', 1), handlers({ interview, state: () => st }))
    expect(taken(st)).toEqual(['B3:no'])
  })

  it('without a state nothing is logged and routing is unchanged; an engine choice no row claims is reported', () => {
    const h = handlers()
    expect(routeChoice(answer('engine:x', 0), h)).toBe('emit')
    const st = createState({ mode: 'normal', substrate: 'clone' })
    const h2 = handlers({ state: () => st })
    expect(routeChoice(answer('engine:x', 0), h2)).toBe('emit')
    expect(h2.story.last).toMatch(/resolves no branch/)
    expect(st.log).toEqual([])
  })

  it('checkPresented reports a choice no row claims on the story line, and stays quiet for a claimed one', () => {
    const story = new StoryLog()
    checkPresented(meditateQuestion(), story)
    expect(story.last).toBe('')
    checkPresented({ choiceId: 'nowhere:1', speakerId: 'x', prompt: '?', options: [{ index: 0, text: 'ok' }] }, story)
    expect(story.last).toMatch(/nowhere:1 is presented but no branch claims it/)
  })
})
