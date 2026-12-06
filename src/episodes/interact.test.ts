import { describe, expect, it } from 'vitest'
import { MARKER_RANGE_M, TALK_REACH_M, hintText, markedPeople, pickTarget, type Person } from './interact'
import { PROMPT_POINTS } from './dayCycle'

const at = (id: string, x: number, z: number, y = 12): Person => ({ id, label: id, x, y, z })
const feet = { x: 0, y: 12, z: 0 }
const none = () => false

describe('pickTarget', () => {
  it('a person with a dialog in reach before anyone who can only bark, however near (Reception pass S-A); then the nearest', () => {
    const people = [at('doctor', 2, 0), at('guard', 1, 0), at('far', 5, 0)]
    const t = pickTarget({ feet, people, hasDialog: (id) => id === 'doctor', canChat: (id) => id === 'guard' })
    // Before the pass the guard at 1 m won over the doctor at 2 m (dialog counted only 0.5 m nearer).
    expect(t).toMatchObject({ kind: 'npc', id: 'doctor', dialog: true })
    // The playtest case: a bark-only guest 0.5 m away, the marked guest 1.8 m away.
    expect(pickTarget({ feet, people: [at('guest', 0.5, 0), at('critic', 1.8, 0)], hasDialog: (id) => id === 'critic', canChat: () => true })).toMatchObject({ id: 'critic' })
    // Two with a dialog, or two that bark: the nearer.
    expect(pickTarget({ feet, people: [at('a', 2, 0), at('b', 1, 0)], hasDialog: () => true, canChat: () => true })).toMatchObject({ id: 'b' })
    expect(pickTarget({ feet, people: [at('a', 2, 0), at('b', 1, 0)], hasDialog: none, canChat: () => true })).toMatchObject({ id: 'b' })
  })

  it('KNOWN NEGATIVE: a person with a dialog does not take the point when the point is nearer (the plinth keeps its prompt)', () => {
    const cassette = { ...PROMPT_POINTS.cassette, d: 0.8 }
    expect(pickTarget({ feet, people: [at('host', 1.7, 0)], hasDialog: () => true, canChat: () => true, point: cassette })).toMatchObject({ kind: 'point', id: 'cassette' })
    // ...and the old 0.5 m still counts against a point: dialog at 1.2 m (counts 0.7) beats a point at 0.8.
    expect(pickTarget({ feet, people: [at('host', 1.2, 0)], hasDialog: () => true, canChat: () => true, point: cassette })).toMatchObject({ kind: 'npc', id: 'host' })
  })

  it('a prompt point competes by distance', () => {
    const bed = { ...PROMPT_POINTS.bed, d: 1 }
    expect(pickTarget({ feet, people: [at('guard', 2, 0)], hasDialog: none, canChat: () => true, point: bed })).toMatchObject({ kind: 'point', id: 'bed' })
    expect(pickTarget({ feet, people: [], hasDialog: none, canChat: none, point: bed })).toMatchObject({ kind: 'point', label: 'Go to sleep?' })
  })

  it('KNOWN NEGATIVE: nobody out of reach, on another deck, or with nothing to say is a target', () => {
    expect(pickTarget({ feet, people: [at('a', TALK_REACH_M + 0.1, 0)], hasDialog: () => true, canChat: () => true })).toBeUndefined()
    expect(pickTarget({ feet, people: [at('b', 1, 0, 18)], hasDialog: () => true, canChat: () => true })).toBeUndefined()
    expect(pickTarget({ feet, people: [at('c', 1, 0)], hasDialog: none, canChat: none })).toBeUndefined()
  })
})

describe('hints and markers', () => {
  it('words the hint with the bound key', () => {
    expect(hintText({ kind: 'npc', id: 'd', label: 'Doctor', d: 1, dialog: true }, 'E')).toBe('E  Talk to Doctor')
    expect(hintText({ kind: 'npc', id: 'g', label: 'Guard A', d: 1, dialog: false }, 'F')).toBe('F  Chat with Guard A')
    expect(hintText({ kind: 'point', id: 'bed', label: 'Go to sleep?', d: 1 }, 'E')).toBe('E  Go to sleep?')
  })

  it('marks only people with a dialog, on his deck, within range', () => {
    const people = [at('doctor', 10, 0), at('guard', 3, 0), at('upstairs', 3, 0, 18), at('far', MARKER_RANGE_M + 1, 0)]
    const marked = markedPeople({ feet, people, hasDialog: (id) => id !== 'guard' })
    expect(marked.map((p) => p.id)).toEqual(['doctor'])
  })
})
