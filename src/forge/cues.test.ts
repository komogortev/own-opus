/**
 * Owner L67 (2026-12-06): a click on the yacht's radio plays ~0.9 s of static; a click elsewhere plays nothing.
 * The pick runs on the real rev 39 draft (docs/forge-drafts), standing in the radio shack. Known negatives first:
 * a click away from the radio, on the desk under it, from beyond reach, and through a wall all fire nothing.
 */
import { readFileSync } from 'node:fs'
import { Ray, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import type { EntityDef } from '@/entities/types'
import { CUE_REACH, pickCue, pickNear, playCue } from './cues'
import { assetSource, cueProblems, type Cue } from './source'

const draft = JSON.parse(readFileSync('docs/forge-drafts/yacht-draft-rev39.json', 'utf-8')) as { parts: EntityDef['parts'] }
const def: EntityDef = { def: 'yacht.draft', collider: { mode: 'none' }, instancing: 'unique', parts: draft.parts }
const RADIO: Cue = { name: 'radio', parts: ['radio_set', 'radio_dial'], on: 'click', sound: 'static', seconds: 0.9 }
const part = (n: string) => def.parts.find((p) => p.name === n)!
const set1 = part('radio_set1')
const SET1 = new Vector3(set1.at[0], set1.at[1] + set1.size[1] / 2, set1.at[2]) // its box centre
const EYE = new Vector3(0, 2.37 + 1.6, -15) // on the shack's rug, eyes at 1.6 m
const rayTo = (from: Vector3, to: Vector3) => new Ray(from.clone(), to.clone().sub(from).normalize())

describe('click cues (L67)', () => {
  it('known negative: a click away from the radio, on the desk under it, from beyond reach, or through a wall fires nothing', () => {
    expect(pickCue(def, [RADIO], rayTo(EYE, new Vector3(-1.1, 2.9, -16)), EYE)).toBeNull() // the bunk opposite
    const desk = part('radio_desk')
    expect(pickCue(def, [RADIO], rayTo(EYE, new Vector3(desk.at[0] - 0.3, desk.at[1] + 0.3, -15)), EYE)).toBeNull() // the desk front
    const far = new Vector3(-0.2, EYE.y, -15) // 1.6 m off with a 1 m reach: the radio is the first box hit, but too far
    expect(pickCue(def, [{ ...RADIO, reach: 1 }], rayTo(far, SET1), far)).toBeNull()
    expect(pickCue(def, [RADIO], rayTo(far, SET1), far)?.cue.name).toBe('radio') // control: in reach at 2.5 m it fires
    const outside = new Vector3(12, 3.5, -15) // outside the starboard hull, looking in at the set
    expect(pickCue(def, [RADIO], rayTo(outside, SET1))).toBeNull()
    expect(pickCue(def, [RADIO], rayTo(outside, SET1), undefined, true)?.cue.name).toBe('radio') // x-ray: the hull no longer blocks
    expect(pickCue(def, [RADIO], rayTo(outside, new Vector3(-1.1, 2.9, -16)), undefined, true)).toBeNull() // nor does x-ray fire off the radio
    const bare = { ...def, parts: def.parts.filter((p) => p.name.startsWith('radio_set')) } // control: without the hull it fires
    expect(pickCue(bare, [RADIO], rayTo(outside, SET1))?.cue.name).toBe('radio')
  })

  it('a click on a set or a dial within reach fires the radio cue', () => {
    const h = pickCue(def, [RADIO], rayTo(EYE, SET1), EYE)
    expect(h?.cue.name).toBe('radio')
    expect(h?.part).toMatch(/^radio_(set|dial)1$/)
    expect(h!.point.distanceTo(EYE)).toBeLessThan(CUE_REACH)
    const dial = part('radio_dial0')
    expect(pickCue(def, [RADIO], rayTo(EYE, new Vector3(...dial.at).add(new Vector3(0, 0.06, 0))), EYE)?.part).toMatch(/^radio_(dial|set)0$/)
  })

  it('in inspect (no eye) a clear line to the set fires it at any distance; no cues, nothing fires', () => {
    const above = new Vector3(SET1.x - 0.4, SET1.y + 0.9, SET1.z) // inside the shack, over the desk
    expect(pickCue(def, [RADIO], rayTo(above, SET1))?.cue.name).toBe('radio')
    expect(pickCue(def, [], rayTo(EYE, SET1), EYE)).toBeNull()
  })

  it('the cue is data: it is validated, saved as NAME_CUES, and silent without WebAudio', () => {
    expect(cueProblems(RADIO)).toEqual([])
    expect(cueProblems({ ...RADIO, seconds: 0 })).toHaveLength(1)
    expect(cueProblems({ ...RADIO, sound: 'horn' as 'static' })).toHaveLength(1)
    const src = assetSource({ name: 'T', lods: [def], lodDistances: [], cues: [RADIO] })
    expect(src).toContain('export const T_CUES')
    expect(src).toMatch(/T_CUES.*\n.*'radio_set'/)
    expect(() => assetSource({ name: 'T', lods: [def], lodDistances: [], cues: [{ ...RADIO, parts: [] }] })).toThrow(/no part prefixes/)
    expect(playCue(RADIO)).toBe(false) // node: no AudioContext
  })
})

describe('E use (L69b, L70)', () => {
  const BUTTON: Cue = { name: 'sailButton', parts: ['pilot_sailButton'], on: 'use', sound: 'siren', seconds: 1 }
  const console_: EntityDef = {
    ...def,
    parts: [
      { name: 'pilot_console', prim: { kind: 'box' }, at: [0, 3.488, -29.8], size: [2.2, 0.9, 0.9], slot: 'yacht.hub' },
      { name: 'pilot_sailButton', prim: { kind: 'cylinder', segments: 12 }, at: [-1.0189, 4.388, -29.8], size: [0.1, 0.05, 0.1], slot: 'yacht.rim', shader: 'unlit' },
    ],
  }
  const eye = new Vector3(-0.6, 3.3 + 1.6, -28.6) // at the console, a little left
  it('known negative: behind him, beyond reach, or a click-only cue, E uses nothing', () => {
    expect(pickNear(console_, [BUTTON], eye, new Vector3(0, 0, 1))).toBeNull() // facing away
    const far = new Vector3(-0.6, 4.9, -25)
    expect(pickNear(console_, [BUTTON], far, new Vector3(0, 0, -1))).toBeNull() // 4.8 m off
    expect(pickNear(console_, [{ ...BUTTON, on: 'click' }], eye, new Vector3(0, 0, -1))).toBeNull()
  })
  it('facing the console within reach, E uses the button', () => {
    expect(pickNear(console_, [BUTTON], eye, new Vector3(0, 0, -1))?.cue.name).toBe('sailButton')
  })
  it('the tone and the siren are known sounds; a toggle must name a pose set', () => {
    expect(cueProblems({ ...BUTTON })).toEqual([])
    expect(cueProblems({ ...RADIO, sound: 'tone' })).toEqual([])
    expect(() => assetSource({ name: 'T', lods: [console_], lodDistances: [], cues: [{ ...BUTTON, toggle: 'sails' }] })).toThrow(/no such pose set/)
  })
})
