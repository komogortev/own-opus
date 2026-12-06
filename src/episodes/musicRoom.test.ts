/**
 * The music room (owner order O97, playthrough 2026-12-05 round 3; ledger Q52 `[assumed]`: the melody keyboard K stays
 * as is, the instruments are a second source of motifs). Each instrument plays one of its short tunes on the interact
 * key; for a few seconds after, the same key records that tune onto the cassette (the opus: the tape the keyboard
 * records onto too) and the narrative state holds it as a motif.
 */
import { describe, expect, it } from 'vitest'
import { createState, type NarrativeState } from '@/narrative/store'
import { opusNotes } from './cassette'
import { INSTRUMENTS, MusicRoom, RECORD_WINDOW_S, motifId, recordTune, tuneLength, withMusicRoom, type InstrumentSpot, type Voice } from './musicRoom'

const spots: InstrumentSpot[] = [
  { id: 'piano', x: 0, y: 6, z: 0 },
  { id: 'chimes', x: 4, y: 6, z: 0 },
]

function room(given?: NarrativeState | null) {
  const state = given === null ? undefined : (given ?? createState({ mode: 'normal', substrate: 'clone' }))
  const played: { voice: Voice; notes: number }[] = []
  let t = 0
  const r = new MusicRoom({ spots: () => spots, state: () => state, play: (voice, notes) => played.push({ voice, notes: notes.length }), now: () => t })
  return { r, state, played, at: (s: number) => (t = s) }
}

describe('the instruments (O97)', () => {
  it('a piano and at least three others (tubes, a string instrument, a drum), each with two or more short tunes', () => {
    const ids = INSTRUMENTS.map((i) => i.id)
    expect(ids).toEqual(expect.arrayContaining(['piano', 'chimes', 'violin', 'drum']))
    for (const i of INSTRUMENTS) {
      expect(i.tunes.length, i.id).toBeGreaterThanOrEqual(2)
      for (const t of i.tunes) {
        expect(t.notes.length, t.id).toBeGreaterThan(3)
        expect(tuneLength(t), t.id).toBeLessThan(10) // short
        expect(t.notes.every((n) => n.dur > 0 && n.t >= 0), t.id).toBe(true)
      }
    }
  })
})

describe('MusicRoom: play on E, record on the next E', () => {
  it('KNOWN POSITIVE: out of reach nothing is offered and the key does nothing', () => {
    const { r, played } = room()
    r.update({ x: 0, y: 6, z: 5 })
    expect(r.reach).toBeUndefined()
    expect(r.use()).toBeUndefined()
    expect(played).toEqual([])
  })

  it('in reach: the nearest instrument offers a tune; another deck does not count', () => {
    const { r } = room()
    r.update({ x: 0, y: 0, z: 0.5 })
    expect(r.reach).toBeUndefined()
    r.update({ x: 3.2, y: 6, z: 0.5 })
    expect(r.reach?.id).toBe('music:chimes')
    expect(r.owns('music:chimes')).toBe(true)
    expect(r.owns('cassette')).toBe(false)
    expect(r.reach?.prompt).toMatch(/play/i)
  })

  it('E plays the first tune (no tape change), the next E within the window records it; the tape then plays it', () => {
    const { r, state, played } = room()
    r.update({ x: 0, y: 6, z: 0.8 })
    const a = r.use()
    expect(a).toMatchObject({ kind: 'play', instrument: 'piano', tune: INSTRUMENTS[0].tunes[0].id })
    expect(played).toEqual([{ voice: 'piano', notes: INSTRUMENTS[0].tunes[0].notes.length }])
    expect(state!.opus.userMelody).toBeUndefined()
    r.update({ x: 0, y: 6, z: 0.8 })
    expect(r.reach?.prompt).toMatch(/record/i)
    const b = r.use()
    expect(b).toMatchObject({ kind: 'record', instrument: 'piano' })
    expect(opusNotes(state)).toHaveLength(INSTRUMENTS[0].tunes[0].notes.length)
    expect(state!.motifs).toContain(motifId('piano', INSTRUMENTS[0].tunes[0].id))
    expect(state!.log.slice(-2)).toMatchObject([{ kind: 'motif', motifId: motifId('piano', INSTRUMENTS[0].tunes[0].id) }, { kind: 'branch', label: 'B14:tune' }])
    // After a recording the next E plays the next tune.
    r.update({ x: 0, y: 6, z: 0.8 })
    expect(r.use()).toMatchObject({ kind: 'play', tune: INSTRUMENTS[0].tunes[1].id })
  })

  it('the window closes: after it, E plays the next tune instead of recording', () => {
    const { r, state, at } = room()
    r.update({ x: 0, y: 6, z: 0.8 })
    r.use()
    at(RECORD_WINDOW_S + 0.5)
    r.update({ x: 0, y: 6, z: 0.8 })
    expect(r.reach?.prompt).toMatch(/play/i)
    expect(r.use()).toMatchObject({ kind: 'play', tune: INSTRUMENTS[0].tunes[1].id })
    expect(state!.opus.userMelody).toBeUndefined()
  })

  it('walking to another instrument drops the pending recording', () => {
    const { r } = room()
    r.update({ x: 0, y: 6, z: 0.8 })
    r.use()
    r.update({ x: 4, y: 6, z: 0.8 })
    expect(r.use()).toMatchObject({ kind: 'play', instrument: 'chimes' })
  })

  it('no narrative state (the Opening not begun): plays, never records', () => {
    const { r, played } = room(null)
    r.update({ x: 0, y: 6, z: 0.8 })
    r.use()
    r.update({ x: 0, y: 6, z: 0.8 })
    expect(r.use()?.kind).toBe('play')
    expect(played).toHaveLength(2)
  })
})

