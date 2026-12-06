import { describe, expect, it } from 'vitest'
import { DEFAULT_MODE_RULES, nextEpisode, requestConcert, type Episode, type ModeRules } from './modes'
import { assembleOpus, ParkedError, resolveConcert } from './concert'
import { createState, FLAGS, type NarrativeState } from './store'
import { ReactionEngine } from './engine/ReactionEngine'
import { EPISODE_ENTITY, type Mode } from './engine/types'
import type { MotifDef } from './motifs'

const MOTIFS: MotifDef[] = [{ id: 'l1', source: 'lived', tags: [], title: 'ph' }]

/** Play the scheduler against an engine, emitting the director's stimuli, up to `cap` episodes. */
function schedule(mode: Mode, opts: { cap?: number; rules?: ModeRules; onResident?: (s: NarrativeState, n: number) => void } = {}) {
  const e = new ReactionEngine({
    state: createState({ mode, substrate: 'clone' }), motifs: MOTIFS,
    rules: opts.rules ? { ...DEFAULT_MODE_RULES, [mode]: opts.rules } : undefined,
  })
  const seq: Episode[] = []
  let residents = 0
  for (let ep = nextEpisode(e.state, e.rules); ep && seq.length < (opts.cap ?? 30); ep = nextEpisode(e.state, e.rules)) {
    seq.push(ep)
    e.emitStimulus({ type: 'visit_started', entityId: EPISODE_ENTITY, payload: { type: ep.kind, index: ep.index } })
    if (ep.kind === 'resident') opts.onResident?.(e.state, ++residents)
    e.emitStimulus({ type: 'visit_ended', entityId: EPISODE_ENTITY, payload: { type: ep.kind, index: ep.index } })
  }
  return { seq: seq.map(s => `${s.kind}:${s.index}`), state: e.state }
}

describe('visit scheduler', () => {
  it('countdown (normal default, 2 visits) runs the slice sequence and stops after the concert', () => {
    expect(schedule('normal').seq).toEqual([
      'opening:0', 'resident:0', 'zoo:1', 'resident:1', 'reception:2', 'resident:2', 'concert:3',
    ])
  })

  it('countdown length is data: 3 visits cycles the order', () => {
    const rules: ModeRules = { ...DEFAULT_MODE_RULES.normal, pacing: { kind: 'countdown', visits: 3 } }
    expect(schedule('normal', { rules }).seq.filter(s => !s.startsWith('resident'))).toEqual([
      'opening:0', 'zoo:1', 'reception:2', 'zoo:3', 'concert:4',
    ])
  })

  it('open-ended (easy) keeps streaming visits while the concert is not requested', () => {
    const { seq } = schedule('easy', { cap: 25 })
    expect(seq).toHaveLength(25)
    expect(seq.some(s => s.startsWith('concert'))).toBe(false)
  })

  it('open-ended: asking for the concert ends the stream at the next resident hand-over', () => {
    const { seq } = schedule('easy', { onResident: (s, n) => { if (n === 3) requestConcert(s) } })
    expect(seq).toEqual([
      'opening:0', 'resident:0', 'zoo:1', 'resident:1', 'reception:2', 'resident:2', 'concert:3',
    ])
  })

  it('normal pacing is data (SCENARIO §8 open): switched to open-ended it streams', () => {
    const rules: ModeRules = { ...DEFAULT_MODE_RULES.normal, pacing: { kind: 'open' } }
    expect(schedule('normal', { rules, cap: 12 }).seq).toHaveLength(12)
  })

  it('planted defect: if visit_ended stops decrementing the countdown, the concert never comes', () => {
    // known positive above: the default countdown reaches 'concert:3'. Here the counter is pinned.
    const { seq } = schedule('normal', { cap: 20, onResident: s => { s.counters.visits_left = 2 } })
    expect(seq.some(s => s.startsWith('concert'))).toBe(false)
  })
})

