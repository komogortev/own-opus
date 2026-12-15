// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { mountFlightMarkers } from './flightMarkers'
import { arView } from './arView'

const shown = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement | SVGElement>('[data-testid]')].filter((e) => e.style.display !== 'none' && root.style.display !== 'none').map((e) => e.dataset.testid)

describe('flight markers (readouts R3)', () => {
  afterEach(() => arView.set(true))
  it('shows what it is given, where it is given', () => {
    const c = document.createElement('div')
    const m = mountFlightMarkers(c)
    m.update({ pro: { x: 120, y: 80 }, retro: null, aim: '1.2 km' })
    expect(shown(m.root)).toEqual(['marker-prograde', 'aim-distance'])
    expect((m.root.querySelector('[data-testid=marker-prograde]') as SVGElement).style.transform).toBe('translate(120.0px,80.0px)')
    expect(m.root.querySelector('[data-testid=aim-distance]')!.textContent).toBe('1.2 km')
    m.update(null)
    expect(shown(m.root)).toEqual([])
    m.dispose()
    expect(c.children.length).toBe(0)
  })
  it('AR off: no tier-2 node shows; KNOWN POSITIVE on: they do', () => {
    const c = document.createElement('div')
    const m = mountFlightMarkers(c)
    m.update({ pro: { x: 1, y: 1 }, retro: { x: 2, y: 2 }, aim: '∞' })
    expect(shown(m.root).length).toBe(3)
    arView.set(false)
    expect(shown(m.root)).toEqual([])
    arView.set(true)
    expect(shown(m.root).length).toBe(3)
    m.dispose()
  })
})
