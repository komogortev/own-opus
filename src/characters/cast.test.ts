import { describe, expect, it } from 'vitest'
import { castEntry, genericCast, NAMED_CAST, RECURRING_IDS, recurringEntry } from './cast'
import { generateCharacter } from './generate'
import { PERSONNEL_IDS } from '@/episodes/personnel'

describe('cast contract', () => {
  it('every personnel id has a named entry with a unique seed', () => {
    for (const id of PERSONNEL_IDS) expect(NAMED_CAST[id]).toBeDefined()
    const seeds = Object.values(NAMED_CAST).map((e) => e.seed)
    expect(new Set(seeds).size).toBe(seeds.length)
  })
  it('generic seeds are stable and distinct across roles', () => {
    expect(genericCast('guard', 3).seed).toBe(genericCast('guard', 3).seed)
    expect(genericCast('guard', 3).seed).not.toBe(genericCast('barista', 3).seed)
  })
  it('castEntry resolves named and generic ids', () => {
    expect(castEntry('director').title).toMatch(/^Doctor /)
    expect(castEntry('visitor.7').seed).toBe(genericCast('visitor', 7).seed)
  })
  it('Q90: recurringEntry gives a recurring visitor their own entry, and nobody else one', () => {
    for (const id of RECURRING_IDS) expect(recurringEntry(id)).toBe(NAMED_CAST[id])
    for (const id of ['director', 'receptionist', 'visitor.1', 'guard.0', 'subject', '']) expect(recurringEntry(id)).toBeNull()
  })
  it('Q91: the patron is an elder (his seed alone draws a child); the other draws keep their values', () => {
    const p = generateCharacter(NAMED_CAST.patron)
    expect(p).toMatchObject({ age: 'elder', sex: 'male', build: 'lean', skin: 3 })
    // planted negative: without the pin the same seed is a child
    expect(generateCharacter({ ...NAMED_CAST.patron, params: { clothing: 'visitor' } }).age).toBe('child')
  })
})
