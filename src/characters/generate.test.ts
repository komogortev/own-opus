import { describe, expect, it } from 'vitest'
import { genericCast, NAMED_CAST, type CastEntry, type CharacterParams } from './cast'
import { generateCharacter, lookOf } from './generate'

const bare = (seed: number, params?: CastEntry['params']): CastEntry => ({ id: 'visitor.0', seed, title: 'Visitor', params })
const crowd = Array.from({ length: 200 }, (_, i) => genericCast('visitor', i))

describe('character generator', () => {
  it('same seed → identical params and look', () => {
    for (const e of [...Object.values(NAMED_CAST), genericCast('guard', 3)]) {
      expect(generateCharacter({ ...e })).toEqual(generateCharacter(e))
      expect(lookOf({ ...e })).toEqual(lookOf(e))
    }
  })

  it('KNOWN POSITIVE: different seeds give different people', () => {
    expect(lookOf(bare(1))).not.toEqual(lookOf(bare(2)))
    expect(new Set(crowd.map((e) => JSON.stringify(generateCharacter(e)))).size).toBeGreaterThan(80)
    for (const key of ['age', 'sex', 'build', 'hair', 'skin'] as const) expect(new Set(crowd.map((e) => generateCharacter(e)[key])).size).toBeGreaterThan(1)
  })

  it('an override always wins and shifts nothing else', () => {
    const fixed: CharacterParams = { age: 'elder', sex: 'female', build: 'fat', hair: 0, skin: 5, clothing: 'guard' }
    for (let seed = 0; seed < 100; seed++) expect(generateCharacter(bare(seed, fixed))).toEqual(fixed)
    for (let seed = 0; seed < 100; seed++) {
      const free = generateCharacter(bare(seed))
      expect(generateCharacter(bare(seed, { skin: 2 }))).toEqual({ ...free, skin: 2 })
    }
  })

  it('nobody in work clothing is a child; the visiting public has some', () => {
    for (const role of ['guard', 'barista'] as const) for (let i = 0; i < 200; i++) expect(generateCharacter(genericCast(role, i)).age).not.toBe('child')
    expect(crowd.some((e) => generateCharacter(e).age === 'child')).toBe(true)
  })

  it('the roles are told apart by torso colour', () => {
    const torso = (e: CastEntry) => lookOf(e).outfit.torso
    const work = [torso(NAMED_CAST.director), torso(NAMED_CAST.technician), torso(NAMED_CAST.pr), torso(genericCast('guard', 0)), torso(genericCast('barista', 0))]
    expect(new Set(work).size).toBe(work.length)
    for (const e of crowd) expect(work).not.toContain(torso(e))
  })
})
