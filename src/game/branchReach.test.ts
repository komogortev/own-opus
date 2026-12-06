/**
 * Branch register gate (owner 2026-12-05: "track all the scenario branches"): every resolution of every built row of
 * `content/branches.ts` is reached by at least one scripted run, and every choice presented in those runs is claimed by
 * a row. Runs the real content and routing headlessly (`episodes/playthrough.testkit.ts`, with the game's `routeChoice` injected): the outcome matrix's strategy grid
 * plus one hesitant, shy run that records a music-room tune, and one that says no to every Opening line (Q64).
 *
 * Known positives (R2), seen red before the first real run and kept: a planted resolution no seam writes is reported
 * missing; a choice no row claims is reported; a row whose seam is not wired (B10 without its glass choice) goes missing.
 */
import { describe, expect, it } from 'vitest'
import { BRANCHES, resolutionKeys, type Branch, type BranchKey } from '@/narrative/content/branches'
import { branchesTaken, logOpeningLeft, unregisteredChoice } from '@/narrative/branchLog'
import { createState } from '@/narrative/store'
import { LabInterview } from '@/episodes/labInterview'
import type { ChoiceMadeStimulus } from '@/episodes/choiceDialog'
import type { Mode, Substrate } from '@/narrative/engine/types'
import { playthrough, strategies, type Router, type Run, type Strategy } from '@/episodes/playthrough.testkit'
import { meditateQuestion, routeChoice } from './choiceRouter'
import { StoryLog } from './storyLog'

/** The branch gate's extra runs: what the outcome grid never does (a first no, a silent Zoo, a tune on the tape). */
const EXTRAS: Strategy[] = [
  { stance: 'expected', breakDisclosure: false, melody: false, tune: true, zooDwell: false, threads: true, hesitate: true, shy: true },
  // Deny slice 1 (Q64): no to every Opening line: B21 warned, then disabled.
  { stance: 'expected', breakDisclosure: false, melody: true, zooDwell: false, threads: true, deny: true },
]

const MODES: Mode[] = ['easy', 'normal']
const DRAWS: Substrate[] = ['clone', 'ai']

/** The scene's router, as StationModule's dialog `submit` calls it (the meditation question is the router's own). */
const route: Router = (s, h) => void routeChoice(s, { meditate: () => 'an hour later', story: new StoryLog(), ...h })

const choice = (choiceId: string, option = 0) => ({ type: 'choice_made', entityId: 'x', payload: { choiceId, option } }) as unknown as ChoiceMadeStimulus

let cache: Run[] | undefined
function runs(): Run[] {
  cache ??= MODES.flatMap((mode) => DRAWS.flatMap((substrate) => [...strategies(), ...EXTRAS].map((st) => playthrough(mode, substrate, st, { route }))))
  return cache
}

const built = (rows: readonly Branch[] = BRANCHES) => rows.filter((b) => b.status === 'built')

/** Resolutions of `rows` that no run took. */
function missing(rows: readonly Branch[], taken: ReadonlySet<string> = reached()): string[] {
  return resolutionKeys(built(rows)).filter((k) => !taken.has(k))
}
function reached(from: readonly Run[] = runs()): Set<string> {
  return new Set(from.flatMap((r) => branchesTaken(r.state.log)))
}

