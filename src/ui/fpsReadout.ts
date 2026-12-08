/**
 * The fps readout (mobile M0, `docs/plans/mobile-gap-2026-12-07.md` §Gate): median fps and p95 frame time over the
 * last ~5 s, plus the device pixel ratio, the render pixel ratio and the canvas size, so the owner can screenshot it on
 * his phone. Shown on touch devices or with `?fps` (`device.ts`). One thin line along the top edge, right-aligned, above
 * the ☰ Menu row (which starts 16 px down): a three-line box in the corner sat over the menu once its scene title grew
 * ("A walk through every deck", portrait, measured 2026-12-07).
 *
 * It times `requestAnimationFrame` itself, app-wide and independent of any scene: what it reads is the cadence the
 * screen actually got, whatever scene is up (the landing reads as the baseline).
 */
import { bootQuery, currentQuality, fpsReadoutWanted, isTouchDevice } from '@/universe/device'

/** Frame times (ms) over a sliding window of `windowMs`. */
export class FrameWindow {
  private readonly at: number[] = []
  private readonly dt: number[] = []
  constructor(readonly windowMs = 5000) {}

  /** One frame that took `dtMs`, ending at `nowMs`. */
  push(dtMs: number, nowMs: number): void {
    if (!(dtMs > 0) || dtMs > 1000) return // a hidden tab or a stall is not a frame time
    this.at.push(nowMs)
    this.dt.push(dtMs)
    let drop = 0
    while (drop < this.at.length && this.at[drop] < nowMs - this.windowMs) drop++
    if (drop) (this.at.splice(0, drop), this.dt.splice(0, drop))
  }

  get count(): number {
    return this.dt.length
  }

  /** Median fps and p95 frame time (ms); null until a frame is in. */
  summary(): { medianFps: number; p95Ms: number; frames: number } | null {
    const n = this.dt.length
    if (!n) return null
    const s = [...this.dt].sort((a, b) => a - b)
    const median = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2
    const p95 = s[Math.min(n - 1, Math.ceil(0.95 * n) - 1)]
    return { medianFps: 1000 / median, p95Ms: p95, frames: n }
  }
}

/** The largest canvas on the page (the game's renderer when one is up). */
function mainCanvas(): HTMLCanvasElement | null {
  let best: HTMLCanvasElement | null = null
  for (const c of document.querySelectorAll('canvas')) if (!best || c.width * c.height > best.width * best.height) best = c
  return best
}

/** The readout text for one update. */
export function readoutText(
  sum: ReturnType<FrameWindow['summary']>,
  dpr: number,
  canvas: { width: number; height: number; clientWidth: number } | null,
  quality: string,
): string {
  const head = sum ? `${Math.round(sum.medianFps)} fps · p95 ${sum.p95Ms.toFixed(1)} ms` : '— fps'
  const px = canvas && canvas.clientWidth ? `${+(canvas.width / canvas.clientWidth).toFixed(2)}` : '—'
  const size = canvas ? `${canvas.width}×${canvas.height}` : 'no canvas'
  return `${head} · dpr ${+dpr.toFixed(2)} · px ${px} · ${quality} · ${size}`
}

/** Mounts the readout when wanted; returns its teardown (a no-op when not shown). */
export function mountFpsReadout(): () => void {
  if (typeof document === 'undefined' || !fpsReadoutWanted(bootQuery(), isTouchDevice())) return () => undefined
  const el = document.createElement('div')
  el.dataset.testid = 'fps-readout'
  el.style.cssText =
    'position:fixed;top:calc(env(safe-area-inset-top, 0px) + 1px);right:calc(env(safe-area-inset-right, 0px) + 6px);' +
    'z-index:9999;padding:1px 5px;border-radius:3px;font:10px/12px ui-monospace,monospace;color:#d4d4d8;' +
    'background:rgba(0,0,0,.6);pointer-events:none;white-space:pre;user-select:none'
  document.body.appendChild(el)
  const frames = new FrameWindow()
  const quality = currentQuality()
  let last = 0
  let shown = 0
  let raf = 0
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick)
    if (last) frames.push(now - last, now)
    last = now
    if (now - shown < 500) return // twice a second is readable and costs nothing
    shown = now
    el.textContent = readoutText(frames.summary(), devicePixelRatio || 1, mainCanvas(), quality)
  }
  raf = requestAnimationFrame(tick)
  return () => {
    cancelAnimationFrame(raf)
    el.remove()
  }
}
