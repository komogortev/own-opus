/**
 * The speed gauge (readouts R1, `docs/research/flight-readouts.md` §3 item 1; owner 2026-12-14: "Accept all eight",
 * "start R1"; his ask: "gauge agaist my max for transportations", not an absolute figure). A short arc under the screen
 * centre, filled with his speed as a share of the top speed he may use here and now (F1 a): the Tern's cap where she
 * is (folded: ≤ 10 m/s; sails: the altitude cap), on foot his run, a lift's car speed. Under it the gear's word and,
 * for the Tern, what the speed is measured against ("to station", "over ground", "to earth"). No number.
 *
 * Tier 1 (F5 a): always shown while he drives something, whatever the AR switch says. Plain DOM like the other HUD
 * modules; the fill math is `vehicles/speedShare.ts`.
 */

import { cssPaint } from '@/render/palette'

export type Gear = 'folded' | 'sails' | 'vdown' | 'vup' | 'foot' | 'lift'

export const GEAR_WORD: Readonly<Record<Gear, string>> = { folded: 'Folded', sails: 'Sails', vdown: 'V down', vup: 'Shift up', foot: 'On foot', lift: 'Lift' }

export interface GaugeReading {
  gear: Gear
  /** Share of the top speed allowed here, 0 at rest, 1 at the limit (may pass 1 while braking under a falling cap). */
  fill: number
  /** What the speed is measured against (the Tern only), e.g. "over ground". */
  against?: string
}

/** How often the gauge redraws, ms. */
export const GAUGE_EVERY_MS = 100

/** Arc geometry, px: a 90° arc of radius R whose ends sit at the top corners of a W × H box. */
const W = 160
const R = W / 2 / Math.SQRT1_2
const TOP = 6
const H = Math.ceil(TOP + R - W / 2 + 4)
const ARC = `M 0 ${TOP} A ${R.toFixed(2)} ${R.toFixed(2)} 0 0 0 ${W} ${TOP}`

export function mountSpeedGauge(container: HTMLElement, read: () => GaugeReading | null): () => void {
  const el = document.createElement('div')
  el.dataset.testid = 'speed-gauge'
  el.style.cssText =
    'position:absolute;left:50%;bottom:16%;transform:translateX(-50%);pointer-events:none;z-index:13;display:none;' +
    'text-align:center;font:600 13px system-ui,sans-serif;color:#f4f4f5;text-shadow:0 0 3px #09090b,0 0 2px #09090b'
  const svgNs = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(svgNs, 'svg')
  svg.setAttribute('width', String(W + 8))
  svg.setAttribute('height', String(H))
  svg.setAttribute('viewBox', `-4 0 ${W + 8} ${H}`)
  const path = (stroke: string, width: number) => {
    const p = document.createElementNS(svgNs, 'path')
    p.setAttribute('d', ARC)
    p.setAttribute('fill', 'none')
    p.setAttribute('stroke', stroke)
    p.setAttribute('stroke-width', String(width))
    p.setAttribute('stroke-linecap', 'round')
    p.setAttribute('pathLength', '100')
    svg.appendChild(p)
    return p
  }
  path(cssPaint('hud.outline'), 9) // the toon outline
  path('rgba(244,244,245,.28)', 5) // the track
  const bar = path(cssPaint('hud.gauge'), 5) // the fill: the Tern's purple family
  const word = document.createElement('div')
  word.dataset.testid = 'speed-gauge-word'
  el.append(svg, word)
  container.appendChild(el)

  const draw = () => {
    const r = read()
    if (!r) return void (el.style.display = 'none')
    el.style.display = ''
    const f = Math.min(1, Math.max(0, r.fill))
    el.dataset.fill = r.fill.toFixed(4)
    bar.setAttribute('stroke-dasharray', `${(f * 100).toFixed(2)} 100`)
    bar.style.visibility = f > 0.002 ? '' : 'hidden' // a round cap would show a dot at rest
    word.textContent = r.against ? `${GEAR_WORD[r.gear]} · ${r.against}` : GEAR_WORD[r.gear]
  }
  draw()
  const timer = setInterval(draw, GAUGE_EVERY_MS)
  return () => {
    clearInterval(timer)
    el.remove()
  }
}
