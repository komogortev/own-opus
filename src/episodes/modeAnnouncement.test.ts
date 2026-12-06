/** The Opening's mode announcement (N3.2, D4-A) and the countdown it speaks of. */
import { describe, expect, it } from 'vitest'
import { NAMED_CAST } from '@/characters/cast'
import { createEventBus, EpisodeDirector, type DirectorEvents } from '@/station/venueDirector'
import { EpisodeWiring } from './wireEpisodes'
import { ReactionEngine } from '@/narrative/engine/ReactionEngine'
import { concertDue, DEFAULT_MODE_RULES, rulesFor } from '@/narrative/modes'
import { COUNTERS, counter, createState } from '@/narrative/store'
import { MODE_LINES, modeAnnouncement } from '@/narrative/content/modeLines'

describe('mode lines', () => {
  it('normal announces its two visits; easy announces no date', () => {
    expect(MODE_LINES.normal).toBe('Two visits, then the concert. The date is printed already.')
    expect(MODE_LINES.easy).toBe('There is no date. The concert is when you say.')
  })
  it('the Doctor says it, under their name', () => {
    expect(modeAnnouncement('normal')).toEqual({ speaker: NAMED_CAST.director.title, text: MODE_LINES.normal })
    expect(modeAnnouncement('easy').speaker).toMatch(/^Doctor (Brandt|Weil)$/)
  })
  it('the countdown agrees with the slice the scene plays: two public visits, spent before the concert', () => {
    const engine = new ReactionEngine({ state: createState({ mode: 'normal', substrate: 'clone' }), motifs: [] })
    const bus = createEventBus<DirectorEvents>()
    const director = new EpisodeDirector({
      stage: { applyGateSet: () => {}, setDressing: () => {} },
      roster: { spawn: () => {} },
      bus,
      sequence: ['Opening', 'Zoo', 'Reception', 'Concert'], // StationModule's GAME_SEQUENCE
    })
    new EpisodeWiring({ engine, director, directorBus: bus })
    const left: Record<string, number> = {}
    director.start()
    while (!director.done) {
      engine.tick(0.1)
      left[director.current!.episode] = counter(engine.state, COUNTERS.visitsLeft)
      director.advance()
    }
    expect(DEFAULT_MODE_RULES.normal.pacing).toEqual({ kind: 'countdown', visits: 2 })
    expect(left).toEqual({ Opening: 2, Zoo: 2, Reception: 1, Concert: 0 })
    expect(concertDue(engine.state, rulesFor(engine.state))).toBe(true)
  })
})
