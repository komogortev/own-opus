import { describe, expect, it } from 'vitest'
import {
  COUNTERS, appendLog, createState, load, npc, roundTripDiff, save, validateState,
  type NarrativeState,
} from './store'

function populated(): NarrativeState {
  const s = createState({ mode: 'normal', substrate: 'ai' })
  s.time = 12.5
  s.flags.intro_done = true
  s.enums.weather = 'calm'
  s.visit = { index: 1, type: 'zoo' }
  s.counters[COUNTERS.publicMood] = 3
  s.motifs.push('m.a', 'm.b')
  npc(s, 'npc.x').stances.himself = 2
  npc(s, 'npc.x').lastSeenVisit = 1
  appendLog(s, { kind: 'choice', npcId: 'npc.x', stance: 'himself', choiceId: 'c1', option: 1 })
  appendLog(s, { kind: 'motif', motifId: 'm.b' })
  s.opus = { motifIds: ['m.a'], userMelody: { notes: [{ pitch: 60, t: 0, dur: 0.25 }], mode: 'add' } }
  s.entries['e1'] = { firedCount: 1, lastFiredAt: 3 }
  s.entries['e2'] = { firedCount: 0, lastFiredAt: null }
  s.pendingChoice = { choiceId: 'c2', speakerId: 'npc.x' }
  return s
}

describe('narrative store', () => {
  it('draws the substrate from the rng, both values reachable, never from the mode', () => {
    expect(createState({ mode: 'easy', rng: () => 0.1 }).enums.substrate).toBe('clone')
    expect(createState({ mode: 'easy', rng: () => 0.9 }).enums.substrate).toBe('ai')
  })

  it('round-trips a populated state losslessly (known positive: the diff is empty)', () => {
    const s = populated()
    expect(s.log.length).toBe(2)
    expect(roundTripDiff(s)).toEqual([])
  })

  it('planted defect: a save that drops the event log fails the round-trip check', () => {
    const dropsLog = (s: NarrativeState) => save({ ...s, log: [] })
    const diff = roundTripDiff(populated(), dropsLog)
    expect(diff).toContain('log.length')
  })

  it('planted defect: a save that drops once/cooldown state fails the round-trip check', () => {
    const dropsEntries = (s: NarrativeState) => save({ ...s, entries: {} })
    expect(roundTripDiff(populated(), dropsEntries).some(p => p.startsWith('entries.'))).toBe(true)
  })

  it('refuses to save a non-finite number (JSON would turn -Infinity into null silently)', () => {
    const s = populated()
    s.entries['e3'] = { firedCount: 1, lastFiredAt: -Infinity }
    expect(() => save(s)).toThrow(/non-finite/)
    // the raw JSON path really is lossy — the reason for the guard
    expect(JSON.parse(JSON.stringify(-Infinity))).toBeNull()
  })

  it('load rejects a save missing the event log or with a broken sequence', () => {
    const good = JSON.parse(save(populated())) as Record<string, unknown>
    expect(validateState(good)).toEqual([])
    const { log: _drop, ...noLog } = good
    expect(() => load(JSON.stringify(noLog))).toThrow(/log/)
    const badSeq = { ...good, log: [{ ...(good.log as object[])[1], seq: 1 }] }
    expect(() => load(JSON.stringify(badSeq))).toThrow(/seq/)
  })
})
