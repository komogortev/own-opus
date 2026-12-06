import { describe, expect, it } from 'vitest'
import { RECEPTION_CHOICES } from '@/narrative/content/visitContent'
import type { ChoicePresentedPayload } from '@/narrative/engine/types'
import { MotifRegistry, type MotifDef } from '@/narrative/motifs'
import { createState } from '@/narrative/store'
import { formatMotifGrant, MOTIF_SPEAKER, motifToaster } from './motifToast'
import { PhaseTalk } from './phaseTalk'
import type { PersonnelId } from './personnel'

const DEFS: MotifDef[] = [
  { id: 'rc.lived.window', source: 'lived', tags: ['outside'], title: 'The window helps' },
  { id: 'rc.record.requiem', source: 'record', tags: [], title: 'The unfinished requiem' },
  { id: 'x.own.take', source: 'own', tags: [], title: 'A take of his own' },
  { id: 'ph.lived.port-view', source: 'lived', tags: ['outside'], title: 'placeholder' },
]

describe('N1.5 motif toast: formatMotifGrant', () => {
  it('names the motif, its source and its tags', () => {
    expect(formatMotifGrant(DEFS[0])).toBe('“The window helps” — lived, outside')
    expect(formatMotifGrant(DEFS[1])).toBe('“The unfinished requiem” — record')
    expect(formatMotifGrant(DEFS[2])).toBe('“A take of his own” — own')
  })
})

describe('N1.5 motif toast: the toaster', () => {
  it('shows each motif once, as speaker Motif; never a placeholder (ph.) or an unknown id', () => {
    const shown: [string, string][] = []
    const toast = motifToaster(new MotifRegistry(DEFS), (s, t) => shown.push([s, t]))
    toast('rc.lived.window')
    toast('rc.lived.window')
    toast('ph.lived.port-view')
    toast('nope')
    expect(shown).toEqual([[MOTIF_SPEAKER, '“The window helps” — lived, outside']])
  })
})

describe('N1.5 PhaseTalk onMotif', () => {
  const STAFF = new Map<PersonnelId, string>([['director', 'b-dir'], ['technician', 'b-tech'], ['historian', 'b-his'], ['pr', 'b-pr']])
  function setup() {
    const shown: ChoicePresentedPayload[] = []
    const granted: string[] = []
    const state = createState({ mode: 'normal' })
    let t = 0
    const talk = new PhaseTalk({
      present: (p) => shown.push(p),
      bark: () => {},
      staff: () => STAFF,
      roleOf: () => null,
      visitors: () => ['v1', 'v2'],
      state: () => state,
      motifs: new MotifRegistry(),
      showStance: () => false,
      now: () => (t += 100),
      rnd: () => 0,
      onMotif: (id) => granted.push(id),
    })
    return { talk, shown, granted, state }
  }

  it('fires once per tone grant; a reply whose motif is already held fires nothing (planted: fire on a repeat → red)', () => {
    const { talk, shown, granted, state } = setup()
    const himself = RECEPTION_CHOICES[0].options.findIndex((o) => o.stance === 'himself')
    const id = RECEPTION_CHOICES[0].options[himself].grants!
    talk.episodeStarted('Reception')
    talk.approach('v1')
    talk.answer(shown[shown.length - 1].choiceId, himself)
    expect(granted).toEqual([id])
    // A second Reception run (new episode): the motif is held already, so the same reply grants nothing new.
    talk.episodeStarted('Reception')
    talk.approach('v1')
    talk.answer(shown[shown.length - 1].choiceId, himself)
    expect(state.motifs.filter((m) => m === id)).toHaveLength(1)
    expect(granted).toEqual([id])
  })

  it('fires once for a staff line\'s grant (the archive voice), never on "Leave it"', () => {
    const play = (pick: 0 | 1) => {
      const s = setup()
      s.talk.breakStarted('Opening')
      // Staff lines only: the historian's thread stage (N4) ends the walk unanswered.
      for (let i = 0; i < 8; i++) if (s.talk.approach('b-his') && !s.shown[s.shown.length - 1].choiceId.startsWith('tone:thread:')) { const n = s.shown.length; s.talk.answer(s.shown[n - 1].choiceId, pick); if (s.shown.length > n) s.talk.answer(s.shown[s.shown.length - 1].choiceId, 0) } // N10: a reply put at once is acknowledged
      return s.granted
    }
    expect(play(0)).toEqual(['ar.lived.poet-voice'])
    expect(play(1)).toEqual([])
  })
})
