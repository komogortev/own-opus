import { describe, expect, it } from 'vitest'
import { castEntry } from '@/characters/cast'
import { INNER_VOICE, MAKERS_BOW, RECOGNITION_LINES } from '@/narrative/content/playbackContent'
import { BLANK_STAGE_LINE, CONCERT_REACTIONS, SILENT_STAGE_LINE, VISIT_MOTIFS } from '@/narrative/content/visitContent'
import { assembleOpus, resolveConcert } from '@/narrative/concert'
import { DEFAULT_MODE_RULES } from '@/narrative/modes'
import { MotifRegistry } from '@/narrative/motifs'
import { createState, type NarrativeState, type Outcome } from '@/narrative/store'
import { BOW_CUE, ConcertFlow, TAPE_LINE_MS, hallLines } from './concertResolve'

const title = (id: Parameters<typeof castEntry>[0]) => castEntry(id).title

function rig(build: (s: NarrativeState) => void = () => {}) {
  const state = createState({ mode: 'normal', substrate: 'clone' })
  build(state)
  const motifs = new MotifRegistry(VISIT_MOTIFS)
  const journal: string[] = []
  const wiring = {
    resolveConcert: (): Outcome | null => {
      journal.push('resolve')
      if (!state.outcome) {
        state.opus = assembleOpus(state)
        state.outcome = resolveConcert(state, DEFAULT_MODE_RULES.normal, () => false)
      }
      return state.outcome
    },
  }
  const flow = new ConcertFlow({ wiring, state: () => state, motifs, title })
  return { state, flow, journal }
}

describe('N1.5 the concert line order (describe → inner → resolve → bow → hall)', () => {
  it('a confirming tape: the opus described once, his recognition, then the verdict, the bow and the hall', () => {
    const { flow, journal, state } = rig((s) => (s.motifs.push('rc.record.requiem'), (s.opus.userMelody = { notes: [{ pitch: 60, t: 0, dur: 0.5 }], mode: 'add' })))
    const lines = flow.onPlay()
    expect(lines[0].speaker).toBe(INNER_VOICE)
    expect(lines[0].text).toMatch(/Themes the hall knows/)
    // Scene pass (T-A): his lines stay up through the tape.
    expect(lines[1]).toEqual({ speaker: INNER_VOICE, text: RECOGNITION_LINES['rc.record.requiem'], ms: TAPE_LINE_MS })
    expect(flow.onPlay()).toEqual([]) // resuming the tape says nothing again
    expect(state.outcome).toBeNull()
    expect(journal).toEqual([])

    const end = flow.onEnd()
    expect(journal).toEqual(['resolve'])
    expect(state.outcome?.verdict).toBe('confirm')
    const bow = MAKERS_BOW.filter((l) => !l.dependsOn && !l.disclosure).map((l) => l.text)
    const hall = CONCERT_REACTIONS.confirm.map((l) => l.text)
    expect(end.map((l) => l.text)).toEqual([...bow, ...hall])
    expect(end[end.length - 1].speaker).toBe(title(CONCERT_REACTIONS.confirm[2].speaker))
    // Scene pass (S-A): the stage direction alone carries the bow cue (the scene acts it); the outcome is kept.
    expect(end.filter((l) => l.cue === BOW_CUE).map((l) => l.text)).toEqual([MAKERS_BOW[0].text])
    expect(flow.outcome).toBe(state.outcome)
    expect(flow.onEnd()).toEqual([]) // once
  })

  it('a silent recording, nobody on his side: the silence line, no bow, only the defy lines (planted: bow before resolve → no bow on confirm → red above)', () => {
    const { flow, state } = rig((s) => (s.opus.userMelody = { notes: [], mode: 'add', silenceS: 10 }))
    expect(flow.onPlay()[0].text).toBe(SILENT_STAGE_LINE)
    const end = flow.onEnd()
    expect(state.outcome).toMatchObject({ verdict: 'defy', silent: true })
    expect(end.map((l) => l.text)).toEqual(CONCERT_REACTIONS.defy.map((l) => l.text))
  })

  it('a tape never recorded on, motifs held: the blank-tape description, no recognition, no bow, only the defy lines (D1-A)', () => {
    const { flow, state } = rig((s) => s.motifs.push('rc.record.requiem'))
    expect(flow.onPlay().map((l) => l.text)).toEqual([BLANK_STAGE_LINE])
    const end = flow.onEnd()
    expect(state.outcome).toMatchObject({ verdict: 'defy', empty: true })
    expect(end.filter((l) => l.cue === BOW_CUE)).toEqual([])
    expect(end.map((l) => l.text)).toEqual(CONCERT_REACTIONS.defy.map((l) => l.text))
  })

  it('hallLines: a defy outcome gets the defy lines; null gets none', () => {
    const defied = { verdict: 'defy', silent: true } as Outcome
    expect(hallLines(defied, title).map((l) => l.text)).toEqual(CONCERT_REACTIONS.defy.map((l) => l.text))
    expect(hallLines(null, title)).toEqual([])
  })
})
