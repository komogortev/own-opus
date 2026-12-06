/**
 * N1 (docs/specs/narrative-release.md §N1.1–N1.3): the concert verdict reads the concert.
 *  - it resolves on `concert_resolve` (the tape's end), so the concert word counts;
 *  - a tape never recorded on is a defy in every mode (D1-A); a recording with no notes is the silent concert (F2, owner
 *    2026-12-04);
 *  - easy's three factions can each go both ways (reachability table, R2: enumerate it).
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_MODE_RULES, EASY_FACTIONS, type Faction, type ModeRules } from './modes'
import { assembleOpus, isSilentTape, resolveConcert } from './concert'
import { COUNTERS, createState, npc, type NarrativeState, type Outcome } from './store'
import { ReactionEngine } from './engine/ReactionEngine'
import { EPISODE_ENTITY, NARRATIVE_EVENTS, type Mode, type Stance, type Substrate } from './engine/types'
import type { MotifDef } from './motifs'
import { CONCERT_CHOICE, RECEPTION_CHOICES, VISIT_MOTIFS } from './content/visitContent'

const MOTIFS: MotifDef[] = [
  { id: 'r1', source: 'record', tags: [], title: 'Record one' },
  { id: 'r2', source: 'record', tags: [], title: 'Record two' },
  { id: 'r3', source: 'record', tags: [], title: 'Record three' },
  { id: 'l1', source: 'lived', tags: [], title: 'Lived one' },
  { id: 'l2', source: 'lived', tags: ['outside'], title: 'Lived two' },
]
const MELODY = { notes: [{ pitch: 60, t: 0, dur: 0.5 }], mode: 'add' as const }

function engineFor(s: NarrativeState, motifs: readonly MotifDef[] = MOTIFS) {
  return new ReactionEngine({ state: s, motifs })
}
const resolve = (s: NarrativeState, rules: ModeRules = DEFAULT_MODE_RULES[s.enums.mode]): Outcome => {
  const e = engineFor(s)
  s.opus = assembleOpus(s)
  return resolveConcert(s, rules, (c) => e.evaluate(c))
}

describe('N1.1 the verdict resolves at the tape\'s end', () => {
  it('(a) the concert word answered after concert_started counts (planted: resolve on concert_started → red)', () => {
    const s = createState({ mode: 'normal', substrate: 'clone' })
    s.motifs.push('r1')
    s.opus.userMelody = MELODY
    s.counters[COUNTERS.stance('expected')] = 1
    const e = engineFor(s)
    e.emitStimulus({ type: 'concert_started', entityId: EPISODE_ENTITY, payload: { index: 3 } })
    expect(e.state.outcome).toBeNull()
    // The concert word, as himself (what PhaseTalk.answer does to the counters).
    s.counters[COUNTERS.stance('himself')] += 1
    e.emitStimulus({ type: 'concert_resolve', entityId: EPISODE_ENTITY, payload: { index: 3 } })
    expect(e.state.outcome).toMatchObject({ rule: 'threshold', score: 0, verdict: 'confirm' })
    expect(e.state.opus.motifIds).toEqual(['r1'])
    expect(e.state.log.filter((l) => l.kind === 'concert')).toHaveLength(1)
  })

  it('(b) concert_resolve is idempotent: a second emit with a changed state leaves the outcome as it was', () => {
    const s = createState({ mode: 'normal', substrate: 'ai' })
    s.motifs.push('r1')
    s.opus.userMelody = MELODY
    const e = engineFor(s)
    const outcomes: unknown[] = []
    e.on(NARRATIVE_EVENTS.OUTCOME, (p) => outcomes.push(p))
    e.emitStimulus({ type: 'concert_started', entityId: EPISODE_ENTITY, payload: { index: 3 } })
    e.emitStimulus({ type: 'concert_resolve', entityId: EPISODE_ENTITY, payload: { index: 3 } })
    const first = structuredClone(e.state.outcome)
    expect(first).toMatchObject({ verdict: 'confirm' })
    s.counters[COUNTERS.stance('himself')] = 5
    e.emitStimulus({ type: 'concert_resolve', entityId: EPISODE_ENTITY, payload: { index: 3 } })
    expect(e.state.outcome).toEqual(first)
    expect(outcomes).toHaveLength(1)
  })

  it('the outcome carries the draw (substrate) for the end card', () => {
    for (const substrate of ['clone', 'ai'] as const) {
      const s = createState({ mode: 'normal', substrate })
      s.motifs.push('r1')
      expect(resolve(s).substrate).toBe(substrate)
    }
  })
})

describe('F2 silence is an empty recording; never recording is the blank-tape defeat', () => {
  it('isSilentTape: a committed take with no notes, whatever motifs are held; never recorded is not silent', () => {
    expect(isSilentTape({ motifIds: [] })).toBe(false)
    expect(isSilentTape({ motifIds: ['r1'] })).toBe(false)
    expect(isSilentTape({ motifIds: [], userMelody: { notes: [], mode: 'add' } })).toBe(true)
    expect(isSilentTape({ motifIds: ['r1'], userMelody: { notes: [], mode: 'add' } })).toBe(true)
    expect(isSilentTape({ motifIds: [], userMelody: MELODY })).toBe(false)
  })

  for (const mode of ['normal', 'easy'] as Mode[]) {
    for (const substrate of ['clone', 'ai'] as Substrate[]) {
      const screen = `defy:${substrate === 'clone' ? 'n/a' : 'hidden'}`
      it(`${mode} × ${substrate}: with nobody on his side, silence is a defy marked silent, and a blank tape one marked empty`, () => {
        const quiet = createState({ mode, substrate })
        quiet.opus.userMelody = { notes: [], mode: 'add', silenceS: 10 }
        expect(resolve(quiet)).toMatchObject({ verdict: 'defy', silent: true, liked: 0, screen })
        const blank = resolve(createState({ mode, substrate }))
        expect(blank).toMatchObject({ verdict: 'defy', empty: true, screen })
        expect(blank.silent).toBeUndefined()
      })
    }
  }

  it('a replace tape with a melody is not empty: the rule reads the stances as before', () => {
    const s = createState({ mode: 'normal', substrate: 'clone' })
    s.motifs.push('r1')
    s.opus.userMelody = { ...MELODY, mode: 'replace' }
    const out = resolve(s)
    expect(out).toMatchObject({ verdict: 'confirm', score: 0 })
    expect(out.silent).toBeUndefined()
  })
})

describe('N1.2 a tape never recorded on cannot confirm (D1-A)', () => {
  for (const mode of ['normal', 'easy'] as Mode[]) {
    for (const substrate of ['clone', 'ai'] as Substrate[]) {
      it(`${mode} × ${substrate}: defy, marked empty, with motifs held, every stance expected and him well liked`, () => {
        const s = createState({ mode, substrate })
        s.motifs.push('r1', 'r2', 'l1', 'l2')
        s.counters[COUNTERS.stance('expected')] = 9
        s.counters[COUNTERS.publicMood] = 9
        Object.assign(npc(s, 'p0'), { met: true, relationship: 3 })
        const out = resolve(s)
        expect(out).toMatchObject({ verdict: 'defy', empty: true, screen: `defy:${substrate === 'clone' ? 'n/a' : 'hidden'}` })
        expect(out.silent).toBeUndefined()
      })
    }
  }
})

// ─── N1.3 reachability ────────────────────────────────────────────────────────

interface Hand {
  /** Motifs held, in order (the tape takes them unless the melody replaces them). */
  held: string[]
  melody?: 'add' | 'replace'
  expected: number
  himself: number
  mood: number
}

