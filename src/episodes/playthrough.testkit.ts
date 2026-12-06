/**
 * Headless playthrough for the R2 gate (test support; not imported by the game): the real written content and the real
 * routing (`PhaseTalk`, `ThreadBook`, the engine with the thread entries, `ConcertFlow`), driven by a fixed strategy
 * through Opening → roam → Zoo → roam → Reception → roam → Concert, with no scene. The director's order is replayed
 * as the engine's stimuli (what `EpisodeWiring` would send).
 *
 * Branch register (2026-12-05): the Opening interview (`LabInterview`), the prompt points and items (`PromptPoints`),
 * meditation and the end beats run too; with `route` (the game's `routeChoice`, injected) every seam that logs a
 * branch is the one the scene uses. None of them moves a counter the outcome reads.
 */
import { THREAD_ENTRIES, THREAD_MOTIFS } from '@/narrative/content/threads'
import { ReactionEngine } from '@/narrative/engine/ReactionEngine'
import { EPISODE_ENTITY, type ChoicePresentedPayload, type Mode, type Stance, type Substrate } from '@/narrative/engine/types'
import { createState, type NarrativeState, type Outcome } from '@/narrative/store'
import type { ContentEntry } from '@/narrative/engine/ReactionEngine'
import { ConcertFlow } from './concertResolve'
import { PhaseTalk } from './phaseTalk'
import type { PersonnelId } from './personnel'
import type { QueuedLine } from './lineQueue'
import { END_BEATS } from '@/narrative/content/endBeats'
import { logRunStart } from '@/narrative/branchLog'
import { recordMelody } from '@/narrative/melody'
import { denyHandler, openingInterview, type LabInterview } from './openingInterview'
import { INTENTS } from '@/narrative/content/intents'
import { STAFF_LINES } from '@/narrative/content/staffLines'
import { OPENING_LINES, PERSONNEL } from './personnel'
import { PROMPT_POINTS, PromptPoints, type PromptId } from './dayCycle'
import { INSTRUMENTS, recordTune } from './musicRoom'
import type { ChoiceMadeStimulus } from './choiceDialog'

/**
 * The scene's dialog router (`game/choiceRouter.ts` `routeChoice`, injected: episodes must not import game, M0). Gets the
 * answer and the handlers the scene would pass; without it the testkit hands the answer to the handlers itself and
 * nothing is logged for the Opening, the prompt points, the items or meditation.
 */
export type Router = (s: ChoiceMadeStimulus, h: { interview: LabInterview; prompts: PromptPoints; state: () => NarrativeState }) => void

/** The Doctor's warnings (Q64): the wording a compliance line is asked again with. */
// Q131: her warning is in the first roam now ("stay up here").
const WARNINGS: ReadonlySet<string> = new Set([...Object.values(OPENING_LINES), ...Object.values(STAFF_LINES.Roam)].flatMap((ls) => (ls ?? []).flatMap((l) => (l.deny?.warn ? [l.deny.warn] : []))))

/** The meditation question as the scene asks it (`choiceRouter.meditateQuestion`; the router claims `meditate:`). */
const MEDITATE: ChoicePresentedPayload = { choiceId: 'meditate:', speakerId: 'Meditation', prompt: 'Sit and meditate? An hour passes.', options: [{ index: 0, text: 'Yes' }, { index: 1, text: 'No' }] }

export interface Strategy {
  /** The stance picked on every tone choice and thread stage; evasive also declines the staff's lines (second answer). */
  stance: Stance
  /** AI draw: say it aloud (the journalist's "A machine …"); otherwise every disclosure line is let pass. */
  breakDisclosure: boolean
  /** Record a melody of his own onto the tape. */
  melody: boolean
  /** Without a melody: record a take with nothing in it (silence). Else the recorder is never touched. */
  silence?: boolean
  /** Stay beside the pilot at the glass (his thread). */
  zooDwell: boolean
  /** Answer the personnel's thread stages by `stance`; false = evasive on every stage (he says little). */
  threads: boolean
  /** Branch register: a first "no" to every Opening line, prompt point and meditation, then yes. */
  hesitate?: boolean
  /** Branch register: he speaks to nobody at the Zoo (no recurring visitor heard, no glass choice). */
  shy?: boolean
  /** Without a melody: record a music-room tune onto the tape (E twice at the piano). */
  tune?: boolean
  /** Deny slice 1 (Q64): no to every Opening line, the Doctor's warning included: the game is lost in the Opening. */
  deny?: boolean
}

export interface Run {
  outcome: Outcome | null
  state: NarrativeState
  /** Lines after the tape (bow, hall, recurring visitors). */
  after: QueuedLine[]
  /** Every prompt shown, in order. */
  prompts: string[]
  /** Every choice id presented, in order (the branch register's check reads them). */
  choiceIds: string[]
  /** Deny slice 1: who disabled him (the capture beat holds the camera on her). */
  lostBy?: string
}

