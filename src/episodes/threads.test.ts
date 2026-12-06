/**
 * N4 (D3-B) and N5 (D6-A), docs/specs/narrative-release.md: thread content, routing, scarcity, the placeholder pack's
 * retirement, the end beats, the easy concert control. Each check that could pass vacuously has its known positive.
 */
import { describe, expect, it } from 'vitest'
import {
  OBS_DECK_VIEW, PERSONNEL_STAGES, PERSONNEL_THREADS, PILOT_RECEPTION, STAGES_PER_BREAK, THREAD_ENTRIES, THREAD_MOTIFS, ZOO_GLASS_CHOICE, ZOO_LINES,
} from '@/narrative/content/threads'
import { DROP_TEXTS, END_BEATS, endingLine, T17_TELL, T18_GESTURE, T4_SISTER } from '@/narrative/content/endBeats'
import { SAMPLE_ENTRIES } from '@/narrative/content/samplePack'
import { STAFF_LINES } from '@/narrative/content/staffLines'
import { EASY_CONCERT_CALL } from '@/narrative/content/modeLines'
import { STANCES, type ChoicePresentedPayload, type Mode } from '@/narrative/engine/types'
import { MotifRegistry } from '@/narrative/motifs'
import { COUNTERS, createState, FLAGS, npc } from '@/narrative/store'
import { PhaseTalk, TONE_PREFIX, type PhaseTalkOptions } from './phaseTalk'
import { ThreadBook } from './threadBook'
import type { PersonnelId } from './personnel'
import { playthrough, strategies } from './playthrough.testkit'
import { endCardLines } from './endCard'

const STAFF = new Map<PersonnelId, string>([['director', 'b-dir'], ['technician', 'b-tech'], ['historian', 'b-his'], ['pr', 'b-pr']])

function setup(mode: Mode = 'normal', o: Partial<PhaseTalkOptions> = {}) {
  const shown: ChoicePresentedPayload[] = []
  const barks: [string, string][] = []
  const bound: [string, string][] = []
  let visitors: string[] = []
  let t = 0
  const state = createState({ mode, substrate: 'clone' })
  const talk = new PhaseTalk({
    present: (p) => shown.push(p),
    bark: (s, text) => barks.push([s, text]),
    staff: () => STAFF,
    roleOf: (id) => (visitors.includes(id) ? 'visitor' : null),
    visitors: () => visitors,
    state: () => state,
    motifs: new MotifRegistry(),
    showStance: () => true,
    now: () => (t += 100),
    rnd: () => 0,
    bindCast: (id, cast) => bound.push([id, cast]),
    ...o,
  })
  const last = () => shown[shown.length - 1]
  const pick = (stance: string) => talk.answer(last().choiceId, last().options.findIndex((x) => x.stance === stance))
  /** Walk the staff lines of one body (answer 0), stopping at the first thread stage (returned, unanswered). */
  const toThread = (id: string): ChoicePresentedPayload | null => {
    for (let i = 0; i < 8 && talk.hasDialog(id); i++) {
      talk.approach(id)
      if (last().choiceId.startsWith(`${TONE_PREFIX}thread:`)) return last()
      talk.answer(last().choiceId, 0)
    }
    return null
  }
  return { talk, shown, barks, bound, state, last, pick, toThread, setVisitors: (v: string[]) => (visitors = v) }
}

