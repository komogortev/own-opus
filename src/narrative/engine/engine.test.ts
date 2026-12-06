import { describe, expect, it } from 'vitest'
import { ReactionEngine } from './ReactionEngine'
import { presentChoice } from './ReactionExecutor'
import { NARRATIVE_EVENTS, type ChoicePresentedPayload, type ChoiceReactionDef, type ConditionDef } from './types'
import { COUNTERS, createState, load, save, type NarrativeState } from '../store'
import { DEFAULT_MODE_RULES, type ModeRuleSet } from '../modes'
import type { MotifDef } from '../motifs'

const MOTIFS: MotifDef[] = [
  { id: 'r1', source: 'record', tags: [], title: 'ph' },
  { id: 'l1', source: 'lived', tags: ['outside'], from: 'npc.p', title: 'ph' },
  { id: 'l2', source: 'lived', tags: [], title: 'ph' },
]

const CHOICE: ChoiceReactionDef = {
  kind: 'choice', id: 'c1', speakerId: 'npc.a', prompt: 'ph',
  options: [
    { text: 'A', stance: 'expected' },
    { text: 'B', stance: 'himself', effects: [{ kind: 'grant_motif', motifId: 'l2' }] },
    { text: 'C', stance: 'evasive' },
  ],
}

function engineWith(state: NarrativeState, rules?: ModeRuleSet) {
  const e = new ReactionEngine({ state, motifs: MOTIFS, rules })
  e.register('npc.a', 'proximity_enter', { id: 'a.choice', conditions: [{ kind: 'once' }], reaction: CHOICE })
  e.register('npc.a', 'interact', {
    id: 'a.once-motif', conditions: [{ kind: 'once' }], reaction: { kind: 'grant_motif', motifId: 'r1' },
  })
  return e
}

/** The check: no presented option may carry a stance label. */
function assertNoStanceLabels(p: ChoicePresentedPayload): void {
  if (p.options.some(o => o.stance !== undefined)) throw new Error('stance label shown')
}

describe('conditions (registry-driven)', () => {
  const s = createState({ mode: 'normal', substrate: 'clone' })
  s.counters[COUNTERS.publicMood] = 3
  s.counters['stance.expected'] = 2
  s.counters['stance.himself'] = 5
  s.motifs.push('r1', 'l1')
  s.visit = { index: 2, type: 'reception' }
  s.npcs['npc.a'] = { met: true, relationship: 2, threadStage: 3, stances: { expected: 0, himself: 1, evasive: 0 },
    knowsAi: false, lastSeenVisit: 2, dwellSeconds: 30 }
  const e = new ReactionEngine({ state: s, motifs: MOTIFS })
  const cases: [ConditionDef, boolean][] = [
    [{ kind: 'counter_cmp', key: 'public_mood', cmp: { op: 'gte', value: 3 } }, true],
    [{ kind: 'counter_cmp', key: 'public_mood', cmp: { op: 'between', min: 4, max: 9 } }, false],
    [{ kind: 'counter_diff', a: 'stance.expected', b: 'stance.himself', cmp: { op: 'lte', value: -3 } }, true],
    [{ kind: 'enum_is', key: 'substrate', value: 'clone' }, true],
    [{ kind: 'has_motif', id: 'l2' }, false],
    [{ kind: 'motif_count', source: 'lived', cmp: { op: 'eq', value: 1 } }, true],
    [{ kind: 'motif_count', tag: 'outside', cmp: { op: 'gte', value: 1 } }, true],
    [{ kind: 'npc_cmp', npcId: 'npc.a', field: 'stance.himself', cmp: { op: 'eq', value: 1 } }, true],
    [{ kind: 'npc_cmp', npcId: 'npc.unknown', field: 'relationship', cmp: { op: 'gte', value: 1 } }, false],
    [{ kind: 'npc_is', npcId: 'npc.a', field: 'met', value: true }, true],
    [{ kind: 'thread_stage', npcId: 'npc.a', cmp: { op: 'gte', value: 3 } }, true],
    [{ kind: 'visit_is', type: 'reception', index: 2 }, true],
    [{ kind: 'visit_is', type: 'zoo' }, false],
    [{ kind: 'any', conditions: [{ kind: 'visit_is', type: 'zoo' }, { kind: 'has_motif', id: 'r1' }] }, true],
    [{ kind: 'any', conditions: [{ kind: 'visit_is', type: 'zoo' }, { kind: 'has_motif', id: 'l2' }] }, false],
    [{ kind: 'not', condition: { kind: 'flag_is', key: 'x', value: true } }, true],
  ]
  it.each(cases.map(([c, want], i) => [i, c.kind, c, want] as const))('#%i %s', (_i, _k, c, want) => {
    expect(e.evaluate(c)).toBe(want)
  })

  it('payload_cmp reads the stimulus being handled', () => {
    const c: ConditionDef = { kind: 'payload_cmp', key: 'seconds', cmp: { op: 'gte', value: 20 } }
    expect(e.evaluate(c, { type: 'dwell', entityId: 'npc.a', payload: { seconds: 25 } })).toBe(true)
    expect(e.evaluate(c, { type: 'dwell', entityId: 'npc.a', payload: { seconds: 5 } })).toBe(false)
    expect(e.evaluate(c)).toBe(false)
  })
})

