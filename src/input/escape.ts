/**
 * Escape routing for the game shell (owner 2026-12-03: "menu ... available on esc").
 *
 * Escape is fixed, not bindable (`keyBindings.ts`). One press goes to the topmost owner:
 *   1. the menu, when it is open: Escape closes it;
 *   2. the scene, when something in it holds Escape (an open melody keyboard closes; an open choice dialog keeps it
 *      and stays open, since a choice is answered, not dismissed [proposal]);
 *   3. otherwise the menu opens.
 * The shell (GameView) listens in the capture phase and stops the event once routed, so no scene listener sees a
 * second copy of the same press.
 */

/** A scene that may hold Escape: returns true when it used the press (the menu must then stay shut). */
export interface EscapeHandler {
  handleEscape(): boolean
}

export function isEscapeHandler(m: unknown): m is EscapeHandler {
  return typeof (m as EscapeHandler | null)?.handleEscape === 'function'
}

export type EscapeRoute = 'close-menu' | 'scene' | 'open-menu'

/** Where one Escape press goes. Calls the scene's handler only when the menu is shut. */
export function routeEscape(menuOpen: boolean, module: unknown): EscapeRoute {
  if (menuOpen) return 'close-menu'
  if (isEscapeHandler(module) && module.handleEscape()) return 'scene'
  return 'open-menu'
}
