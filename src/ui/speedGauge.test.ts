// @vitest-environment happy-dom
/**
 * Readouts R1: the gauge's element and the AR switch's plumbing (F5–F6: Z flips one flag, default on; the gauge is
 * tier 1 and does not follow it).
 */
import { describe, expect, it } from 'vitest'
import { mountSpeedGauge, type GaugeReading } from './speedGauge'
import { ArView } from './arView'
import { keyBindings } from '@/input/keyBindings'

describe('speed gauge', () => {
  it('shows the gear and what it is measured against, the fill as a share of the arc, hidden with no reading', () => {
    const c = document.createElement('div')
    let r: GaugeReading | null = { gear: 'sails', fill: 0.5, against: 'over ground' }
    const dispose = mountSpeedGauge(c, () => r)
    const el = c.querySelector('[data-testid=speed-gauge]') as HTMLElement
    expect(el.style.display).toBe('')
    expect(c.querySelector('[data-testid=speed-gauge-word]')!.textContent).toBe('Sails · over ground')
    const bar = el.querySelectorAll('path')[2]!
    expect(bar.getAttribute('stroke-dasharray')).toBe('50.00 100')
    r = null
    dispose()
    const c2 = document.createElement('div')
    mountSpeedGauge(c2, () => r)()
    expect(c2.children.length).toBe(0) // disposed: removed
    const c3 = document.createElement('div')
    const d3 = mountSpeedGauge(c3, () => null)
    expect((c3.querySelector('[data-testid=speed-gauge]') as HTMLElement).style.display).toBe('none')
    d3()
  })
  it('a fill past 1 draws a full arc; the word alone without "against"', () => {
    const c = document.createElement('div')
    const d = mountSpeedGauge(c, () => ({ gear: 'foot', fill: 1.4 }))
    expect(c.querySelectorAll('path')[2]!.getAttribute('stroke-dasharray')).toBe('100.00 100')
    expect(c.querySelector('[data-testid=speed-gauge-word]')!.textContent).toBe('On foot')
    d()
  })
})

describe('AR switch', () => {
  it('on by default; toggle flips it and tells every follower once per change', () => {
    const ar = new ArView()
    const seen: boolean[] = []
    const stop = ar.follow((on) => seen.push(on))
    expect(ar.on).toBe(true)
    expect(ar.toggle()).toBe(false)
    ar.set(false) // no change: no call
    ar.toggle()
    stop()
    ar.toggle()
    expect(seen).toEqual([true, false, true])
  })
  it('Z is its key by default (owner 2026-12-14: "Z for the AR key")', () => {
    expect(keyBindings.action('z')).toBe('arView')
  })
})