describe('recordTune: the cassette is one medium (the keyboard records onto it too, Q52)', () => {
  it('appends after the notes already on the tape, keeps the keyboard take and its mode', () => {
    const s = createState({ mode: 'normal', substrate: 'clone' })
    s.opus.userMelody = { notes: [{ pitch: 60, t: 0, dur: 1 }], mode: 'replace' }
    const tune = INSTRUMENTS.find((i) => i.id === 'drum')!.tunes[0]
    recordTune(s, 'drum', tune)
    const notes = s.opus.userMelody!.notes
    expect(notes[0]).toEqual({ pitch: 60, t: 0, dur: 1 })
    expect(notes).toHaveLength(1 + tune.notes.length)
    expect(Math.min(...notes.slice(1).map((n) => n.t))).toBeGreaterThanOrEqual(1)
    expect(s.opus.userMelody!.mode).toBe('replace')
  })

  it('a silent take is replaced by the tune (the tape now holds notes); the same motif twice is held once', () => {
    const s = createState({ mode: 'normal', substrate: 'clone' })
    s.opus.userMelody = { notes: [], mode: 'add', silenceS: 20 }
    const tune = INSTRUMENTS[0].tunes[0]
    recordTune(s, 'piano', tune)
    recordTune(s, 'piano', tune)
    expect(s.opus.userMelody!.silenceS).toBeUndefined()
    expect(s.opus.userMelody!.notes).toHaveLength(tune.notes.length * 2)
    expect(s.motifs.filter((m) => m === motifId('piano', tune.id))).toHaveLength(1)
  })
})

describe('withMusicRoom: the interact key between the scene’s prompt points and the instruments', () => {
  it('the nearer point wins; using it plays the instrument, or asks the scene’s point', () => {
    const { r, played } = room()
    let asked = 0
    let feet = { x: 0, y: 6, z: 0.8 }
    const bed = { id: 'bed', d: 0.5 }
    const o = withMusicRoom({ room: r }, { feet: () => feet, point: () => bed as { id: string; d: number } | undefined, usePoint: () => void asked++ })
    expect(o.point()?.id).toBe('bed') // KNOWN POSITIVE: the piano at 0.8 m loses to a point at 0.5 m
    feet = { x: 0, y: 6, z: 0.4 }
    expect(o.point()?.id).toBe('music:piano')
    o.usePoint()
    expect(played).toHaveLength(1)
    expect(asked).toBe(0)
    feet = { x: 0, y: 6, z: 1.2 }
    expect(o.point()?.id).toBe('bed')
    o.usePoint()
    expect(asked).toBe(1)
    expect(played).toHaveLength(1)
  })
})