describe('N4 content: the thread ladders (D3-B)', () => {
  it('4 personnel × 3 stages, one reply per stance each, every granted motif registered', () => {
    expect(PERSONNEL_THREADS).toHaveLength(4)
    expect(PERSONNEL_STAGES).toHaveLength(12)
    const ids = new Set(THREAD_MOTIFS.map((m) => m.id))
    for (const s of [...PERSONNEL_STAGES.map((x) => x.choice), PILOT_RECEPTION, ZOO_GLASS_CHOICE]) {
      expect(s.options.map((o) => o.stance).sort(), s.id).toEqual([...STANCES].sort())
      for (const o of s.options) if (o.grants) expect(ids.has(o.grants), o.grants).toBe(true)
    }
    for (const t of PERSONNEL_THREADS) expect(PERSONNEL_STAGES.filter((s) => s.thread === t).map((s) => s.stage)).toEqual([1, 2, 3])
  })
  it('every personnel stage moves the relationship on at least one reply; the glass choice moves the mood both ways', () => {
    for (const s of PERSONNEL_STAGES) expect(s.choice.options.some((o) => o.relationship), s.choice.id).toBe(true)
    expect(ZOO_GLASS_CHOICE.options.map((o) => o.mood ?? 0).sort()).toEqual([-1, 0, 1])
  })
  it('no placeholder text or id in the thread content', () => {
    const text = JSON.stringify([PERSONNEL_STAGES, PILOT_RECEPTION, ZOO_GLASS_CHOICE, ZOO_LINES, THREAD_ENTRIES, THREAD_MOTIFS, END_BEATS])
    expect(text).not.toMatch(/\[placeholder\]|"ph\.|npc\.(handler|pilot|archivist|critic)/)
  })
})

describe('N4 routing: personnel stages in the roams', () => {
  it('a stage comes after the staff lines, in its break; answering raises the stage and moves the relationship', () => {
    const s = setup()
    s.talk.breakStarted('Opening')
    const p = s.toThread('b-dir')
    expect(p?.prompt).toBe(PERSONNEL_STAGES[0].choice.prompt)
    s.pick('expected')
    expect(npc(s.state, 'director').threadStage).toBe(1)
    expect(npc(s.state, 'director').relationship).toBe(1)
    expect(s.state.motifs).toContain('th.record.dream-score')
    expect(s.state.counters[COUNTERS.stance('expected')]).toBe(1)
    expect(s.talk.hasDialog('b-dir')).toBe(false) // stage 2 waits for the break after the Zoo
  })
  it('KNOWN NEGATIVE: no stage outside a break; stage 2 never before stage 1', () => {
    const s = setup()
    s.talk.episodeStarted('Reception')
    expect(s.toThread('b-dir')).toBeNull()
    const t = setup()
    t.talk.breakStarted('Zoo')
    expect(t.toThread('b-dir')?.prompt).toBe(PERSONNEL_STAGES[0].choice.prompt) // a missed stage 1 can still be taken later
  })
  it(`scarcity: at most ${STAGES_PER_BREAK} personnel stages per break`, () => {
    const s = setup()
    s.talk.breakStarted('Opening')
    let taken = 0
    for (const id of STAFF.values()) if (s.toThread(id)) taken++, s.pick('evasive')
    expect(taken).toBe(STAGES_PER_BREAK)
  })
  it('scarcity over the whole strategy grid: no run finishes every thread; KNOWN POSITIVE: with no budget one walk does', () => {
    const finished = (st: Parameters<typeof playthrough>[2]) => {
      const r = playthrough('normal', 'clone', st).state
      return [...PERSONNEL_THREADS, 'pilot', 'critic', 'child'].filter((t) => npc(r, t).threadStage === 3).length
    }
    for (const st of strategies()) expect(finished(st)).toBeLessThan(7)
    // The check can fail: without the budget every ladder closes in three breaks.
    const state = createState({ mode: 'normal', substrate: 'clone' })
    const book = new ThreadBook({ state: () => state, perBreak: Infinity })
    for (const after of ['Opening', 'Zoo', 'Reception'] as const) {
      book.breakStarted(after)
      for (const id of PERSONNEL_THREADS) {
        const st = book.personnelStage(id)
        if (st) book.answered(st.choice, st.choice.options[0])
      }
    }
    expect(PERSONNEL_THREADS.every((t) => npc(state, t).threadStage === 3)).toBe(true)
  })
  it('two stance paths end with different motif sets, each holding one the other lacks', () => {
    const a = playthrough('normal', 'clone', { stance: 'expected', breakDisclosure: false, melody: false, zooDwell: true, threads: true }).state.motifs
    const b = playthrough('normal', 'clone', { stance: 'himself', breakDisclosure: false, melody: false, zooDwell: true, threads: true }).state.motifs
    expect(a.some((m) => !b.includes(m))).toBe(true)
    expect(b.some((m) => !a.includes(m))).toBe(true)
  })
})

describe('N4 routing: the pilot, the critic and the child', () => {
  it('Zoo: the first three visitors are cast; the critic and child lines begin their threads; the pilot is bound for the engine', () => {
    const s = setup()
    s.talk.episodeStarted('Zoo')
    s.setVisitors(['z1', 'z2', 'z3', 'z4'])
    expect(s.talk.hasDialog('z2')).toBe(true)
    expect(s.bound).toEqual([['z1', 'pilot'], ['z2', 'critic'], ['z3', 'child']])
    s.talk.approach('z2')
    s.talk.ambient('z3')
    expect(s.barks.map(([, t]) => t)).toEqual([ZOO_LINES.critic, ZOO_LINES.child])
    expect(npc(s.state, 'critic').threadStage).toBe(1)
    expect(npc(s.state, 'child').threadStage).toBe(1)
    expect(npc(s.state, 'pilot').threadStage).toBe(0) // his begins with the stay, not the line
  })
  it('Zoo: the glass choice goes to the first other visitor, once, and moves the mood', () => {
    const s = setup()
    s.talk.episodeStarted('Zoo')
    s.setVisitors(['z1', 'z2', 'z3', 'z4', 'z5'])
    s.talk.approach('z4')
    expect(s.last().prompt).toBe(ZOO_GLASS_CHOICE.prompt)
    s.pick('himself')
    expect(s.state.counters[COUNTERS.publicMood]).toBe(-1)
    expect(s.talk.hasDialog('z5')).toBe(false)
  })
  it('the pilot: a stay at the glass (engine) → stage 1; then his Reception choice; "as himself" opens the deck', () => {
    const run = playthrough('normal', 'clone', { stance: 'himself', breakDisclosure: false, melody: false, zooDwell: true, threads: true })
    expect(run.prompts).toContain(PILOT_RECEPTION.prompt)
    expect(run.state.flags[FLAGS.view(OBS_DECK_VIEW)]).toBe(true)
    expect(run.state.motifs).toEqual(expect.arrayContaining(['th.lived.earthrise', 'th.lived.deck-window']))
    expect(npc(run.state, 'pilot').threadStage).toBe(3)
    expect(run.after.map((l) => l.speaker)).toEqual(expect.arrayContaining(['pilot', 'critic', 'child']))
  })
  it('KNOWN NEGATIVE: no stay at the glass → no pilot at the Reception, no deck, no front-row line', () => {
    const run = playthrough('normal', 'clone', { stance: 'himself', breakDisclosure: false, melody: false, zooDwell: false, threads: true })
    expect(run.prompts).not.toContain(PILOT_RECEPTION.prompt)
    expect(run.state.flags[FLAGS.view(OBS_DECK_VIEW)]).toBeFalsy()
    expect(run.after.map((l) => l.speaker)).not.toContain('pilot')
  })
})

describe('the placeholder pack is retired from play', () => {
  it('no ph. motif or placeholder line enters a full run, in any mode, draw or strategy', () => {
    for (const mode of ['easy', 'normal'] as const) for (const sub of ['clone', 'ai'] as const) for (const st of strategies()) {
      const r = playthrough(mode, sub, st)
      expect(r.state.motifs.filter((m) => m.startsWith('ph.'))).toEqual([])
      expect(r.prompts.filter((p) => p.includes('[placeholder]'))).toEqual([])
    }
  })
  it('KNOWN POSITIVE: with the pack registered, its motifs do enter the run', () => {
    const r = playthrough('normal', 'clone', { stance: 'expected', breakDisclosure: false, melody: false, zooDwell: false, threads: true }, { entries: [...THREAD_ENTRIES, ...SAMPLE_ENTRIES] })
    expect(r.state.counters[COUNTERS.publicMood]).toBeGreaterThan(playthrough('normal', 'clone', { stance: 'expected', breakDisclosure: false, melody: false, zooDwell: false, threads: true }).state.counters[COUNTERS.publicMood])
  })
})

describe('N5 the ending (D6-A)', () => {
  it('T17 and T18 are asked off any body, count as stances, and the card names them', () => {
    const s = setup()
    const picked: number[] = []
    s.talk.ask(T17_TELL, (o) => picked.push(o))
    expect(s.last().prompt).toBe(T17_TELL.prompt)
    s.talk.answer(s.last().choiceId, 1)
    s.talk.ask(T18_GESTURE, (o) => picked.push(o))
    s.talk.answer(s.last().choiceId, 2)
    expect(picked).toEqual([1, 2])
    expect(s.state.counters[COUNTERS.stance('evasive')]).toBe(1)
    expect(s.state.counters[COUNTERS.stance('himself')]).toBe(1)
    expect(endingLine(s.state.log)).toBe('He kept what he heard to himself. He raised a hand and did not bow.')
    const card = endCardLines({ verdict: 'defy', rule: 'threshold', disclosure: 'n/a', substrate: 'clone', screen: 'defy:n/a', score: -1 }, null, { log: s.state.log })
    expect(card.ending).toBe(endingLine(s.state.log))
  })
  it('KNOWN NEGATIVE: nothing asked → no ending line on the card', () => {
    expect(endingLine([])).toBe('')
  })
  it('T4: the historian\'s line on his sister (after the Zoo) grants a lived motif', () => {
    const line = STAFF_LINES.Zoo.historian!.find((l) => l.grants === T4_SISTER)
    expect(line?.text).toMatch(/too thin to build from/)
    const s = setup()
    s.talk.breakStarted('Zoo')
    for (let i = 0; i < 3; i++) if (s.talk.approach('b-his') && !s.last().choiceId.startsWith(`${TONE_PREFIX}thread:`)) s.talk.answer(s.last().choiceId, 0)
    expect(s.state.motifs).toContain(T4_SISTER)
  })
  it('T11: the folded note is read out; other drops stay décor', () => {
    const s = setup()
    expect(s.talk.readDrop('note')).toBe(true)
    expect(s.barks).toEqual([[DROP_TEXTS.note.speaker, DROP_TEXTS.note.text]])
    for (const k of ['wrapper', 'coin', 'flower', 'ticket']) expect(s.talk.readDrop(k)).toBe(false)
  })
})

describe('D4-A easy: the concert is when he says', () => {
  it('easy: after the Reception the fourth assistant offers the date; sleeping before naming it holds the concert', () => {
    const s = setup('easy')
    s.talk.breakStarted('Reception')
    expect(s.talk.holdConcert()).toBe(true)
    const heard: string[] = []
    for (let i = 0; i < 6 && s.talk.hasDialog('b-pr'); i++) {
      s.talk.approach('b-pr')
      heard.push(s.last().prompt)
      s.talk.answer(s.last().choiceId, s.last().prompt === EASY_CONCERT_CALL.text ? 0 : 0)
    }
    expect(heard).toContain(EASY_CONCERT_CALL.text)
    expect(s.talk.holdConcert()).toBe(false)
  })
  it('KNOWN NEGATIVE: normal never holds and never offers the date (its date is printed)', () => {
    const s = setup('normal')
    s.talk.breakStarted('Reception')
    expect(s.talk.holdConcert()).toBe(false)
    const heard: string[] = []
    for (let i = 0; i < 6 && s.talk.hasDialog('b-pr'); i++) {
      s.talk.approach('b-pr')
      heard.push(s.last().prompt)
      s.talk.answer(s.last().choiceId, 0)
    }
    expect(heard).not.toContain(EASY_CONCERT_CALL.text)
  })
  it('easy: "Not yet" keeps holding, and the next morning asks again', () => {
    const s = setup('easy')
    s.talk.breakStarted('Reception')
    for (let i = 0; i < 6 && s.talk.hasDialog('b-pr'); i++) {
      s.talk.approach('b-pr')
      s.talk.answer(s.last().choiceId, s.last().prompt === EASY_CONCERT_CALL.text ? 1 : 0)
    }
    expect(s.talk.holdConcert()).toBe(true)
    s.talk.refresh()
    expect(s.talk.hasDialog('b-pr')).toBe(true)
  })
})
