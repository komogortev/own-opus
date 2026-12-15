/**
 * Pause world's key routing for the game shell (`views/GameView.vue`, owner 2026-12-14: "start pause world, forks
 * first"; forks as recommended). The shell listens in the capture phase, so a press is routed before any scene sees it:
 *   - the pause key (P by default) toggles the pause, wherever the world runs (station, orbit view, at the Tern's helm,
 *     ashore); not while the menu or the controls card is open, or while typing in a field;
 *   - while paused, only looking keeps working: Tab (the views), the AR switch and the keyboard look (arrows) pass;
 *     every other key is held back, so nothing in the scene acts (interact, jump, the keyboard, teleports).
 * Escape is the shell's own and is routed before this (`input/escape.ts`).
 */
import { keyBindings as defaultBindings, type ActionId, type KeyBindings } from './keyBindings'

export type PauseKeyRoute = 'toggle' | 'hold-back' | 'pass'

/** Actions that still reach the scene while paused: looking, not acting. */
export const LOOK_WHILE_PAUSED: readonly ActionId[] = ['turnLeft', 'turnRight', 'tiltUp', 'tiltDown', 'arView']

export interface PauseKeyState {
  paused: boolean
  /** The menu or the controls card is open (they own the keyboard). */
  overlayOpen: boolean
  /** The press is typed into a field (a rebinding, a search). */
  inField: boolean
  repeat: boolean
  /** Ctrl, Alt or Meta held: the browser's and the system's shortcuts (Ctrl+P prints, Ctrl+R reloads), never the game's. */
  modifier?: boolean
}

/** Where one key press (layout key `k`) goes. */
export function routePauseKey(k: string, s: PauseKeyState, bindings: Pick<KeyBindings, 'action'> = defaultBindings): PauseKeyRoute {
  if (s.overlayOpen || s.inField || s.modifier || /^f\d{1,2}$/.test(k)) return 'pass' // F1–F12 are the browser's too
  const act = bindings.action(k)
  if (act === 'pause') return s.repeat ? 'hold-back' : 'toggle'
  if (!s.paused || k === 'tab' || k === 'escape') return 'pass'
  return act && LOOK_WHILE_PAUSED.includes(act) ? 'pass' : 'hold-back'
}
