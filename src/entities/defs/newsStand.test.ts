import { describe, expect, it } from 'vitest'
import { createPalette, defaultBehaviours, defProblems } from '@/entities'
import type { Part } from '@/entities'
import { PALETTE } from '@/render/palette'
import { AMENITY_PROPS, newsStand } from './amenity'

const env = { palette: createPalette({ slots: PALETTE }), behaviours: defaultBehaviours(), signals: new Set<string>() }
const EPS = 0.002
const part = (name: string): Part => {
  const p = newsStand().parts.find((q) => q.name === name)
  if (!p) throw new Error(`no part ${name}`)
  return p
}
const top = (p: Part) => p.at[1] + p.size[1]
const span = (p: Part, axis: 0 | 2) => [p.at[axis] - p.size[axis] / 2, p.at[axis] + p.size[axis] / 2]
/** `a` rests on `b`: its base is b's top, and its footprint lies over b's. Part.at is the BASE point. */
const restsOn = (a: Part, b: Part) =>
  Math.abs(a.at[1] - top(b)) <= EPS &&
  ([0, 2] as const).every((ax) => within(a, b, ax) || within(b, a, ax))
const within = (a: Part, b: Part, ax: 0 | 2) => span(a, ax)[0] >= span(b, ax)[0] - EPS && span(a, ax)[1] <= span(b, ax)[1] + EPS

describe('news stand', () => {
  it('builds a valid, gallery-listed amenity def', () => {
    const stand = newsStand()
    expect(stand.def).toBe('amen.news-stand')
    expect(defProblems(stand, env)).toEqual([])
    expect(AMENITY_PROPS.some(({ info }) => info.def === stand.def)).toBe(true)
  })

  it('stacks every load-bearing part on the one below (base-anchored, nothing floats)', () => {
    expect(part('plinth').at[1]).toBe(0)
    const stack: [string, string][] = [
      ['counter', 'plinth'], ['top', 'counter'], ['caseBase', 'top'], ['caseShelf', 'caseBase'], ['veil', 'caseBase'],
      ['newspaperA', 'caseShelf'], ['journal', 'caseShelf'], ['postcardPanel', 'top'],
      ['headerPostL', 'top'], ['headerPostR', 'top'], ['header', 'headerPostL'], ['headerStep', 'header'],
    ]
    for (const [a, b] of stack) expect(restsOn(part(a), part(b)), `${a} on ${b}`).toBe(true)
  })

  it('keeps the paper inside the veil and the header details on the header face', () => {
    const veil = part('veil')
    for (const n of ['newspaperA', 'journal']) {
      const p = part(n)
      expect(p.at[1] >= veil.at[1] && top(p) <= top(veil), n).toBe(true)
      for (const ax of [0, 2] as const) expect(span(p, ax)[0] >= span(veil, ax)[0] && span(p, ax)[1] <= span(veil, ax)[1], `${n} axis ${ax}`).toBe(true)
    }
    const header = part('header')
    const frontFace = header.at[2] - header.size[2] / 2
    for (const n of ['emblemBase', 'emblemMid', 'emblemTop', 'headerBrassEdge', 'lightSlot']) {
      const p = part(n)
      expect(Math.abs(span(p, 2)[1] - frontFace) <= EPS, `${n} touches the face`).toBe(true)
      expect(p.at[1] >= header.at[1] && top(p) <= top(header), `${n} within the header height`).toBe(true)
    }
  })

  it('follows the object style guide: no lettering, brass as lines, tmpl slots, veil glass, unlit accent', () => {
    const stand = newsStand()
    expect(stand.parts.filter(({ name }) => name.startsWith('emblem')).length).toBe(3) // the 1920s brass emblem replaces words
    for (const p of stand.parts) expect(p.slot.startsWith('tmpl.'), p.name).toBe(true)
    for (const p of stand.parts.filter(({ slot }) => slot === 'tmpl.deco.brass')) {
      const [a, b] = [...p.size].sort((x, y) => x - y)
      expect(a <= 0.03 && b <= 0.03, `${p.name} is a line (two dims ≤ 0.03)`).toBe(true)
    }
    expect(part('veil').shader).toBe('glass')
    expect(part('veil').opacity).toBe(0.3)
    expect(part('accentLine').shader).toBe('unlit')
    expect(part('accentLine').slot).toBe('tmpl.glow.cyan')
    expect(stand.parts.length).toBeLessThanOrEqual(52)
  })
})
