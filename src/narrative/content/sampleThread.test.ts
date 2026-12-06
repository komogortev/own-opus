/**
 * Headless slice: Opening → Resident → Zoo → Resident → Reception → Resident → Concert, driven by the
 * scheduler and the PLACEHOLDER sample pack, to a declared outcome. Plays the EpisodeDirector's part
 * (visit_started/ended, concert_started, concert_resolve) and the pawns' part (proximity, dwell) by hand.
 */
import { describe, expect, it } from 'vitest'
import { ReactionEngine } from '../engine/ReactionEngine'
import { EPISODE_ENTITY, NARRATIVE_EVENTS, type ChoicePresentedPayload, type Mode, type Stance } from '../engine/types'
import { nextEpisode, requestConcert } from '../modes'
import { recordMelody } from '../melody'
import { createState, load, save, type NarrativeState, type Outcome } from '../store'
import { SAMPLE_CHOICES, SAMPLE_ENTRIES, SAMPLE_MOTIFS, SAMPLE_NPCS as N } from './samplePack'

interface Script {
  /** stance picked at each choice, by choice id */
  answers: Record<string, Stance>
  /** save + load onto a fresh engine after this many episodes */
  reloadAfter?: number
}

function newEngine(state: NarrativeState) {
  const e = new ReactionEngine({ state, motifs: SAMPLE_MOTIFS })
  e.registerAll(SAMPLE_ENTRIES)
  return e
}

function play(mode: Mode, script: Script) {
  let e = newEngine(createState({ mode, substrate: 'ai' }))
  const episodes: string[] = []
  const presented: ChoicePresentedPayload[] = []
  const wire = (eng: ReactionEngine) => eng.on(NARRATIVE_EVENTS.CHOICE_PRESENTED, p => {
    const c = p as ChoicePresentedPayload
    presented.push(c)
    const stance = script.answers[c.choiceId]
    const option = (SAMPLE_ENTRIES.find(x => x.entry.reaction.kind === 'choice' && x.entry.reaction.id === c.choiceId)!
      .entry.reaction as { options: { stance: Stance }[] }).options.findIndex(o => o.stance === stance)
    pendingAnswer = { choiceId: c.choiceId, option, speaker: c.speakerId }
  })
  let pendingAnswer: { choiceId: string; option: number; speaker: string } | null = null
  wire(e)
  const answer = () => {
    if (!pendingAnswer) return
    const a = pendingAnswer
    pendingAnswer = null
    e.emitStimulus({ type: 'choice_made', entityId: a.speaker, payload: { choiceId: a.choiceId, option: a.option } })
  }
  const settle = () => { for (let i = 0; i < 10; i++) e.tick(0.1) }   // run sequences out
  const near = (npcId: string, seconds = 0) => {
    e.emitStimulus({ type: 'proximity_enter', entityId: npcId, sourceId: 'player' })
    settle()
    if (seconds) e.emitStimulus({ type: 'dwell', entityId: npcId, payload: { seconds } })
    settle()
    answer()
    settle()
    e.emitStimulus({ type: 'proximity_exit', entityId: npcId, sourceId: 'player' })
  }

  let residents = 0
  for (let ep = nextEpisode(e.state, e.rules); ep; ep = nextEpisode(e.state, e.rules)) {
    episodes.push(ep.kind)
    e.emitStimulus({ type: 'visit_started', entityId: EPISODE_ENTITY, payload: { type: ep.kind, index: ep.index } })
    settle()
    switch (ep.kind) {
      case 'resident':
        residents++
        if (residents === 1) near(N.archivist)
        if (residents === 2) near(N.handler)
        if (residents === 3) {
          near(N.archivist)
          e.emitStimulus({ type: 'played_for', entityId: N.handler, payload: { motifId: 'ph.lived.port-view' } })
          recordMelody(e.state, [{ pitch: 60, t: 0, dur: 0.5 }, { pitch: 64, t: 0.5, dur: 0.5 }], 'add')
          requestConcert(e.state)   // open-ended (easy) needs the ask; countdown ignores it
        }
        break
      case 'zoo': near(N.pilot, 25); break
      case 'reception': near(N.critic); break
      case 'concert':
        e.emitStimulus({ type: 'concert_started', entityId: EPISODE_ENTITY, payload: { index: ep.index } })
        settle()
        // N1: the verdict resolves at the tape's end.
        e.emitStimulus({ type: 'concert_resolve', entityId: EPISODE_ENTITY, payload: { index: ep.index } })
        settle()
        break
    }
    e.emitStimulus({ type: 'visit_ended', entityId: EPISODE_ENTITY, payload: { type: ep.kind, index: ep.index } })
    if (script.reloadAfter === episodes.length) {
      e = newEngine(load(save(e.state)))
      wire(e)
    }
    if (episodes.length > 20) throw new Error('slice did not end')
  }
  return { episodes, state: e.state, outcome: e.state.outcome as Outcome, presented }
}