describe('branch register: every resolution reachable through play', () => {
  it('the register is well formed: unique ids, every row resolves, declared rows are the deny slice', () => {
    const ids = BRANCHES.map((b) => b.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const b of BRANCHES) {
      expect(b.resolutions.length, b.id).toBeGreaterThan(0)
      expect(new Set(b.resolutions.map((r) => r.id)).size, b.id).toBe(b.resolutions.length)
    }
    // Deny slice 1 (2026-12-05) built B21, the one declared row; a new declared row shows here until it is built.
    expect((BRANCHES as readonly Branch[]).filter((b) => b.status === 'declared').map((b) => b.id)).toEqual([])
  })

  it('every resolution of every built row is reached by at least one scripted run', () => {
    const keys = resolutionKeys(built())
    const got = reached()
    const hit = keys.filter((k) => got.has(k))
    // Rows exercised / reached, measured (reported in the session's hand-over).
    console.log(`[branch gate] runs ${runs().length}; rows ${built().length} built + ${BRANCHES.length - built().length} declared; resolutions reached ${hit.length} / ${keys.length}`)
    expect(missing(BRANCHES)).toEqual([])
  })

  it('KNOWN POSITIVE (types): a key the register does not hold does not compile', () => {
    // @ts-expect-error a typo of B7:no-dwell; the stance rows keep literal ids, so BranchKey has no `B7:${string}` hole
    const typo: BranchKey = 'B7:no-dwel'
    expect(resolutionKeys()).not.toContain(typo)
  })

  it('B3:leave is logged when the Doctor’s return (rebind) ends the Opening, not only on an answer (review 2026-12-05 finding 1)', () => {
    const st = createState({ mode: 'normal', substrate: 'clone' })
    const lines = [{ text: 'a' }, { text: 'b' }, { text: 'c' }]
    const lab = new LabInterview({ present: () => {}, onComplete: () => logOpeningLeft(st) })
    lab.begin([{ npcId: 'b-dir', who: 'director', endNeeds: true, speaker: 'Doctor', lines }, { npcId: 'b-his', who: 'historian', speaker: 'Historian', lines }])
    const say = (who: string) => routeChoice(choice(`lab:${who}`), { meditate: () => '', story: new StoryLog(), interview: lab, state: () => st })
    const yes = (id: string, who: string) => (lab.approach(id), say(who))
    yes('b-his', 'historian')
    yes('b-his', 'historian')
    expect(lab.approach('b-his')).toBe(true) // the third question is out
    lab.rebind((who) => (who === 'director' ? undefined : 'b-his')) // a shift change takes the Doctor off board
    say('historian') // the third yes: the end waits for her
    expect(branchesTaken(st.log)).not.toContain('B3:leave')
    lab.rebind((who) => (who === 'director' ? 'b-dir' : 'b-his')) // she is back: the Opening ends here, not on an answer
    expect(branchesTaken(st.log).filter((k) => k === 'B3:leave')).toEqual(['B3:leave'])
  })

  it('no run logs a key the register does not hold', () => {
    const all = new Set(resolutionKeys())
    expect([...reached()].filter((k) => !all.has(k))).toEqual([])
  })

  it('the testkit asks meditation as the scene does', () => {
    const { choiceId, prompt } = meditateQuestion()
    expect(runs().some((r) => r.choiceIds.includes(choiceId) && r.prompts.includes(prompt))).toBe(true)
  })

  it('every choice presented in play is claimed by a row', () => {
    const ids = new Set(runs().flatMap((r) => r.choiceIds))
    expect(ids.size).toBeGreaterThan(20)
    expect([...ids].map((id) => unregisteredChoice(id)).filter(Boolean)).toEqual([])
  })

  it('KNOWN POSITIVE (kept plant): a resolution no seam writes is reported missing', () => {
    const planted: Branch = { id: 'B99', title: 'planted', episode: '-', trigger: '-', status: 'built', code: [], resolutions: [{ id: 'never', kind: 'action', takes: '-', writes: '-' }] }
    expect(missing([...BRANCHES, planted])).toEqual(['B99:never'])
  })

  it('KNOWN POSITIVE: a choice no row claims is reported, and so are a row\'s choices once the row is gone', () => {
    expect(unregisteredChoice('tone:nowhere:1')).toMatch(/no branch claims it/)
    const without = BRANCHES.filter((b) => b.id !== 'B9')
    expect(unregisteredChoice('tone:reception:critic', without)).toMatch(/tone:reception:critic/)
  })

  it('KNOWN POSITIVE: runs that never take a resolution leave it missing (no glass choice → B10 red)', () => {
    const quiet = runs().filter((r) => !r.choiceIds.includes('tone:zoo:glass'))
    expect(quiet.length).toBeGreaterThan(0)
    expect(missing(BRANCHES.filter((b) => b.id === 'B10'), reached(quiet))).toEqual(['B10:expected', 'B10:himself', 'B10:evasive'])
  })
})
