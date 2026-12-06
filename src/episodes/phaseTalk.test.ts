import { describe, expect, it } from 'vitest'
import { BARKS, playable, STAFF_LINES, type Phase } from '@/narrative/content/staffLines'
import { CONCERT_CHOICE, RECEPTION_CHOICES } from '@/narrative/content/visitContent'
import { END_BEATS } from '@/narrative/content/endBeats'
import type { ChoicePresentedPayload } from '@/narrative/engine/types'
import { MotifRegistry } from '@/narrative/motifs'
import { COUNTERS, createState, type NarrativeState } from '@/narrative/store'
import { PhaseTalk, TONE_PREFIX, type PhaseTalkOptions } from './phaseTalk'
import { ROAM_LINES, type PersonnelId } from './personnel'

const STAFF = new Map<PersonnelId, string>([['director', 'b-dir'], ['technician', 'b-tech'], ['historian', 'b-his'], ['pr', 'b-pr']])
const ROLES: Record<string, 'guard' | 'barista' | 'visitor'> = { 'b-g1': 'guard', 'b-bar': 'barista', 'v1': 'visitor', 'v2': 'visitor', 'v3': 'visitor' }

function setup(o: Partial<PhaseTalkOptions> = {}) {
  const shown: ChoicePresentedPayload[] = []
  const barks: string[] = []
  let t = 0
  const state: NarrativeState = createState({ mode: 'normal', substrate: 'clone' }) // the AI draw has its own tests (N2)
  const talk = new PhaseTalk({
    present: (p) => shown.push(p),
    bark: (_s, text) => barks.push(text),
    staff: () => STAFF,
    roleOf: (id) => ROLES[id] ?? null,
    visitors: () => ['v1', 'v2', 'v3'],
    state: () => state,
    motifs: new MotifRegistry(),
    showStance: () => false,
    now: () => (t += 100),
    rnd: () => 0,
    ...o,
  })
  /** Walk up to every staff body, answer what is asked; the prompts heard. */
  const talkToStaff = () => {
    const heard: string[] = []
    for (let round = 0; round < 8; round++) for (const id of STAFF.values()) { // Q131: the first roam's pools are longer
      const n = shown.length
      if (talk.approach(id) && shown.length > n) {
        heard.push(shown[n].prompt)
        talk.answer(shown[n].choiceId, 0)
        if (shown.length > n + 1) talk.answer(shown[shown.length - 1].choiceId, 0) // N10: a reply put at once is acknowledged
      }
    }
    return heard
  }
  return { talk, shown, barks, state, talkToStaff }
}

/** Does the staff say this phase's own lines (and none of the Roam lines, unless it is the roam)? */
function saysPhaseLines(heard: string[], phase: Phase): boolean {
  const want = Object.values(STAFF_LINES[phase]).flatMap((l) => playable(l).map((x) => x.text))
  const roam = Object.values(ROAM_LINES).flat().map((l) => l.text)
  return want.length > 0 && want.every((w) => heard.includes(w)) && (phase === 'Roam' || !heard.some((h) => roam.includes(h)))
}

/** The old wiring: the roam lines after every episode, nothing during the Reception or the Concert. */
const LEGACY: Partial<PhaseTalkOptions> = { linesFor: (p) => (p === 'Roam' || p === 'Zoo' ? ROAM_LINES : {}) }

describe('phase talk: staff lines per phase', () => {
  it('the roam after the Opening plays the Roam lines', () => {
    const { talk, talkToStaff } = setup()
    talk.breakStarted('Opening')
    expect(saysPhaseLines(talkToStaff(), 'Roam')).toBe(true)
  })

  for (const [phase, run] of [
    ['Zoo', (t: PhaseTalk) => (t.episodeStarted('Zoo'), t.breakStarted('Zoo'))],
    ['Reception', (t: PhaseTalk) => t.episodeStarted('Reception')],
    ['Concert', (t: PhaseTalk) => t.episodeStarted('Concert')],
  ] as const) {
    it(`${phase}: the personnel say the ${phase} lines`, () => {
      const { talk, talkToStaff } = setup()
      run(talk)
      expect(saysPhaseLines(talkToStaff(), phase)).toBe(true)
    })
    it(`KNOWN POSITIVE ${phase}: the old wiring fails the same check`, () => {
      const { talk, talkToStaff } = setup(LEGACY)
      run(talk)
      expect(saysPhaseLines(talkToStaff(), phase)).toBe(false)
    })
  }

  it('in the Zoo itself (behind the glass) the personnel say nothing', () => {
    const { talk, talkToStaff } = setup()
    talk.episodeStarted('Zoo')
    expect(talkToStaff()).toEqual([])
  })
})

