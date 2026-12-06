import { describe, expect, it, vi } from 'vitest'
import { LabInterview, YES_TO_LEAVE, type Speaker } from './labInterview'
import type { Line } from './personnel'
import type { ChoicePresentedPayload } from '@/narrative/engine/types'

// Fixture lines (the mechanism's shape: two for the Doctor, one for the historian), independent of the content's text.
const L = (text: string): Line => ({ text })
const OPENING: Speaker[] = [
  { npcId: 'doc', speaker: 'Doctor', lines: [L('doc 1'), L('doc 2')] },
  { npcId: 'his', speaker: 'Second assistant', lines: [L('his 1')] },
]

function setup(o: Partial<ConstructorParameters<typeof LabInterview>[0]> = {}) {
  const shown: ChoicePresentedPayload[] = []
  const onComplete = vi.fn()
  const iv = new LabInterview({ present: (p) => shown.push(p), onComplete, ...o })
  iv.begin(OPENING)
  const last = () => shown[shown.length - 1]
  return { iv, shown, onComplete, last }
}

describe('staff talk: the Opening (Doctor + historian)', () => {
  it('the Doctor\'s two lines and the historian\'s one: three yes answers complete the Opening, once', () => {
    const { iv, onComplete, last } = setup()
    for (const id of ['doc', 'doc', 'his']) {
      expect(iv.approach(id)).toBe(true)
      iv.answer(last().choiceId, 0)
    }
    expect(iv.counts).toEqual({ interactions: 3, yes: YES_TO_LEAVE, no: 0 })
    expect(onComplete).toHaveBeenCalledOnce()
    expect(iv.approach('doc')).toBe(false)
  })

  it('a no counts and the same line is asked again; the Doctor\'s second line comes only after a yes', () => {
    const { iv, shown, onComplete, last } = setup()
    iv.approach('doc')
    iv.answer(last().choiceId, 1)
    iv.approach('doc')
    expect(shown[1].prompt).toBe(shown[0].prompt)
    iv.answer(last().choiceId, 0)
    iv.approach('doc')
    expect(last().prompt).toBe('doc 2')
    expect(onComplete).not.toHaveBeenCalled()
  })

  it('KNOWN NEGATIVE: two yes answers are not enough; someone out of lines asks nothing', () => {
    const { iv, onComplete, last } = setup()
    iv.approach('his')
    iv.answer(last().choiceId, 0)
    expect(iv.approach('his')).toBe(false)
    iv.approach('doc')
    iv.answer(last().choiceId, 0)
    expect(onComplete).not.toHaveBeenCalled()
  })

  it('one question at a time; strangers and other prefixes are ignored; stale ones consumed', () => {
    const { iv, last } = setup()
    expect(iv.approach('doc')).toBe(true)
    expect(iv.approach('his')).toBe(false)
    expect(iv.answer('talk:doc', 0)).toBe(false)
    expect(iv.answer('lab:his', 0)).toBe(true)
    expect(iv.counts.interactions).toBe(0)
    iv.answer(last().choiceId, 0)
    expect(iv.approach('visitor-9')).toBe(false)
  })
})

describe('staff talk: the roam (any answer moves on, never completes)', () => {
  it('custom options are shown; a "no"-side answer still moves the person on', () => {
    const shown: ChoicePresentedPayload[] = []
    const iv = new LabInterview({ present: (p) => shown.push(p), goal: Infinity, anyAnswerAdvances: true, prefix: 'talk:' })
    iv.begin([{ npcId: 'doc', speaker: 'Doctor', lines: [{ text: 'Settling in?', options: ['Thank you', 'Something feels wrong'] }] }])
    iv.approach('doc')
    expect(shown[0].options.map((o) => o.text)).toEqual(['Thank you', 'Something feels wrong'])
    expect(shown[0].choiceId).toBe('talk:doc')
    iv.answer('talk:doc', 1)
    expect(iv.approach('doc')).toBe(false)
    expect(iv.done).toBe(false)
  })
})

describe('has(): a line waits, asked by nothing (owner 2026-12-03: the marker reads it)', () => {
  it('true while a line is left, false once the lines run out; KNOWN NEGATIVE: unknown body, stopped interview', () => {
    const shown: ChoicePresentedPayload[] = []
    const iv = new LabInterview({ present: (p) => shown.push(p), goal: Infinity, anyAnswerAdvances: true, prefix: 'talk:' })
    expect(iv.has('doc')).toBe(false)
    iv.begin([{ npcId: 'doc', speaker: 'Doctor', lines: [{ text: 'Settling in?' }] }])
    expect(iv.has('doc')).toBe(true)
    expect(shown).toHaveLength(0)
    expect(iv.has('nobody')).toBe(false)
    iv.approach('doc')
    iv.answer(shown[0].choiceId, 1)
    expect(iv.has('doc')).toBe(false)
    iv.begin([{ npcId: 'doc', speaker: 'Doctor', lines: [{ text: 'Again?' }] }])
    iv.stop()
    expect(iv.has('doc')).toBe(false)
  })
})