const AS_EXPECTED: Script = { answers: { [SAMPLE_CHOICES.handlerP1]: 'expected', [SAMPLE_CHOICES.criticP2]: 'expected' } }
const AS_HIMSELF: Script = { answers: { [SAMPLE_CHOICES.handlerP1]: 'himself', [SAMPLE_CHOICES.criticP2]: 'himself' } }

describe('sample thread, headless (placeholder content)', () => {
  it('normal: runs the slice sequence and the thread to a declared outcome', () => {
    const r = play('normal', AS_EXPECTED)
    expect(r.episodes).toEqual(['opening', 'resident', 'zoo', 'resident', 'reception', 'resident', 'concert'])
    expect(r.state.flags.intro_done).toBe(true)
    expect(r.state.flags['view.obs-deck']).toBe(true)
    expect(r.state.npcs[N.archivist].threadStage).toBe(2)
    expect(r.state.npcs[N.pilot].threadStage).toBe(1)
    expect(r.state.motifs).toEqual(['ph.record.overture', 'ph.lived.port-view'])
    expect(r.state.opus).toMatchObject({ motifIds: ['ph.record.overture', 'ph.lived.port-view'], userMelody: { mode: 'add' } })
    expect(r.outcome).toMatchObject({ rule: 'threshold', verdict: 'confirm', score: 2, screen: 'confirm:hidden' })
  })

  it('normal: the outcome reads play — the as-himself path defies (known positive for the check above)', () => {
    const r = play('normal', AS_HIMSELF)
    expect(r.state.motifs).toContain('ph.lived.critic-talk')
    expect(r.outcome).toMatchObject({ verdict: 'defy', score: -2 })
  })

  it('normal shows no stance labels; easy shows them on the same choices', () => {
    const normal = play('normal', AS_EXPECTED).presented
    const easy = play('easy', AS_EXPECTED).presented
    expect(normal.map(p => p.choiceId)).toEqual([SAMPLE_CHOICES.handlerP1, SAMPLE_CHOICES.criticP2])
    expect(normal.flatMap(p => p.options).every(o => o.stance === undefined)).toBe(true)
    expect(easy.flatMap(p => p.options).every(o => o.stance !== undefined)).toBe(true)
  })

  it('easy: open-ended stream, concert on request, faction vote with the split visible', () => {
    const r = play('easy', AS_HIMSELF)
    expect(r.episodes).toEqual(['opening', 'resident', 'zoo', 'resident', 'reception', 'resident', 'concert'])
    // critics: 2 lived motifs → yes; listeners: mood 1 − 2 = −1 → no; lab: 0 − 2 → no
    expect(r.outcome.factions!.map(f => f.confirms)).toEqual([true, false, false])
    expect(r.outcome).toMatchObject({ rule: 'faction_vote', verdict: 'defy' })
    expect(play('easy', AS_EXPECTED).outcome).toMatchObject({ verdict: 'confirm' })
  })

  it('the event log is the path: choices, motifs, stages, view, play, melody, concert, in order', () => {
    const { state } = play('normal', AS_HIMSELF)
    const kinds = state.log.map(l => l.kind).filter(k => k !== 'visit' && k !== 'visit_end')
    expect(kinds).toEqual([
      'motif', 'stage',                   // archivist stage 1 (resident 1)
      'motif', 'view', 'stage',           // pilot at the zoo
      'choice',                           // handler P1
      'choice', 'motif',                  // critic P2, as himself → lived motif
      'stage',                            // archivist stage 2 (resident 3)
      'play', 'melody', 'branch',         // + the register's B14:melody
      'concert',
    ])
    expect(state.log.every((l, i) => l.seq === i)).toBe(true)
  })

  it('save/load between every episode gives the same outcome and the same log', () => {
    const straight = play('normal', AS_HIMSELF)
    for (let k = 1; k <= 6; k++) {
      const reloaded = play('normal', { ...AS_HIMSELF, reloadAfter: k })
      expect(reloaded.outcome).toEqual(straight.outcome)
      expect(reloaded.state.log).toEqual(straight.state.log)
    }
  })
})