describe('concert resolution', () => {
  function stateWith(mode: Mode, expected: number, himself: number, extra: (s: NarrativeState) => void = () => {}) {
    const s = createState({ mode, substrate: 'clone' })
    s.counters['stance.expected'] = expected
    s.counters['stance.himself'] = himself
    extra(s)
    // F2: a tape with no recorded melody is a silent concert, outside the mode's rule: these cases carry a lived motif and a melody.
    if (s.motifs.length === 0) s.motifs.push('l1')
    s.opus.userMelody = { notes: [{ pitch: 60, t: 0, dur: 0.5 }], mode: 'add' }
    s.opus = assembleOpus(s)
    return s
  }
  const evalWith = (s: NarrativeState) => {
    const e = new ReactionEngine({ state: s, motifs: MOTIFS })
    return (c: Parameters<ReactionEngine['evaluate']>[0]) => e.evaluate(c)
  }

  it('normal: threshold at the cutoff confirms, one below defies', () => {
    const at = stateWith('normal', 2, 2)
    const below = stateWith('normal', 1, 2)
    expect(resolveConcert(at, DEFAULT_MODE_RULES.normal, evalWith(at))).toMatchObject({ verdict: 'confirm', score: 0 })
    expect(resolveConcert(below, DEFAULT_MODE_RULES.normal, evalWith(below))).toMatchObject({ verdict: 'defy', score: -1 })
  })

  it('easy: faction vote by majority, the split visible per faction', () => {
    const s = stateWith('easy', 0, 3, x => { x.motifs.push('l1'); x.counters.public_mood = -1 })
    const out = resolveConcert(s, DEFAULT_MODE_RULES.easy, evalWith(s))
    expect(out.factions!.map(f => [f.id, f.confirms])).toEqual([['critics', true], ['listeners', false], ['lab', false]])
    expect(out.verdict).toBe('defy')
  })

  it('easy: an even split falls to the tie rule (data)', () => {
    const rules: ModeRules = { ...DEFAULT_MODE_RULES.easy,
      outcome: { kind: 'faction_vote', tie: 'confirm', factions: [
        { id: 'a', label: 'A', verdict: { kind: 'flag_is', key: 'x', value: true } },
        { id: 'b', label: 'B', verdict: { kind: 'flag_is', key: 'x', value: false } },
      ] } }
    const s = stateWith('easy', 0, 0)
    expect(resolveConcert(s, rules, evalWith(s)).verdict).toBe('confirm')
  })

  it('hard is DLC: the rule throws "parked"', () => {
    const s = stateWith('hard', 0, 0)
    expect(() => resolveConcert(s, DEFAULT_MODE_RULES.hard, evalWith(s))).toThrow(ParkedError)
    expect(() => resolveConcert(s, DEFAULT_MODE_RULES.hard, evalWith(s))).toThrow(/parked/)
  })

  it('disclosure: clone n/a; ai hidden until the flag breaks it — one screen per combination', () => {
    const ai = stateWith('normal', 0, 0)
    ai.enums.substrate = 'ai'
    expect(resolveConcert(ai, DEFAULT_MODE_RULES.normal, evalWith(ai)).screen).toBe('confirm:hidden')
    ai.flags[FLAGS.disclosureBroken] = true
    expect(resolveConcert(ai, DEFAULT_MODE_RULES.normal, evalWith(ai)).screen).toBe('confirm:known')
    const clone = stateWith('normal', 0, 0)
    expect(resolveConcert(clone, DEFAULT_MODE_RULES.normal, evalWith(clone)).screen).toBe('confirm:n/a')
  })

  it('opus: held motifs plus the melody; replace drops the motifs', () => {
    const s = createState({ mode: 'easy', substrate: 'clone' })
    s.motifs.push('l1')
    s.opus.userMelody = { notes: [{ pitch: 60, t: 0, dur: 0.5 }], mode: 'add' }
    expect(assembleOpus(s).motifIds).toEqual(['l1'])
    s.opus.userMelody.mode = 'replace'
    expect(assembleOpus(s)).toMatchObject({ motifIds: [], userMelody: { mode: 'replace' } })
  })
})