describe('Opening pass T-A: the Doctor first; what he heard; the speaker hears the ask', () => {
  it('with a first speaker the others carry no line until that speaker\'s first line is answered (a no counts too)', () => {
    const onAsk = vi.fn()
    const shown: ChoicePresentedPayload[] = []
    const iv = new LabInterview({ present: (p) => shown.push(p), onAsk })
    iv.begin(OPENING, 'doc')
    expect([iv.has('his'), iv.approach('his')]).toEqual([false, false])
    expect(shown).toHaveLength(0)
    expect(iv.has('doc')).toBe(true)
    iv.approach('doc')
    expect(onAsk).toHaveBeenCalledWith('doc')
    iv.answer(shown[0].choiceId, 1)
    expect([iv.has('his'), iv.approach('his')]).toEqual([true, true])
  })
  it('KNOWN NEGATIVE: a first speaker who is not in the lab gates nobody; begin() without one gates nobody', () => {
    const iv = new LabInterview({ present: () => {} })
    iv.begin(OPENING, 'tech')
    expect(iv.has('his')).toBe(true)
    iv.begin(OPENING)
    expect(iv.has('his')).toBe(true)
  })
  it('heard(): each answered line in order, the same line twice after a no; begin() clears it', () => {
    const { iv, last } = setup()
    iv.approach('doc')
    iv.answer(last().choiceId, 1)
    iv.approach('doc')
    iv.answer(last().choiceId, 0)
    iv.approach('doc')
    iv.answer(last().choiceId, 0)
    expect(iv.heard('doc').map((l) => l.text)).toEqual(['doc 1', 'doc 1', 'doc 2'])
    expect(iv.heard('his')).toEqual([])
    iv.begin(OPENING)
    expect(iv.heard('doc')).toEqual([])
  })
})

describe('rebind: the people keep their place in new bodies (owner 2026-12-04: the shifts stay, the interview follows)', () => {
  const NAMED: Speaker[] = [
    { npcId: 'npc-1', who: 'director', speaker: 'Doctor', lines: [L('doc 1'), L('doc 2')] },
    { npcId: 'npc-3', who: 'historian', speaker: 'Second assistant', lines: [L('his 1')] },
  ]
  const bodies = (m: Record<string, string>) => (who: string) => m[who]

  it('lines, answers and who speaks first move to the new body; the old one holds nothing', () => {
    const t = setup()
    t.iv.begin(NAMED, 'npc-1')
    t.iv.rebind(bodies({ director: 'npc-15', historian: 'npc-17' }))
    expect(t.iv.has('npc-1')).toBe(false)
    expect(t.iv.has('npc-17')).toBe(false) // the Doctor still speaks first, in her new body
    expect(t.iv.approach('npc-15')).toBe(true)
    t.iv.answer(t.last().choiceId, 0)
    t.iv.rebind(bodies({ director: 'npc-26' }))
    expect(t.iv.heard('npc-26').map((l) => l.text)).toEqual(['doc 1'])
    expect(t.iv.approach('npc-26')).toBe(true)
    expect(t.last().prompt).toBe('doc 2')
  })

  it('a question open while the body changes still takes its answer', () => {
    const t = setup()
    t.iv.begin(NAMED)
    t.iv.approach('npc-1')
    t.iv.rebind(bodies({ director: 'npc-15' }))
    t.iv.answer(t.last().choiceId, 0)
    expect(t.iv.counts.yes).toBe(1)
    expect(t.iv.busy).toBe(false)
  })

  it('KNOWN NEGATIVE: someone not on board, or a speaker with no `who`, keeps the old id', () => {
    const t = setup()
    t.iv.begin(NAMED)
    t.iv.rebind(bodies({}))
    expect(t.iv.has('npc-1')).toBe(true)
    t.iv.begin(OPENING)
    t.iv.rebind(() => 'npc-99')
    expect(t.iv.has('doc')).toBe(true)
    expect(t.iv.has('npc-99')).toBe(false)
  })
})