describe('phase talk: Reception tone choices', () => {
  it('guests in arrival order carry the tone choices; an answer counts its stance and grants its motif', () => {
    const { talk, shown, state } = setup()
    talk.episodeStarted('Reception')
    expect(talk.approach('v1')).toBe(true)
    const c = shown[shown.length - 1]
    expect(c.choiceId).toBe(`${TONE_PREFIX}${RECEPTION_CHOICES[0].id}`)
    expect(c.options).toHaveLength(3)
    const himself = RECEPTION_CHOICES[0].options.findIndex((o) => o.stance === 'himself')
    expect(talk.answer(c.choiceId, himself)).toBe(true)
    expect(state.counters[COUNTERS.stance('himself')]).toBe(1)
    expect(state.motifs).toContain(RECEPTION_CHOICES[0].options[himself].grants)
    // Answered once: the same guest now barks instead of asking again.
    const n = shown.length
    talk.approach('v1')
    expect(shown.length).toBe(n)
  })
  it('KNOWN POSITIVE: with no guests present nobody asks a tone choice', () => {
    const { talk, shown } = setup({ visitors: () => [] })
    talk.episodeStarted('Reception')
    talk.approach('v1')
    expect(shown.some((s) => s.choiceId.startsWith(TONE_PREFIX))).toBe(false)
  })
})

describe('phase talk: the Reception scene hooks (pass 2026-12-04)', () => {
  it('guests() lists who carries a question; onAsk names the asker; onToneAnswered gets the reply; answered guests leave the list', () => {
    const asked: string[] = []
    const answered: [string, string][] = []
    const { talk, shown } = setup({ onAsk: (id) => asked.push(id), onToneAnswered: (id, r) => answered.push([id, r.stance]) })
    talk.episodeStarted('Reception')
    expect([...talk.guests().keys()]).toEqual(['v1', 'v2', 'v3'])
    expect(talk.guests().get('v1')!.id).toBe(RECEPTION_CHOICES[0].id)
    talk.approach('v1')
    expect(asked).toEqual(['v1'])
    const expected = RECEPTION_CHOICES[0].options.findIndex((o) => o.stance === 'expected')
    talk.answer(shown[shown.length - 1].choiceId, expected)
    expect(answered).toEqual([['v1', 'expected']])
    expect([...talk.guests().keys()]).toEqual(['v2', 'v3'])
  })
  it('KNOWN NEGATIVE: a staff line opens no onAsk, and outside the Reception nobody is a guest', () => {
    const asked: string[] = []
    const { talk } = setup({ onAsk: (id) => asked.push(id) })
    talk.episodeStarted('Reception')
    talk.approach('b-dir')
    expect(asked).toEqual([])
    talk.episodeStarted('Zoo')
    expect(talk.guests().size).toBe(0)
  })
})

describe('phase talk: the Concert word', () => {
  it('the fourth assistant asks for the word to the hall before their own line; it counts as a stance', () => {
    const { talk, shown, state } = setup()
    talk.episodeStarted('Concert')
    talk.approach('b-pr')
    expect(shown[shown.length - 1].prompt).toBe(CONCERT_CHOICE.prompt)
    talk.answer(shown[shown.length - 1].choiceId, 0)
    expect(state.counters[COUNTERS.stance('expected')]).toBe(1)
    talk.approach('b-pr')
    expect(shown[shown.length - 1].prompt).toBe(STAFF_LINES.Concert.pr![0].text)
  })
})

