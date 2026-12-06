/**
 * F2 (playtest B1; SCENARIO § The silent concert, owner 2026-12-04). Silence is a recording with nothing chosen: a
 * take committed with no notes, kept on the tape. Its ending follows how well he is liked across his NPC interactions
 * (owner: relationship sum > 0 → confirms; the public mood does not count). A player who never recorded gets the blank-tape defeat.
 */
import { describe, expect, it } from 'vitest'
import { castEntry } from '@/characters/cast'
import { assembleOpus, resolveConcert } from '@/narrative/concert'
import { VISIT_MOTIFS } from '@/narrative/content/visitContent'
import { ReactionEngine } from '@/narrative/engine/ReactionEngine'
import type { Mode } from '@/narrative/engine/types'
import { recordMelody } from '@/narrative/melody'
import { DEFAULT_MODE_RULES } from '@/narrative/modes'
import { MotifRegistry } from '@/narrative/motifs'
import { createState, npc, type NarrativeState } from '@/narrative/store'
import { CassetteTransport, opusNotes, tapeSilenceS, type CassetteEvent, type NoteSink } from './cassette'
import { ConcertFlow } from './concertResolve'
import { endCardLines } from './endCard'
import { MelodyKeyboard } from './melodyKeyboard'

function fresh(mode: Mode = 'normal', relationships: number[] = []): NarrativeState {
  const s = createState({ mode, substrate: 'clone' })
  s.motifs.push('rc.record.requiem', 'rc.lived.window')
  relationships.forEach((r, i) => Object.assign(npc(s, `p${i}`), { met: true, relationship: r }))
  return s
}
/** He opens the recorder, chooses nothing for `seconds`, and commits. */
function recordNothing(s: NarrativeState, seconds: number): void {
  let now = 100
  const k = new MelodyKeyboard({ state: () => s, now: () => now })
  k.open(new EventTarget())
  now += seconds
  if (!k.save(now)) k.save(now) // over a saved melody the first one only asks
  k.close(now)
}
const resolve = (s: NarrativeState) => {
  s.opus = assembleOpus(s)
  const e = new ReactionEngine({ state: s, motifs: VISIT_MOTIFS })
  return resolveConcert(s, DEFAULT_MODE_RULES[s.enums.mode], (c) => e.evaluate(c))
}
/** Every stance, the public mood and the factions pushed to one side. */
function lean(s: NarrativeState, way: 'for' | 'against') {
  s.counters[way === 'for' ? 'stance.expected' : 'stance.himself'] = 9
  s.counters.public_mood = way === 'for' ? 9 : -9
}
function playToEnd(s: NarrativeState) {
  const sink: NoteSink & { t: number } = { t: 100, now() { return this.t }, schedule: () => 1, cancel: () => {} }
  const events: CassetteEvent[] = []
  const tr = new CassetteTransport(sink, { medium: () => opusNotes(s), silenceS: () => tapeSilenceS(s), onEvent: (e) => events.push(e) })
  tr.play()
  return {
    after(seconds: number) {
      sink.t = 100 + seconds
      tr.tick()
      return events.map((e) => e.type)
    },
  }
}
const flowOf = (s: NarrativeState) => {
  const motifs = new MotifRegistry(VISIT_MOTIFS)
  return { motifs, flow: new ConcertFlow({ wiring: { resolveConcert: () => (s.outcome = resolve(s)) }, state: () => s, motifs, title: (id) => castEntry(id).title }) }
}

describe('F2 the recording', () => {
  it('a take committed with no notes is kept, with its length, and replaces an earlier melody', () => {
    const s = fresh()
    recordMelody(s, [{ pitch: 60, t: 0, dur: 1 }], 'add')
    recordNothing(s, 20)
    expect(s.opus.userMelody?.notes).toEqual([])
    expect(tapeSilenceS(s)).toBe(20)
  })

  it('the tape holds the take’s length as silence', () => {
    const s = fresh()
    recordNothing(s, 20)
    const tape = playToEnd(s)
    expect(tape.after(19.9)).toEqual(['play'])
    expect(tape.after(20.1)).toEqual(['play', 'end'])
  })
})

describe('F2 the silent concert', () => {
  for (const mode of ['easy', 'normal'] as const) {
    it(`${mode}: an empty take confirms at sum +1 and defies at 0 or below, whatever the stances say`, () => {
      const liked = fresh(mode, [2, -1])
      lean(liked, 'against')
      recordNothing(liked, 10)
      expect(resolve(liked).verdict).toBe('confirm')
      for (const rel of [[1, -1], [], [-2]]) {
        const s = fresh(mode, rel)
        lean(s, 'for')
        recordNothing(s, 10)
        expect(resolve(s).verdict, JSON.stringify(rel)).toBe('defy')
      }
    })

    it(`${mode}: never recorded is the blank-tape defeat, with motifs held and however well he is liked`, () => {
      const s = fresh(mode, [3])
      lean(s, 'for')
      const o = resolve(s)
      expect(o.verdict).toBe('defy')
      const card = endCardLines(o, null, { opus: s.opus, motifs: new MotifRegistry(VISIT_MOTIFS) })
      expect(card.empty).toBe('They came for Mozart and heard the hiss of a blank tape.')
      expect(card.tape).toBe('On the tape: nothing.')
    })
  }

  it('the stage hears silence, motifs get no line; the card names the silence as the opus', () => {
    const s = fresh('normal', [1])
    recordNothing(s, 20)
    const { flow, motifs } = flowOf(s)
    expect(flow.onPlay().map((l) => l.text)).toEqual(['Nothing comes off the tape. The hall hears its own breathing, the air plant, one chair.'])
    expect(flow.onEnd().map((l) => l.text).join(' ')).not.toMatch(/Every note/)
    const card = endCardLines(s.outcome, null, { opus: s.opus, motifs })
    expect(card.tape).toBe('On the tape: silence, 20 seconds. That was the piece.')
    expect(card.detail).toMatch(/20 seconds of nothing/)
    expect(card.empty).toBe('')
    expect(card.stats).not.toMatch(/Critics|expected/)
  })

  it('a blank tape sounds like a blank tape on the stage, not like themes', () => {
    const { flow } = flowOf(fresh('normal', [1]))
    expect(flow.onPlay().map((l) => l.text)).toEqual(['Only hiss comes off the tape. Nothing was ever recorded on it.'])
  })
})