describe('the end waits for the Doctor (owner 2026-12-04)', () => {
  const NIGHT: Speaker[] = [
    { npcId: 'd', who: 'director', endNeeds: true, speaker: 'Doctor', lines: [L('doc 1'), L('doc 2'), L('doc 3')] },
    { npcId: 't', who: 'technician', speaker: 'First assistant', lines: [L('tech 1')] },
  ]
  const aboard = (m: Record<string, string>) => (who: string) => m[who]
  const yes = (t: ReturnType<typeof setup>, id: string) => {
    expect(t.iv.approach(id)).toBe(true)
    t.iv.answer(t.last().choiceId, 0)
  }

  it('KNOWN NEGATIVE: with her aboard, a third yes given to someone else ends it', () => {
    const t = setup()
    t.iv.begin(NIGHT, 'd')
    for (const id of ['d', 'd', 't']) yes(t, id)
    expect(t.onComplete).toHaveBeenCalledOnce()
  })

  it('away: an earlier yes still counts, the line that would end it is not put; back: it is, and it ends', () => {
    const t = setup()
    t.iv.begin(NIGHT, 'd')
    yes(t, 'd')
    t.iv.rebind(aboard({ technician: 't' }))
    yes(t, 't')
    expect(t.iv.counts.yes).toBe(2)
    expect(t.iv.has('d')).toBe(false) // not on her way out either
    expect(t.iv.approach('d')).toBe(false)
    t.iv.rebind(aboard({ director: 'd2', technician: 't' }))
    yes(t, 'd2')
    expect(t.onComplete).toHaveBeenCalledOnce()
  })

  it('a third yes to a question left open as she leaves: counted, and the end happens when she is back, once', () => {
    const t = setup()
    t.iv.begin(NIGHT, 'd')
    yes(t, 'd')
    yes(t, 'd')
    t.iv.approach('t')
    t.iv.rebind(aboard({ technician: 't' }))
    t.iv.answer(t.last().choiceId, 0)
    expect(t.iv.counts.yes).toBe(YES_TO_LEAVE)
    expect(t.onComplete).not.toHaveBeenCalled()
    t.iv.rebind(aboard({ director: 'd2', technician: 't' }))
    t.iv.rebind(aboard({ director: 'd2', technician: 't' }))
    expect(t.onComplete).toHaveBeenCalledOnce()
  })
})

describe('deny slice 1: the Doctor\'s compliance check (Q64)', () => {
  const D = (text: string, warn?: string): Line => ({ text, deny: warn ? { warn } : {} })
  const doctor = (): Speaker[] => [
    { npcId: 'doc', speaker: 'Doctor', lines: [D('d1'), D('d2'), D('d3'), D('d4', 'd4 once more')] },
    { npcId: 'his', speaker: 'Historian', lines: [L('h1'), L('h2')] },
  ]
  function rig() {
    const shown: ChoicePresentedPayload[] = []
    const steps: string[] = []
    const iv = new LabInterview({ present: (p) => shown.push(p), chain: true, goal: Infinity, onDeny: (s, id, l) => steps.push(`${s} ${id} ${l.text}`) })
    iv.begin(doctor(), 'doc')
    const say = (option: number) => iv.answer(shown[shown.length - 1].choiceId, option)
    const ask = () => (iv.approach('doc'), shown[shown.length - 1].prompt)
    return { iv, shown, steps, say, ask }
  }

  it('a no to each line moves her on; line 4 brings one warning, the no to it disables him and stops the interview', () => {
    const r = rig()
    for (const t of ['d1', 'd2', 'd3', 'd4']) {
      expect(r.ask()).toBe(t)
      r.say(1)
    }
    expect(r.shown[r.shown.length - 1].prompt).toBe('d4 once more') // the warning, put at once
    expect(r.steps).toEqual(['warned doc d4'])
    r.say(1)
    expect(r.steps).toEqual(['warned doc d4', 'disabled doc d4'])
    expect(r.iv.isActive).toBe(false)
    expect(r.iv.approach('his')).toBe(false)
  })

  it('a yes to the warning complies: no loss, her check is over', () => {
    const r = rig()
    for (let k = 0; k < 4; k++) (r.ask(), r.say(1))
    r.say(0)
    expect(r.steps).toEqual(['warned doc d4', 'comply doc d4'])
    expect(r.iv.isActive).toBe(true)
  })

  it('one yes ends the check: after it a no repeats the line (Q54), and no warning or loss can come', () => {
    const r = rig()
    r.ask()
    r.say(0) // d1 yes: the chain puts d2 at once
    expect(r.steps).toEqual(['comply doc d1'])
    r.say(1) // d2 no: the line waits
    expect(r.ask()).toBe('d2')
    for (const o of [0, 0]) r.say(o) // d2, d3 yes (chained)
    r.say(1) // d4 no: no warning now
    expect(r.ask()).toBe('d4')
    expect(r.steps).toEqual(['comply doc d1'])
  })

  it('KNOWN NEGATIVE: lines without `deny` keep the old rule: a no repeats the line, nothing is lost', () => {
    const shown: ChoicePresentedPayload[] = []
    const onDeny = vi.fn()
    const iv = new LabInterview({ present: (p) => shown.push(p), onDeny })
    iv.begin(OPENING)
    for (let k = 0; k < 5; k++) (iv.approach('doc'), iv.answer(shown[shown.length - 1].choiceId, 1))
    expect(shown.map((p) => p.prompt)).toEqual(['doc 1', 'doc 1', 'doc 1', 'doc 1', 'doc 1'])
    expect(onDeny).not.toHaveBeenCalled()
  })
})
