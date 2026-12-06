// @vitest-environment happy-dom
/** The New game mode choice (N3, D4-A): kept for the next mount, across a reload, and handed to the scene. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { newGameMode, setNewGameMode } from '@/narrative/newGame'
import { getScene } from './registry'
import type { StationModule } from '@/modules/StationModule'

const built = () => (getScene('new-game')!.factory() as StationModule).mode

beforeEach(() => {
  setNewGameMode('normal')
  sessionStorage.clear()
})

describe('new game mode', () => {
  it('round-trips the choice', () => {
    setNewGameMode('easy')
    expect(newGameMode()).toBe('easy')
    setNewGameMode('normal')
    expect(newGameMode()).toBe('normal')
  })
  it('survives a reload (fresh module, same sessionStorage)', async () => {
    setNewGameMode('easy')
    vi.resetModules()
    const fresh = await import('@/narrative/newGame')
    expect(fresh.newGameMode()).toBe('easy')
  })
  it('falls back to normal with nothing stored, or with something that is not an offered mode', async () => {
    vi.resetModules()
    expect((await import('@/narrative/newGame')).newGameMode()).toBe('normal')
    sessionStorage.setItem('universe.newGame.mode', 'hard')
    vi.resetModules()
    expect((await import('@/narrative/newGame')).newGameMode()).toBe('normal')
  })
  it('the new-game factory builds the station in the chosen mode, each time it is asked', () => {
    setNewGameMode('easy')
    expect(built()).toBe('easy')
    expect(built()).toBe('easy') // the end card's New game: same factory, same choice
    setNewGameMode('normal')
    expect(built()).toBe('normal')
  })
})
