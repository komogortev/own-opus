/**
 * F2 (SCENARIO § The silent concert, owner 2026-12-04: "Yes, add a hint"): with the developer HUD hidden (F1) the
 * player is told at the cassette player in his quarters that he can record.
 */
import { describe, expect, it } from 'vitest'
import { Concert } from './concert'
import { StoryLog } from './storyLog'

describe('F2 the recorder hint', () => {
  function at(place: 'quarters' | 'stage', distance: number, busy = false) {
    const c = new Concert({ story: new StoryLog(), show: () => {}, engine: () => undefined, episode: () => 'Resident', complete: () => {}, pawns: () => [], resolveConcert: () => null })
    c.cassette = { device: { place, distanceTo: () => distance } } as unknown as Concert['cassette']
    return c.recorderHint({ x: 0, y: 0, z: 0 }, busy)
  }
  it('shows at the player in his quarters, naming the recorder key', () => {
    expect(at('quarters', 1.5)).toBe('Record on the tape? [K]')
  })
  it('KNOWN NEGATIVES: not out of reach, not on the stage, not over a dialog or the open recorder', () => {
    expect(at('quarters', 5)).toBeUndefined()
    expect(at('stage', 1)).toBeUndefined()
    expect(at('quarters', 1.5, true)).toBeUndefined()
  })
})
