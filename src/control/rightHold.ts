/**
 * The right button held for focus (`pointerLook.ts`), shared with the router: holding it and moving the mouse is a
 * mouse gesture in some browsers (Edge's own, Chrome gesture extensions), and a drag sideways navigates history.
 * Owner 2026-12-07: "moving mouse while right click navigates browser history, we need fix". A page cannot switch a
 * browser's gestures off; it can refuse the navigation they cause, so the router cancels any route change while the
 * button is held and for `GESTURE_GRACE_MS` after it is let go (a gesture fires on release).
 */
export const GESTURE_GRACE_MS = 600

let held = false
let releasedAt = -Infinity

/** The right button went down (true) or up (false) at `now` (ms, `performance.now()` clock). */
export function setRightHeld(on: boolean, now: number = performance.now()): void {
  if (held && !on) releasedAt = now
  held = on
}

/** A right-button gesture may be under way: held now, or let go less than `GESTURE_GRACE_MS` ago. */
export function rightGestureActive(now: number = performance.now()): boolean {
  return held || now - releasedAt < GESTURE_GRACE_MS
}

/** Tests: back to never held. */
export function resetRightHold(): void {
  held = false
  releasedAt = -Infinity
}

let watching: EventTarget | null = null

/**
 * Tracks the right button on the whole page (capture phase), in every view: the station's focus, the orbit view's
 * own controls, the Forge bench. Idempotent; the router installs it once. Returns the uninstaller.
 */
export function watchRightButton(target: EventTarget = window): () => void {
  if (watching) return () => {}
  const sync = (e: Event) => {
    const p = e as PointerEvent
    if (p.type === 'pointercancel') setRightHeld(false)
    else setRightHeld(((p.buttons ?? 0) & 2) !== 0)
  }
  const types = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const
  for (const t of types) target.addEventListener(t, sync, { capture: true })
  watching = target
  return () => {
    for (const t of types) target.removeEventListener(t, sync, { capture: true })
    watching = null
  }
}
