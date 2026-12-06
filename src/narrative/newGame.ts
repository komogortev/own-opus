/**
 * The mode chosen on New game (N3, D4-A), kept for the next mount of the station: the scene registry's factory has no
 * arguments, so the landing page leaves the choice here. `sessionStorage` carries it across a reload; the end card's
 * New game builds through the same factory and so keeps the last mode.
 */
import type { Mode } from './engine/types'

/** Hard ships with the DLC (SCENARIO §3). */
export type NewGameMode = Exclude<Mode, 'hard'>

const KEY = 'universe.newGame.mode'
let chosen: NewGameMode | undefined

const isOffered = (v: unknown): v is NewGameMode => v === 'easy' || v === 'normal'

export function setNewGameMode(mode: NewGameMode): void {
  chosen = mode
  try {
    sessionStorage.setItem(KEY, mode)
  } catch {
    // no storage (blocked, or no DOM): the module variable still serves this page
  }
}

export function newGameMode(): NewGameMode {
  if (chosen) return chosen
  try {
    const stored = sessionStorage.getItem(KEY)
    if (isOffered(stored)) return stored
  } catch {
    // as above
  }
  return 'normal'
}
