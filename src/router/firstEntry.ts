/**
 * The game page opened or reloaded directly (owner 2026-12-07, "Yes, guard it too", on the gesture guard in
 * `control/rightHold.ts`): with /game the first entry of the page, a back gesture would leave the site, which no router
 * guard can stop. Before the router starts, the landing is seeded as an entry under the game, so back stays in the app:
 * during a right-button gesture the router refuses it and steps forward again; otherwise back shows the title screen.
 *
 * The two entries carry vue-router 4's history state (`back`, `current`, `forward`, `position`, `replaced`, `scroll`):
 * its pop handler measures the step from `position`, and an entry without that state reads as a step of 0, which a
 * refused navigation answers with `go(-1)`, out of the page (`vue-router.mjs`, the router's pop listener).
 */
export interface FirstEntryHistory {
  readonly length: number
  readonly state: unknown
  replaceState(data: unknown, unused: string, url: string): void
  pushState(data: unknown, unused: string, url: string): void
}

/** Seeds the landing under a first-entry /game; returns whether it did. `base` is the app's base URL ('/', or '/own-opus/'). */
export function seedLandingUnderGame(loc: Pick<Location, 'pathname' | 'search' | 'hash'>, hist: FirstEntryHistory, base: string): boolean {
  const root = base.endsWith('/') ? base : `${base}/`
  if (loc.pathname !== `${root}game` && loc.pathname !== `${root}game/`) return false
  const state = hist.state as { back?: unknown } | null
  if (state && state.back != null) return false // the app has an entry under it already
  const current = `/game${loc.search}${loc.hash}`
  const position = Math.max(0, hist.length - 1)
  hist.replaceState({ back: null, current: '/', forward: current, position, replaced: true, scroll: null }, '', root)
  hist.pushState({ back: '/', current, forward: null, position: position + 1, replaced: false, scroll: null }, '', `${root}game${loc.search}${loc.hash}`)
  return true
}