describe('once / cooldown state lives in the store', () => {
  it('a once entry does not fire again after save/load (known positive: it fires the first time)', () => {
    const e = engineWith(createState({ mode: 'normal', substrate: 'clone' }))
    e.emitStimulus({ type: 'interact', entityId: 'npc.a' })
    expect(e.state.motifs).toEqual(['r1'])
    e.state.motifs.length = 0   // forget the motif so a re-fire would be visible

    const e2 = engineWith(load(save(e.state)))
    e2.emitStimulus({ type: 'interact', entityId: 'npc.a' })
    expect(e2.state.motifs).toEqual([])
  })

  it('planted defect: loading without the entry state lets the once entry fire again', () => {
    const e = engineWith(createState({ mode: 'normal', substrate: 'clone' }))
    e.emitStimulus({ type: 'interact', entityId: 'npc.a' })
    e.state.motifs.length = 0
    const lossy = load(save({ ...e.state, entries: {} }))
    const e2 = engineWith(lossy)
    e2.emitStimulus({ type: 'interact', entityId: 'npc.a' })
    expect(e2.state.motifs).toEqual(['r1'])
  })

  it('cooldown reads story time', () => {
    const e = new ReactionEngine({ state: createState({ mode: 'easy', substrate: 'clone' }), motifs: MOTIFS })
    e.register('x', 'interact', { id: 'cd', conditions: [{ kind: 'cooldown', seconds: 10 }],
      reaction: { kind: 'add_counter', key: 'n', delta: 1 } })
    e.emitStimulus({ type: 'interact', entityId: 'x' })
    e.tick(5); e.emitStimulus({ type: 'interact', entityId: 'x' })
    e.tick(5); e.emitStimulus({ type: 'interact', entityId: 'x' })
    expect(e.state.counters.n).toBe(2)
  })
})