const STAFF = new Map<PersonnelId, string>([['director', 'b-dir'], ['technician', 'b-tech'], ['historian', 'b-his'], ['pr', 'b-pr']])
const DISCLOSURE = /Firmware's patched|Are you going to say it/

/** Every strategy in the grid (3 stances × 2⁴ switches = 48). */
export function strategies(): Strategy[] {
  const out: Strategy[] = []
  for (const stance of ['expected', 'himself', 'evasive'] as const)
    for (let bits = 0; bits < 16; bits++)
      for (const silence of bits & 2 ? [false] : [false, true]) out.push({ stance, breakDisclosure: !!(bits & 1), melody: !!(bits & 2), silence, zooDwell: !!(bits & 4), threads: !!(bits & 8) })
  return out
}

export function playthrough(mode: Mode, substrate: Substrate, st: Strategy, o: { entries?: readonly ContentEntry[]; route?: Router } = {}): Run {
  const state = logRunStart(createState({ mode, substrate }))
  const engine = new ReactionEngine({ state, motifs: THREAD_MOTIFS })
  engine.registerAll(o.entries ?? THREAD_ENTRIES)
  const shown: ChoicePresentedPayload[] = []
  const prompts: string[] = []
  const choiceIds: string[] = []
  let visitors: string[] = []
  let t = 0
  const talk = new PhaseTalk({
    present: (p) => (shown.push(p), prompts.push(p.prompt), choiceIds.push(p.choiceId)),
    bark: () => {},
    staff: () => STAFF,
    roleOf: (id) => (visitors.includes(id) ? 'visitor' : null),
    visitors: () => visitors,
    state: () => engine.state,
    motifs: engine.motifs,
    showStance: () => true, // labels only: lets the strategy pick by stance; the rules are the mode's
    now: () => (t += 100),
    rnd: () => 0,
    onDeny: denyHandler(() => engine.state, 'Roam', (id) => void (lost = id)), // Q131: her check is in the roam
  })
  const emit = (type: string, payload?: unknown, entityId = EPISODE_ENTITY) =>
    engine.emitStimulus({ type, entityId, ...(payload !== undefined ? { payload } : {}) } as unknown as Parameters<ReactionEngine['emitStimulus']>[0])

  // The game's router for everything that is not the phase's talk (StationModule's dialog `submit`).
  let open: ChoicePresentedPayload | null = null
  const ask = (p: ChoicePresentedPayload) => ((open = p), choiceIds.push(p.choiceId), prompts.push(p.prompt))
  let lost: string | undefined
  const lab = openingInterview({ present: ask, state: () => engine.state, left: () => {}, lost: (id) => void (lost = id) }) // as StationModule builds it
  const points = new PromptPoints({ present: ask, onYes: (id) => (points.setLive(points.liveIds.filter((x) => x !== id)), void (id === 'cassette' && (played = true))) }) // as `EpisodeFlow.onYes`: a yes takes the point off
  let played = false
  const said = new Set<string>()
  /** Answer the open router choice: a hesitant player says no the first time a question is put to him. */
  const route = () => {
    const p = open!
    open = null
    // A hesitant player heeds the Doctor's warning; a denying one says no to every Opening line.
    const option = p.choiceId.startsWith('lab:') && st.deny ? Math.min(1, p.options.length - 1) : st.hesitate && p.options.length > 1 && !said.has(p.prompt) && !WARNINGS.has(p.prompt) ? 1 : 0
    said.add(p.prompt)
    const s = { type: 'choice_made', entityId: p.speakerId, payload: { choiceId: p.choiceId, option } } as ChoiceMadeStimulus
    if (o.route) o.route(s, { interview: lab, prompts: points, state: () => engine.state })
    else void (lab.answer(p.choiceId, option) || points.answer(p.choiceId, option))
  }
  /** E at a prompt point until it has said yes (a note on it is read first). */
  const press = (id: PromptId) => {
    const q = PROMPT_POINTS[id]
    for (let k = 0; k < 4 && points.liveIds.includes(id); k++) {
      points.update({ x: q.x, y: q.y, z: q.z })
      if (!points.trigger()) return
      route()
    }
  }
  const meditate = () => {
    for (let k = 0; k < 2; k++) {
      ask({ ...MEDITATE })
      const yes = !st.hesitate || said.has(open!.prompt)
      route()
      if (yes) return
    }
  }
  const sleep = () => (points.setLive(['bed']), press('bed'))

  /** Answer what is shown last, by the strategy. */
  const answer = () => {
    const p = shown[shown.length - 1]
    let i = 0
    if (p.choiceId.startsWith('tone:')) {
      const machine = p.options.findIndex((x) => /machine/i.test(x.text))
      const stance = p.choiceId.startsWith('tone:thread:') && !st.threads ? 'evasive' : st.stance
      if (st.breakDisclosure && machine >= 0) i = machine
      else i = Math.max(0, p.options.findIndex((x, k) => x.stance === stance && k !== machine))
    } else if (DISCLOSURE.test(p.prompt)) i = st.breakDisclosure ? 0 : 1
    else if (WARNINGS.has(p.prompt)) i = st.deny ? 1 : 0 // only the denying run refuses her warning
    else if (st.stance === 'evasive' || st.deny) i = 1 // an evasive player says no to the staff too (no tape from the archive); Q131: a denying one too
    talk.answer(p.choiceId, Math.min(i, p.options.length - 1))
  }
  /** Approach a body until it has nothing left to ask. */
  const talkTo = (id: string) => {
    for (let k = 0; k < 10 && talk.hasDialog(id); k++) {
      const n = shown.length
      if (!talk.approach(id) || shown.length === n) return
      // A line the answer puts at once (her warning, Q64) is answered too.
      for (let j = 0; j < 3 && !lost; j++) {
        const m = shown.length
        answer()
        if (shown.length === m) break
      }
      if (lost) return
    }
  }
  const roam = (after: 'Opening' | 'Zoo' | 'Reception') => {
    visitors = []
    talk.breakStarted(after)
    for (const id of STAFF.values()) if (!lost) talkTo(id)
  }
  const visit = (type: 'zoo' | 'reception', index: number, body: () => void) => {
    emit('visit_started', { type, index })
    body()
    emit('visit_ended', { type, index })
  }

  emit('visit_started', { type: 'opening', index: 0 })
  // The Opening (episodeFlow, Q131): the intent table's rows, the Doctor's greeting; its end waits for her.
  const labStaff = (Object.keys(INTENTS.Opening) as PersonnelId[]).map((id) => ({ npcId: STAFF.get(id)!, who: id, ...(id === 'director' ? { endNeeds: true as const } : {}), speaker: PERSONNEL[id].title, lines: OPENING_LINES[id] ?? [] }))
  lab.begin(labStaff, STAFF.get('director'))
  for (let k = 0; k < 40 && !lab.done; k++) {
    if (!open && !labStaff.some((s) => lab.approach(s.npcId))) break
    route()
  }
  if (lost) return { outcome: engine.state.outcome, state: engine.state, after: [], prompts, choiceIds, lostBy: lost } // Q65: the end card at once
  emit('visit_ended', { type: 'opening', index: 0 })
  roam('Opening')
  if (lost) return { outcome: engine.state.outcome, state: engine.state, after: [], prompts, choiceIds, lostBy: lost } // Q131: her check in the first roam
  meditate()
  sleep()
  visit('zoo', 1, () => {
    talk.episodeStarted('Zoo')
    visitors = ['z1', 'z2', 'z3', 'z4']
    if (!st.shy) for (const id of visitors) talkTo(id)
    if (st.zooDwell && !st.shy) emit('dwell', { seconds: 12 }, 'pilot')
    for (let k = 0; k < 5; k++) engine.tick(0.1) // sequences run on the engine's tick (the scene ticks it every frame)
    if (!st.shy && points.items.inspect('coin')) route() // a drop found on the floor (`EpisodeFlow` onFound)
    points.setLive(['zoo-button'])
    press('zoo-button')
  })
  roam('Zoo')
  sleep()
  visit('reception', 2, () => {
    talk.episodeStarted('Reception')
    visitors = ['g1', 'g2', 'g3', 'g4', 'g5', 'g6']
    for (const id of [...visitors, ...STAFF.values()]) talkTo(id)
    points.setLive(['bed', 'dismiss'])
    press('dismiss')
    press('bed') // sleep ends the Reception
  })
  roam('Reception')
  sleep()
  emit('concert_started', { index: 3 })
  talk.episodeStarted('Concert')
  visitors = ['c1', 'c2']
  talkTo(STAFF.get('pr')!)
  if (st.melody) recordMelody(engine.state, [{ pitch: 60, t: 0, dur: 0.5 }], 'add')
  else if (st.tune) recordTune(engine.state, INSTRUMENTS[0].id, INSTRUMENTS[0].tunes[0])
  else if (st.silence) recordMelody(engine.state, [], 'add', { takeS: 10 })
  points.setLive(['cassette'])
  press('cassette')
  const flow = new ConcertFlow({
    wiring: { resolveConcert: () => (emit('concert_resolve', { index: 3 }), engine.state.outcome) },
    state: () => engine.state,
    motifs: engine.motifs,
    title: (id) => id,
  })
  if (played) flow.onPlay()
  const after = flow.onEnd()
  for (const beat of END_BEATS) (talk.ask(beat), answer()) // after the hall (`ConcertFlowGame.askBeats`)
  return { outcome: engine.state.outcome, state: engine.state, after, prompts, choiceIds }
}
