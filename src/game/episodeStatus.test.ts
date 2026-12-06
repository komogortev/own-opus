import { describe, expect, it } from 'vitest'
import { episodeStatus } from './episodeStatus'

const T = 'New game: the Opening, in the lab'

describe('episode status (INBOX c7e2a913)', () => {
  it('names the current episode, and Roam in a break', () => {
    expect(['Opening', 'Zoo', 'Reception', 'Concert'].map((episode) => episodeStatus({ current: { episode } }, T))).toEqual(['Opening', 'Zoo', 'Reception', 'Concert'])
    expect(episodeStatus({ current: null, between: { after: 'Zoo' } }, T)).toBe('Roam')
  })
  it('after the Concert reads "The end", not the New game title', () => {
    expect(episodeStatus({ current: null, between: null, done: true }, T)).toBe('The end')
  })
  it('before the director starts, the scene title', () => {
    expect(episodeStatus({ current: null, between: null }, T)).toBe(T)
  })
})