function easyOutcome(h: Hand, factions: Faction[] = EASY_FACTIONS, motifs: readonly MotifDef[] = MOTIFS): Outcome {
  const s = createState({ mode: 'easy', substrate: 'clone' })
  s.motifs.push(...h.held)
  if (h.melody) s.opus.userMelody = { ...MELODY, mode: h.melody }
  s.counters[COUNTERS.stance('expected')] = h.expected
  s.counters[COUNTERS.stance('himself')] = h.himself
  s.counters[COUNTERS.publicMood] = h.mood
  const e = engineFor(s, motifs)
  s.opus = assembleOpus(s)
  const rules: ModeRules = { ...DEFAULT_MODE_RULES.easy, outcome: { kind: 'faction_vote', factions, tie: 'defy' } }
  return resolveConcert(s, rules, (c) => e.evaluate(c))
}
const vote = (o: Outcome) => Object.fromEntries(o.factions!.map((f) => [f.id, f.confirms])) as Record<string, boolean>

/** Today's critics (held lived ≥ 1): the planted defect for the table below. */
const OLD_CRITICS: Faction = { id: 'critics', label: 'Critics', verdict: { kind: 'motif_count', source: 'lived', cmp: { op: 'gte', value: 1 } } }
const withOldCritics = EASY_FACTIONS.map((f) => (f.id === 'critics' ? OLD_CRITICS : f))

