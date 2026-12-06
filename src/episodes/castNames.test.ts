/** Personnel names (N3.3, D5-A) and the recurring visitors' ids (N3.4, G10). */
import { describe, expect, it } from 'vitest'
import { castEntry, NAMED_CAST, RECURRING_IDS } from '@/characters/cast'
import { generateCharacter } from '@/characters/generate'
import { tagLabel } from '@/characters/NameTags'
import { PERSONNEL, PERSONNEL_IDS } from './personnel'
import { PhaseTalk } from './phaseTalk'
import { MotifRegistry } from '@/narrative/motifs'
import { createState } from '@/narrative/store'
import type { ChoicePresentedPayload } from '@/narrative/engine/types'
import { contentCastRefs, resolveCastRef } from '@/narrative/content/castRefs'
import { CONCERT_REACTIONS, RECEPTION_CHOICES, VISIT_MOTIFS } from '@/narrative/content/visitContent'

/** SCENARIO §4c, as [female, male]. */
const PAIRS = {
  director: ['Ilse Brandt', 'Anton Weil'],
  technician: ['Mira Okafor', 'Oskar Lenz'],
  historian: ['Margit Haas', 'Jonas Feld'],
  pr: ['Nadia Vos', 'Theo Marsh'],
} as const
const RANK = { director: 'Doctor', technician: 'First assistant', historian: 'Second assistant', pr: 'Fourth assistant' } as const

describe('personnel names', () => {
  it('each takes the name of the proposed pair that fits the sex their seed draws', () => {
    for (const id of PERSONNEL_IDS) {
      const e = NAMED_CAST[id]
      expect(e.names).toEqual(PAIRS[id])
      // Drawn from the seed alone: the sex written in the entry must be the one the generator would have given.
      const sex = generateCharacter({ ...e, params: { clothing: e.params!.clothing } }).sex
      expect(e.params!.sex, id).toBe(sex)
      expect(e.name, id).toBe(PAIRS[id][sex === 'female' ? 0 : 1])
    }
  })
  it('dialog headers read rank + surname, name tags the full name', () => {
    for (const id of PERSONNEL_IDS) {
      const e = NAMED_CAST[id]
      const header = `${RANK[id]} ${e.name!.split(' ')[1]}`
      expect(e.title).toBe(header)
      expect(PERSONNEL[id].title).toBe(header)
      expect(tagLabel({ cast: e })).toBe(e.name)
    }
  })
  it('a staff dialog opens under the name', () => {
    const asked: ChoicePresentedPayload[] = []
    const state = createState({ mode: 'normal', substrate: 'clone' })
    const talk = new PhaseTalk({
      present: (p) => asked.push(p), bark: () => {}, staff: () => new Map([['director', 'b1']]),
      roleOf: () => null, visitors: () => [], state: () => state, motifs: new MotifRegistry(), showStance: () => false, now: () => 0,
    })
    talk.begin('Roam')
    expect(talk.approach('b1')).toBe(true)
    expect(asked[0].speakerId).toMatch(/^Doctor (Brandt|Weil)$/)
  })
  it('the third assistant has no entry', () => {
    expect(JSON.stringify(NAMED_CAST).toLowerCase()).not.toMatch(/third/)
    expect(() => castEntry('third' as never)).toThrow(/third/)
  })
})

describe('recurring visitors', () => {
  it('the six are in the contract with seeds of their own', () => {
    expect([...RECURRING_IDS]).toEqual(['critic', 'patron', 'journalist', 'musician', 'child', 'pilot'])
    const seeds = Object.values(NAMED_CAST).map((e) => e.seed)
    expect(new Set(seeds).size).toBe(14) // + the crew (O73 O76 O78)
    expect(generateCharacter(castEntry('child')).age).toBe('child')
  })
  it('castEntry throws on an id outside the contract', () => {
    for (const bad of ['stagehand.1', 'visitor.x', 'visitor', 'visitor.01', 'npc.handler', 'toString']) {
      expect(() => castEntry(bad as never), bad).toThrow(bad)
    }
    expect(castEntry('visitor.9').title).toBe('Visitor') // a crowd body is still a member
  })
  it('content never speaks through an anonymous visitor', () => {
    expect(() => resolveCastRef('visitor.9')).toThrow(/visitor\.9/)
  })
  it('every ref the content makes resolves, and the named ids are the ones speaking', () => {
    for (const r of contentCastRefs()) expect(() => resolveCastRef(r.id), r.where).not.toThrow()
    expect(RECEPTION_CHOICES.map((c) => c.speaker)).toEqual(['critic', 'patron', 'journalist', 'musician', 'child'])
    expect(CONCERT_REACTIONS.confirm.map((l) => l.speaker)).toEqual(['critic', 'patron', 'pr'])
    expect(CONCERT_REACTIONS.defy.map((l) => l.speaker)).toEqual(['critic', 'musician', 'director'])
    expect(VISIT_MOTIFS.map((m) => m.from)).toEqual(['critic', 'critic', 'patron', 'patron', 'journalist', 'musician', 'musician', 'child', 'pr'])
  })
})