describe('phase talk: barks', () => {
  for (const [ep, pool] of [['Zoo', 'Zoo'], ['Reception', 'Reception'], ['Concert', 'Concert']] as const) {
    it(`${ep}: guards, baristas and visitors bark from their role's pool`, () => {
      const { talk, barks } = setup({ visitors: () => [] })
      talk.episodeStarted(ep)
      // N4: at the Zoo the first visitor he speaks to carries the glass choice; answered, it barks like the rest.
      if (ep === 'Zoo') talk.approach('v3'), talk.answer(`${TONE_PREFIX}zoo:glass`, 2)
      for (const id of ['b-g1', 'b-bar', 'v3']) talk.approach(id)
      expect(barks).toHaveLength(3)
      for (const [i, role] of (['guard', 'barista', 'visitor'] as const).entries()) expect([...BARKS[role].any, ...BARKS[role][pool]!]).toContain(barks[i])
    })
  }
  it('KNOWN POSITIVE: bodies with no role (the personnel) do not bark; the cooldown holds a second bark back', () => {
    const { talk, barks } = setup({ now: () => 0, visitors: () => [] })
    talk.episodeStarted('Zoo')
    talk.ambient('b-dir')
    talk.approach('b-dir')
    expect(barks).toHaveLength(0)
    expect(talk.canChat('b-dir')).toBe(false)
    talk.ambient('b-g1')
    talk.ambient('b-bar')
    expect(barks).toHaveLength(1) // walking past: the cooldown holds the second back
    talk.approach('b-bar')
    expect(barks).toHaveLength(2) // the interact key asked: cooldowns waived (owner 2026-12-03)
  })

  it('hasDialog reports a waiting staff line without asking it; KNOWN NEGATIVE: none outside a phase', () => {
    const { talk, shown } = setup()
    expect(talk.hasDialog('b-his')).toBe(false)
    talk.breakStarted('Opening')
    expect(talk.hasDialog('b-his')).toBe(true)
    expect(shown).toHaveLength(0)
    expect(talk.hasDialog('b-g1')).toBe(false)
  })
})

describe('source gap 3: the archive voice from the historian (T13)', () => {
  const walkRoam = (pick: 0 | 1) => {
    const s = setup()
    s.talk.breakStarted('Opening')
    // Staff lines only: the historian's thread stage (N4) ends the walk unanswered.
    for (let i = 0; i < 8; i++) if (s.talk.approach('b-his') && !s.shown[s.shown.length - 1].choiceId.startsWith('tone:thread:')) { const n = s.shown.length; s.talk.answer(s.shown[n - 1].choiceId, pick); if (s.shown.length > n) s.talk.answer(s.shown[s.shown.length - 1].choiceId, 0) } // N10: a reply put at once is acknowledged
    return s
  }
  it('"Play it" grants the lived outside motif, logged once', () => {
    const { state, shown } = walkRoam(0)
    expect(shown.some((p) => /third shelf after all/.test(p.prompt))).toBe(true)
    expect(state.motifs).toEqual(['ar.lived.poet-voice'])
    expect(state.log.filter((e) => e.kind === 'motif')).toHaveLength(1)
  })
  it('"Leave it" grants nothing', () => {
    expect(walkRoam(1).state.motifs).toEqual([])
  })
})

describe('review 2026-12-04 finding 1: an end beat survives a shift change', () => {
  it('a question asked with a callback outlives refresh(); its answer still runs the callback (the end card)', () => {
    const { talk, shown } = setup()
    talk.episodeStarted('Concert')
    const done: number[] = []
    talk.ask(END_BEATS[0], (o) => done.push(o))
    const id = shown[shown.length - 1].choiceId
    expect(talk.openFlowChoice()).toBe(id)
    talk.refresh() // the personnel changed: the talk is re-dealt
    expect(talk.openFlowChoice()).toBe(id)
    talk.answer(id, 0)
    expect(done).toEqual([0])
    expect(talk.openFlowChoice()).toBeNull()
  })
  it('KNOWN NEGATIVE: an ordinary tone question (no callback) is still dropped by refresh()', () => {
    const { talk, shown, state } = setup()
    talk.episodeStarted('Concert')
    talk.approach('b-pr')
    const id = shown[shown.length - 1].choiceId
    expect(talk.openFlowChoice()).toBeNull()
    talk.refresh()
    talk.answer(id, 0) // stale
    expect(state.counters[COUNTERS.stance('expected')] ?? 0).toBe(0)
  })
})
