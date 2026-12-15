// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { Group } from 'three'
import { BRACKET_MIN_PX, lockLine, mountBrackets } from './brackets'
import { ArView, arTier2, arView } from './arView'

const visible = (root: HTMLElement) => (root.style.display === 'none' ? [] : [...root.querySelectorAll<HTMLElement>('[data-testid=bracket]')].filter((e) => e.style.display !== 'none'))

describe('brackets (readouts R4)', () => {
  afterEach(() => arView.set(true))
  it('draws what it is given; the click finds the nearest under it', () => {
    const c = document.createElement('div')
    const b = mountBrackets(c, 6)
    b.update([
      { id: 'moon', cls: 'Moon', label: 'Moon · 38.0 km', x: 100, y: 100, size: 4, lock: null },
      { id: 'station', cls: 'Station', label: 'Station · 12.0 km', x: 120, y: 100, size: 30, lock: '312 m/s · 40 s' },
    ])
    expect(visible(b.root).map((e) => e.dataset.id)).toEqual(['moon', 'station'])
    expect(visible(b.root)[0]!.style.width).toBe(`${BRACKET_MIN_PX}px`)
    expect(visible(b.root)[1]!.textContent).toContain('312 m/s · 40 s')
    expect(b.at(103, 98)).toBe('moon')
    expect(b.at(130, 110)).toBe('station')
    expect(b.at(400, 400)).toBeNull()
    b.dispose()
    expect(c.children.length).toBe(0)
  })

  it('AR off: no bracket shows and none can be clicked; KNOWN POSITIVE on: they do', () => {
    const c = document.createElement('div')
    const b = mountBrackets(c, 6)
    b.update([{ id: 'moon', cls: 'Moon', label: 'Moon', x: 100, y: 100, size: 4, lock: null }])
    expect(visible(b.root).length).toBe(1)
    arView.set(false)
    expect(visible(b.root).length).toBe(0)
    expect(b.at(100, 100)).toBeNull()
    arView.set(true)
    expect(b.at(100, 100)).toBe('moon')
    b.dispose()
  })

  it('the lock line: m/s or km/s; seconds, minutes, hours; opening', () => {
    expect([lockLine(312.4, 40.2), lockLine(4100, 64.9), lockLine(50, 7300), lockLine(5, null), lockLine(5, 59.6)]).toEqual(['312 m/s · 40 s', '4.1 km/s · 1 min 04 s', '50 m/s · 2 h 01 min', '5 m/s · opening', '5 m/s · 60 s'])
  })
})

describe('the AR switch over the world (F5 a: the Elite lesson)', () => {
  it('a tier-2 world object hides with the switch; KNOWN POSITIVE one left to its own toggle stays drawn', () => {
    const v = new ArView()
    const track = new Group()
    const own = new Group() // the Elite-style split: a line with its own key, not on the switch
    const off = arTier2(track, v)
    v.set(false)
    expect(track.visible).toBe(false)
    expect(own.visible).toBe(true)
    v.set(true)
    expect(track.visible).toBe(true)
    off()
    v.set(false)
    expect(track.visible).toBe(true) // unfollowed: no longer driven
  })

  it("the orbit view's ground track is on the switch, its G toggle gone; KNOWN POSITIVE the guard catches the old wiring", () => {
    const wired = (src: string) => /arTier2\(track\)/.test(src) && !/KeyG/.test(src)
    expect(wired(readFileSync('src/scenes/StationOrbit.ts', 'utf8'))).toBe(true)
    const before = "  const onKey = (e: KeyboardEvent) => {\n    if (e.code === 'KeyG' && !e.repeat) track.visible = !track.visible\n  }"
    expect(wired(before)).toBe(false)
  })
})