describe('tone choices', () => {
  it('normal mode shows no stance labels; easy does (known positive)', () => {
    expect(() => assertNoStanceLabels(presentChoice(CHOICE, DEFAULT_MODE_RULES.normal))).not.toThrow()
    expect(() => assertNoStanceLabels(presentChoice(CHOICE, DEFAULT_MODE_RULES.hard))).not.toThrow()
    const easy = presentChoice(CHOICE, DEFAULT_MODE_RULES.easy)
    expect(easy.options.map(o => o.stance)).toEqual(['expected', 'himself', 'evasive'])
    expect(() => assertNoStanceLabels(easy)).toThrow()
  })

  it('planted defect: normal rules with hints on fail the no-label check (through the engine)', () => {
    const planted: ModeRuleSet = { ...DEFAULT_MODE_RULES, normal: { ...DEFAULT_MODE_RULES.normal, stanceHints: true } }
    const seen: ChoicePresentedPayload[] = []
    for (const rules of [DEFAULT_MODE_RULES, planted]) {
      const e = engineWith(createState({ mode: 'normal', substrate: 'clone' }), rules)
      e.on(NARRATIVE_EVENTS.CHOICE_PRESENTED, p => seen.push(p as ChoicePresentedPayload))
      e.emitStimulus({ type: 'proximity_enter', entityId: 'npc.a' })
    }
    expect(() => assertNoStanceLabels(seen[0])).not.toThrow()
    expect(() => assertNoStanceLabels(seen[1])).toThrow(/stance label/)
  })

  it('choice_made records the stance (global + speaker), logs it, applies effects, clears pending', () => {
    const e = engineWith(createState({ mode: 'normal', substrate: 'clone' }))
    e.emitStimulus({ type: 'proximity_enter', entityId: 'npc.a' })
    expect(e.state.pendingChoice).toEqual({ choiceId: 'c1', speakerId: 'npc.a' })
    e.emitStimulus({ type: 'choice_made', entityId: 'npc.a', payload: { choiceId: 'c1', option: 1 } })
    expect(e.state.counters['stance.himself']).toBe(1)
    expect(e.state.npcs['npc.a'].stances.himself).toBe(1)
    expect(e.state.motifs).toEqual(['l2'])
    expect(e.state.pendingChoice).toBeNull()
    expect(e.state.log.filter(l => l.kind === 'choice')).toMatchObject([{ choiceId: 'c1', stance: 'himself', option: 1 }])
  })

  it('a pending choice survives save/load and resolves on a fresh engine', () => {
    const e = engineWith(createState({ mode: 'easy', substrate: 'clone' }))
    e.emitStimulus({ type: 'proximity_enter', entityId: 'npc.a' })
    const e2 = engineWith(load(save(e.state)))
    e2.emitStimulus({ type: 'choice_made', entityId: 'npc.a', payload: { choiceId: 'c1', option: 0 } })
    expect(e2.state.counters['stance.expected']).toBe(1)
  })

  it('choice_made with no pending choice is dropped with a warning (stance not counted)', () => {
    const e = engineWith(createState({ mode: 'normal', substrate: 'clone' }))
    const warnings: unknown[] = []
    e.on(NARRATIVE_EVENTS.WARNING, w => warnings.push(w))
    e.emitStimulus({ type: 'choice_made', entityId: 'npc.a', payload: { choiceId: 'c1', option: 0 } })
    expect(warnings).toHaveLength(1)
    expect(e.state.counters['stance.expected']).toBe(0)
  })
})

describe('reactions guard their inputs', () => {
  it('grant_motif of an unknown id throws (content bug surfaces early)', () => {
    const e = new ReactionEngine({ state: createState({ mode: 'easy', substrate: 'clone' }), motifs: MOTIFS })
    e.register('x', 'interact', { id: 'bad', conditions: [], reaction: { kind: 'grant_motif', motifId: 'nope' } })
    expect(() => e.emitStimulus({ type: 'interact', entityId: 'x' })).toThrow(/unknown motif/)
  })

  it('set_enum refuses mode and substrate; story enums are writable', () => {
    const e = new ReactionEngine({ state: createState({ mode: 'easy', substrate: 'clone' }), motifs: MOTIFS })
    e.register('x', 'interact', { id: 'sub', conditions: [], reaction: { kind: 'set_enum', key: 'substrate', value: 'ai' } })
    e.register('y', 'interact', { id: 'w', conditions: [], reaction: { kind: 'set_enum', key: 'weather', value: 'storm' } })
    expect(() => e.emitStimulus({ type: 'interact', entityId: 'x' })).toThrow(/not story-writable/)
    e.emitStimulus({ type: 'interact', entityId: 'y' })
    expect(e.state.enums.weather).toBe('storm')
  })

  it('played_for a motif not held is dropped; a held one is logged', () => {
    const s = createState({ mode: 'easy', substrate: 'clone' })
    const e = new ReactionEngine({ state: s, motifs: MOTIFS })
    e.emitStimulus({ type: 'played_for', entityId: 'npc.a', payload: { motifId: 'r1' } })
    expect(s.log).toHaveLength(0)
    s.motifs.push('r1')
    e.emitStimulus({ type: 'played_for', entityId: 'npc.a', payload: { motifId: 'r1' } })
    expect(s.log).toMatchObject([{ kind: 'play', npcId: 'npc.a', motifId: 'r1' }])
  })

  it('duplicate entry ids are refused (they key the saved once/cooldown state)', () => {
    const e = new ReactionEngine({ state: createState({ mode: 'easy', substrate: 'clone' }), motifs: MOTIFS })
    const entry = { id: 'dup', conditions: [], reaction: { kind: 'wait' as const, seconds: 0 } }
    e.register('x', 'interact', entry)
    expect(() => e.register('y', 'interact', { ...entry })).toThrow(/twice/)
  })
})
