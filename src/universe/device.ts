/**
 * Touch / phone detection and the render quality preset (mobile M0, `docs/plans/mobile-gap-2026-12-07.md`).
 * Dependency-free on purpose: the watch-mode session imports `isTouchDevice()` from here.
 *
 * Touch device = the PRIMARY pointer is coarse (a finger), or the browser reports touch points and no hover-capable
 * pointer (older engines without the pointer media query). A touch laptop with a mouse keeps a fine primary pointer
 * and stays a desktop.
 *
 * Quality: `low` renders at pixel ratio 1, `high` at `min(devicePixelRatio, 2)` (the pre-M0 setting). Touch devices
 * default to `low`; `?quality=low|high` overrides either way so the owner can A/B on the phone. The query is read once,
 * at first ask (boot), because the router drops it on the way from the landing into /game.
 */

/** What detection reads; tests hand one in. */
export interface DeviceProbe {
  /** `(pointer: coarse)`: the primary pointer is a finger. */
  coarse: boolean
  /** `(hover: hover)`: the primary pointer can hover (mouse, trackpad). */
  hover: boolean
  maxTouchPoints: number
}

export function probeDevice(): DeviceProbe {
  const g = globalThis as { matchMedia?: (q: string) => { matches: boolean }; navigator?: { maxTouchPoints?: number } }
  const mq = (q: string): boolean | null => (typeof g.matchMedia === 'function' ? g.matchMedia(q).matches : null)
  const coarse = mq('(pointer: coarse)')
  const hover = mq('(hover: hover)')
  return { coarse: coarse ?? false, hover: hover ?? false, maxTouchPoints: g.navigator?.maxTouchPoints ?? 0 }
}

export function isTouchDevice(probe: DeviceProbe = probeDevice()): boolean {
  return probe.coarse || (probe.maxTouchPoints > 0 && !probe.hover)
}

export type Quality = 'low' | 'high'

/** The preset for a device and a query string (`?quality=low|high` wins; anything else is ignored). */
export function resolveQuality(search: string, touch: boolean): Quality {
  const q = new URLSearchParams(search).get('quality')
  if (q === 'low' || q === 'high') return q
  return touch ? 'low' : 'high'
}

/** The renderer pixel ratio for a preset. */
export function pixelRatioFor(quality: Quality, devicePixelRatio: number): number {
  return quality === 'low' ? 1 : Math.min(devicePixelRatio || 1, 2)
}

/** Whether the fps readout shows: on touch devices, or anywhere with `?fps` (`?fps=0` hides it). */
export function fpsReadoutWanted(search: string, touch: boolean): boolean {
  const p = new URLSearchParams(search)
  if (p.has('fps')) return p.get('fps') !== '0'
  return touch
}

let bootSearch: string | null = null
/** The query string at boot (first ask), kept for the session. */
export function bootQuery(): string {
  bootSearch ??= typeof location === 'undefined' ? '' : location.search
  return bootSearch
}

/** This session's preset. */
export function currentQuality(): Quality {
  return resolveQuality(bootQuery(), isTouchDevice())
}

/** The pixel ratio every `WebGLRenderer` of the game sets. */
export function rendererPixelRatio(): number {
  return pixelRatioFor(currentQuality(), typeof devicePixelRatio === 'number' ? devicePixelRatio : 1)
}

// Orientation (mobile M0, owner 2026-12-07 option A): the game view asks for landscape on a phone held upright, and
// where the browser can lock orientation (Android Chrome, only in fullscreen) a tap locks it. Safari on iPhone has no
// lock, so there the prompt is all there is.

/** Whether a size is portrait (taller than wide). */
export const isPortrait = (width: number, height: number): boolean => height > width

interface LockableScreen {
  orientation?: { lock?: (o: string) => Promise<void> }
}

/** Whether this browser offers an orientation lock at all (it may still refuse it). */
export function canLockOrientation(): boolean {
  const s = (globalThis as { screen?: LockableScreen }).screen
  return typeof s?.orientation?.lock === 'function'
}

/**
 * Goes fullscreen and locks landscape. Must run inside a tap (a user gesture). Resolves true when the lock held;
 * false when the browser has no lock or refused it (the page stays as it was, fullscreen or not).
 */
export async function lockLandscape(timeoutMs = 2000, fullscreenWaitMs = 1000): Promise<boolean> {
  if (!canLockOrientation()) return false
  const g = globalThis as { document?: Document; screen?: LockableScreen }
  const attempt = (async () => {
    const root = g.document?.documentElement
    // A refused or stalled fullscreen is not the end: the lock is tried anyway and its own answer decides. Observed
    // 2026-12-07 in the app's pane: inside a real tap `requestFullscreen()` never settled, so the lock was never tried.
    if (root && !g.document?.fullscreenElement && typeof root.requestFullscreen === 'function') {
      await Promise.race([root.requestFullscreen().catch(() => undefined), new Promise((r) => setTimeout(r, fullscreenWaitMs))])
    }
    await g.screen!.orientation!.lock!('landscape')
    return true
  })().catch(() => false)
  // Past `timeoutMs` the lock counts as refused, so a button that called this never hangs.
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<boolean>((resolve) => (timer = setTimeout(() => resolve(false), timeoutMs)))
  try {
    return await Promise.race([attempt, timeout])
  } finally {
    clearTimeout(timer)
  }
}
