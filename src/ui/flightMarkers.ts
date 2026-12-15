/**
 * Tier-2 flight markers (readouts R3, `docs/research/flight-readouts.md` §3 items 4–5; owner 2026-12-14: "start R3"):
 *  - prograde (a ring with three ticks and a dot) where her motion points, retrograde (a ring with a cross) opposite,
 *    in the Tern's purple with a dark outline (A2, KSP's navball markers);
 *  - the distance under the aim point, one figure beside the screen centre ("1.2 km", "∞") (A3).
 * Behind the AR switch (F5 a): with it off the root is hidden, so none of them shows. Plain DOM over the canvas,
 * `pointer-events:none`; positions are CSS px from the container's top left, written per frame by the caller.
 */
import { cssPaint } from '@/render/palette'
import { arView } from './arView'

export interface ScreenPoint {
  x: number
  y: number
}

export interface MarkersReading {
  /** Prograde's place on screen, or null (behind the eye, or no motion). */
  pro: ScreenPoint | null
  retro: ScreenPoint | null
  /** The aim figure, or null (not flying). */
  aim: string | null
}

const SIZE = 22

function glyph(kind: 'pro' | 'retro'): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('width', String(SIZE))
  svg.setAttribute('height', String(SIZE))
  svg.setAttribute('viewBox', '-11 -11 22 22')
  svg.dataset.testid = kind === 'pro' ? 'marker-prograde' : 'marker-retrograde'
  svg.style.cssText = `position:absolute;left:0;top:0;margin:${-SIZE / 2}px 0 0 ${-SIZE / 2}px;overflow:visible;display:none`
  const d = kind === 'pro' ? 'M0,-6 A6,6 0 1,1 0,6 A6,6 0 1,1 0,-6 M0,-6 L0,-10 M-6,0 L-10,0 M6,0 L10,0 M0,0.01 L0,0' : 'M0,-6 A6,6 0 1,1 0,6 A6,6 0 1,1 0,-6 M-4.2,-4.2 L4.2,4.2 M-4.2,4.2 L4.2,-4.2'
  for (const [paint, width] of [['hud.outline', 4], ['hud.gauge', 2]] as const) {
    const p = document.createElementNS(ns, 'path')
    p.setAttribute('d', d)
    p.setAttribute('fill', 'none')
    p.setAttribute('stroke', cssPaint(paint))
    p.setAttribute('stroke-width', String(width))
    p.setAttribute('stroke-linecap', 'round')
    svg.appendChild(p)
  }
  return svg
}

export interface FlightMarkers {
  readonly root: HTMLElement
  update(r: MarkersReading | null): void
  dispose(): void
}

export function mountFlightMarkers(container: HTMLElement): FlightMarkers {
  const root = document.createElement('div')
  root.dataset.testid = 'flight-markers'
  root.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden'
  const pro = glyph('pro')
  const retro = glyph('retro')
  const aim = document.createElement('div')
  aim.dataset.testid = 'aim-distance'
  aim.style.cssText =
    `position:absolute;left:50%;top:50%;margin:14px 0 0 14px;display:none;font:600 12px system-ui,sans-serif;color:${cssPaint('hud.wind')};` +
    `text-shadow:0 0 3px ${cssPaint('hud.outline')},0 0 2px ${cssPaint('hud.outline')}`
  root.append(pro, retro, aim)
  container.appendChild(root)
  const unfollow = arView.follow((on) => void (root.style.display = on ? '' : 'none'))
  const place = (el: SVGSVGElement, p: ScreenPoint | null) => {
    if (!p) return void (el.style.display = 'none')
    el.style.display = ''
    el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`
  }
  return {
    root,
    update(r) {
      place(pro, r?.pro ?? null)
      place(retro, r?.retro ?? null)
      if (r?.aim == null) aim.style.display = 'none'
      else {
        aim.style.display = ''
        if (aim.textContent !== r.aim) aim.textContent = r.aim
      }
    },
    dispose() {
      unfollow()
      root.remove()
    },
  }
}
