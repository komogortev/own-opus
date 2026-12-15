/**
 * Brackets with class and distance (readouts R4, `docs/research/flight-readouts.md` §3 items 6 and 8; owner 2026-12-14:
 * "start R4"): corner marks round what is too small to see, the name and distance under them; the locked one in the
 * Tern's purple adds its relative speed and closing time. World tags are neutral white with a dark outline (EV1: they
 * read on bright sky). Behind the AR switch: off, the root is hidden. Plain DOM, `pointer-events:none` (the click is
 * read by the caller, `bracketsMount.ts`, so steering keeps its click).
 */
import { cssPaint } from '@/render/palette'
import { arView } from './arView'

export interface BracketView {
  id: string
  cls: string
  label: string
  x: number
  y: number
  /** Box side, px. */
  size: number
  /** The lock's line ("312 m/s · 1 min 04 s"), or null. */
  lock: string | null
  /** A dot, no corners: a body too large to bracket. */
  dot?: boolean
}

/** The smallest box, px (also the click's reach round a small one). */
export const BRACKET_MIN_PX = 26

function box(): HTMLDivElement {
  const el = document.createElement('div')
  el.dataset.testid = 'bracket'
  el.style.cssText = 'position:absolute;left:0;top:0;display:none'
  const corners = ['top:0;left:0;border-top-width:2px;border-left-width:2px', 'top:0;right:0;border-top-width:2px;border-right-width:2px', 'bottom:0;left:0;border-bottom-width:2px;border-left-width:2px', 'bottom:0;right:0;border-bottom-width:2px;border-right-width:2px']
  for (const c of corners) {
    const k = document.createElement('div')
    k.dataset.corner = ''
    k.style.cssText = `position:absolute;width:7px;height:7px;border:0 solid currentColor;${c};filter:drop-shadow(0 0 1px ${cssPaint('hud.outline')}) drop-shadow(0 0 1px ${cssPaint('hud.outline')})`
    el.appendChild(k)
  }
  const dot = document.createElement('div')
  dot.dataset.dot = ''
  dot.style.cssText = `position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:currentColor;display:none;box-shadow:0 0 0 1px ${cssPaint('hud.outline')}`
  el.appendChild(dot)
  const label = document.createElement('div')
  label.dataset.label = ''
  label.style.cssText = `position:absolute;left:50%;top:100%;transform:translateX(-50%);margin-top:3px;white-space:nowrap;font:600 11px system-ui,sans-serif;text-align:center;text-shadow:0 0 3px ${cssPaint('hud.outline')},0 0 2px ${cssPaint('hud.outline')}`
  el.appendChild(label)
  return el
}

export interface Brackets {
  readonly root: HTMLElement
  update(views: readonly BracketView[]): void
  /** The bracket at a point (CSS px from the container's top left): its id, or null. The nearest wins. */
  at(x: number, y: number): string | null
  dispose(): void
}

export function mountBrackets(container: HTMLElement, max: number): Brackets {
  const root = document.createElement('div')
  root.dataset.testid = 'brackets'
  root.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden'
  const boxes = Array.from({ length: max }, box)
  root.append(...boxes)
  container.appendChild(root)
  const unfollow = arView.follow((on) => void (root.style.display = on ? '' : 'none'))
  let shown: readonly BracketView[] = []
  return {
    root,
    update(views) {
      shown = views.slice(0, max)
      boxes.forEach((el, i) => {
        const v = shown[i]
        if (!v) return void (el.style.display = 'none')
        const s = Math.max(BRACKET_MIN_PX, v.size)
        el.style.display = ''
        el.dataset.id = v.id
        el.dataset.cls = v.cls
        el.style.width = `${s}px`
        el.style.height = `${s}px`
        el.style.transform = `translate(${(v.x - s / 2).toFixed(1)}px,${(v.y - s / 2).toFixed(1)}px)`
        el.style.color = cssPaint(v.lock !== null ? 'hud.gauge' : 'hud.wind')
        el.querySelector<HTMLElement>('[data-dot]')!.style.display = v.dot ? '' : 'none'
        for (const k of el.querySelectorAll<HTMLElement>('[data-corner]')) k.style.display = v.dot ? 'none' : ''
        const text = v.lock !== null ? `${v.label}\n${v.lock}` : v.label
        const label = el.querySelector<HTMLElement>('[data-label]')!
        label.style.whiteSpace = 'pre'
        if (label.textContent !== text) label.textContent = text
      })
    },
    at(x, y) {
      if (root.style.display === 'none') return null
      let best: string | null = null
      let bestD = Infinity
      for (const v of shown) {
        const half = Math.max(BRACKET_MIN_PX, v.size) / 2
        const dx = Math.abs(x - v.x)
        const dy = Math.abs(y - v.y)
        if (dx > half || dy > half) continue
        const d = Math.hypot(dx, dy)
        if (d < bestD) (bestD = d), (best = v.id)
      }
      return best
    },
    dispose() {
      unfollow()
      root.remove()
    },
  }
}

/** "312 m/s · 1 min 04 s", "4.1 km/s · 12 s", "312 m/s · opening". */
export function lockLine(speed: number, time: number | null): string {
  const v = speed < 1000 ? `${Math.round(speed)} m/s` : `${(speed / 1000).toFixed(1)} km/s`
  if (time === null) return `${v} · opening`
  if (time < 60) return `${v} · ${Math.round(time)} s`
  if (time < 3600) return `${v} · ${Math.floor(time / 60)} min ${String(Math.floor(time % 60)).padStart(2, '0')} s`
  return `${v} · ${Math.floor(time / 3600)} h ${String(Math.floor((time % 3600) / 60)).padStart(2, '0')} min`
}
