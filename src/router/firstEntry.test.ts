/** Owner 2026-12-07 ("Yes, guard it too"): /game opened directly gets the landing seeded under it. */
import { describe, expect, it } from 'vitest'
import { seedLandingUnderGame, type FirstEntryHistory } from './firstEntry'

const fakeHistory = (state: unknown, length = 1) => {
  const entries: { url: string; state: unknown }[] = [{ url: '?', state }]
  const h: FirstEntryHistory & { entries: typeof entries } = {
    entries,
    get length() { return length + entries.length - 1 },
    get state() { return entries[entries.length - 1].state },
    replaceState: (s, _u, url) => void (entries[entries.length - 1] = { url, state: s }),
    pushState: (s, _u, url) => void entries.push({ url, state: s }),
  }
  return h
}
const at = (pathname: string, search = '', hash = '') => ({ pathname, search, hash })

describe('seedLandingUnderGame', () => {
  it('a first-entry /game gets the landing under it, both in vue-router state with consecutive positions', () => {
    const h = fakeHistory(null, 3)
    expect(seedLandingUnderGame(at('/game', '?watch'), h, '/')).toBe(true)
    expect(h.entries.map((e) => e.url)).toEqual(['/', '/game?watch'])
    const [land, game] = h.entries.map((e) => e.state as { position: number; back: string | null; current: string; forward: string | null })
    expect(land).toMatchObject({ back: null, current: '/', forward: '/game?watch' })
    expect(game).toMatchObject({ back: '/', current: '/game?watch', forward: null })
    expect(game.position - land.position).toBe(1) // back is a step of -1, which a refused navigation undoes with go(1)
  })

  it('under a base URL (the public build at /own-opus/)', () => {
    const h = fakeHistory(null)
    expect(seedLandingUnderGame(at('/own-opus/game'), h, '/own-opus/')).toBe(true)
    expect(h.entries.map((e) => e.url)).toEqual(['/own-opus/', '/own-opus/game'])
  })

  it('leaves alone: another page, or a /game the app already has an entry under (known negatives)', () => {
    const other = fakeHistory(null)
    expect(seedLandingUnderGame(at('/settings'), other, '/')).toBe(false)
    expect(other.entries).toHaveLength(1)
    const reached = fakeHistory({ back: '/', current: '/game', position: 4 })
    expect(seedLandingUnderGame(at('/game'), reached, '/')).toBe(false)
    expect(reached.entries).toHaveLength(1)
  })
})