/** Hand-built table: each faction's input on its own axis. Every tape holds a lived motif and a recorded melody. */
const TAPES: Pick<Hand, 'held' | 'melody'>[] = [
  { held: ['r1', 'r2', 'r3', 'l1'], melody: 'add' },  // record-heavy (3 : lived 1 + own 1)
  { held: ['r1', 'l1', 'l2'], melody: 'add' },        // lived-heavy
  { held: ['r1', 'r2', 'l1'], melody: 'add' },        // record 2 : lived 1 + own 1
  { held: ['r1', 'r2', 'l1'], melody: 'replace' },    // the melody alone is on the tape
]
const STANCES = [{ expected: 2, himself: 0 }, { expected: 0, himself: 2 }]
const MOODS = [1, -1]
const TABLE: Hand[] = TAPES.flatMap((t) => STANCES.flatMap((st) => MOODS.map((mood) => ({ ...t, ...st, mood }))))

describe('N1.3 easy factions can each go both ways (reachability table)', () => {
  it('critics read the tape: lived + own on the tape ≥ record on the tape', () => {
    const c = (h: Partial<Hand>) => vote(easyOutcome({ held: [], expected: 0, himself: 0, mood: 0, ...h })).critics
    expect(c({ held: ['r1', 'r2', 'r3', 'l1'], melody: 'add' })).toBe(false)
    expect(c({ held: ['r1', 'l1'], melody: 'add' })).toBe(true)
    expect(c({ held: ['r1', 'r2', 'l1'], melody: 'add' })).toBe(true)
    expect(c({ held: ['r1', 'r2'], melody: 'replace' })).toBe(true)
  })

  it('on non-empty tapes both verdicts are reachable', () => {
    const verdicts = new Set(TABLE.map((h) => easyOutcome(h).verdict))
    expect(verdicts).toEqual(new Set(['confirm', 'defy']))
  })

  for (const id of ['critics', 'listeners', 'lab']) {
    it(`${id}: a flip of that faction alone changes the vote when the other two are split (planted: today's critics never flip on these tapes)`, () => {
      const flips = TABLE.some((a) =>
        TABLE.some((b) => {
          const va = vote(easyOutcome(a))
          const vb = vote(easyOutcome(b))
          const others = Object.keys(va).filter((k) => k !== id)
          return va[id] !== vb[id] &&
            others.every((k) => va[k] === vb[k]) &&
            va[others[0]] !== va[others[1]] &&
            easyOutcome(a).verdict !== easyOutcome(b).verdict
        }),
      )
      expect(flips).toBe(true)
    })
  }

  it('planted defect: with today\'s critics measure the critics never flip on the table (known positive for the test above)', () => {
    const critics = new Set(TABLE.map((h) => vote(easyOutcome(h, withOldCritics)).critics))
    expect(critics).toEqual(new Set([true]))
  })

  /**
   * The content path: every stance path through the Reception's five choices and the concert word, with the motifs
   * each reply grants. Mood is a hand-built model (N2 writes the real values): +1 per expected and −1 per himself.
   */
  it('content paths: both verdicts reachable on non-empty tapes once mood moves', () => {
    const choices = [...RECEPTION_CHOICES, CONCERT_CHOICE]
    const stances: Stance[] = ['expected', 'himself', 'evasive']
    const found = new Set<string>()
    const paths = 3 ** choices.length
    for (let p = 0; p < paths; p++) {
      const h: Hand = { held: [], melody: 'add', expected: 0, himself: 0, mood: 0 }
      let k = p
      for (const c of choices) {
        const st = stances[k % 3]
        k = Math.floor(k / 3)
        const opt = c.options.find((o) => o.stance === st && !o.dependsOn)!
        if (st === 'expected') (h.expected++, h.mood++)
        if (st === 'himself') (h.himself++, h.mood--)
        if (opt.grants) h.held.push(opt.grants)
      }
      if (h.held.length === 0) continue
      found.add(easyOutcome(h, EASY_FACTIONS, VISIT_MOTIFS).verdict)
    }
    expect(found).toEqual(new Set(['confirm', 'defy']))
  })
})
