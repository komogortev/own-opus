import { describe, expect, it } from 'vitest'
import { MelodyRecorder, QWERTY_TWO_OCTAVES, quantise, recordMelody } from './melody'
import { createState } from './store'

describe('melody input model', () => {
  it('maps two octaves of QWERTY to MIDI pitches', () => {
    expect(QWERTY_TWO_OCTAVES.z).toBe(60)
    expect(QWERTY_TWO_OCTAVES.m).toBe(71)
    expect(QWERTY_TWO_OCTAVES.q).toBe(72)
    expect(QWERTY_TWO_OCTAVES.u).toBe(83)
    expect(Object.keys(QWERTY_TWO_OCTAVES)).toHaveLength(24)
  })

  it('records key down/up into notes; key repeat and unmapped keys are ignored', () => {
    const r = new MelodyRecorder()
    r.down('Z', 10.0); r.down('z', 10.1); r.up('z', 10.5)
    r.down('p', 10.6); r.up('p', 10.7)
    r.down('q', 11.0)
    expect(r.notes()).toEqual([{ pitch: 60, t: 10.0, dur: 0.5 }])
    expect(r.notes(11.25)).toEqual([{ pitch: 60, t: 10.0, dur: 0.5 }, { pitch: 72, t: 11.0, dur: 0.25 }])
  })

  it('quantises lightly: relative to the first note, snapped to the grid, min duration', () => {
    const out = quantise([
      { pitch: 64, t: 5.27, dur: 0.11 },
      { pitch: 60, t: 5.02, dur: 0.49 },
    ], { grid: 0.125 })
    expect(out).toEqual([
      { pitch: 60, t: 0, dur: 0.5 },
      { pitch: 64, t: 0.25, dur: 0.125 },
    ])
  })

  it('planted defect: an off-grid note is visible to the grid check (known positive for it)', () => {
    const onGrid = (ns: { t: number }[], g: number) => ns.every(n => Math.abs(n.t / g - Math.round(n.t / g)) < 1e-9)
    const raw = [{ pitch: 60, t: 0, dur: 0.1 }, { pitch: 62, t: 0.3, dur: 0.1 }]
    expect(onGrid(raw, 0.125)).toBe(false)
    expect(onGrid(quantise(raw, { grid: 0.125 }), 0.125)).toBe(true)
  })

  it('rejects a non-MIDI pitch', () => {
    expect(() => quantise([{ pitch: 60.5, t: 0, dur: 1 }])).toThrow(/MIDI/)
  })

  it('stores the melody in the opus and logs it', () => {
    const s = createState({ mode: 'easy', substrate: 'clone' })
    recordMelody(s, [{ pitch: 67, t: 2, dur: 0.3 }], 'replace')
    expect(s.opus.userMelody).toEqual({ mode: 'replace', notes: [{ pitch: 67, t: 0, dur: 0.25 }] })
    expect(s.log).toMatchObject([{ kind: 'melody', label: 'replace' }, { kind: 'branch', label: 'B14:melody' }]) // + the branch register's event
  })
})
