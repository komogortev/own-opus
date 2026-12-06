/**
 * Narrative release N2 (docs/specs/narrative-release.md): the two AI-draw disclosure channels, the public's reaction to
 * a break, night lines, the second roam set, and the mood written content moves.
 */
import { describe, expect, it } from 'vitest'
import { BARKS, HINTS_THIRD, STAFF_LINES, type Line } from '@/narrative/content/staffLines'
import { ARCHIVE_VOICE } from '@/narrative/content/playbackContent'
import { CONCERT_CHOICE, RECEPTION_CHOICES } from '@/narrative/content/visitContent'
import type { ChoicePresentedPayload, Substrate } from '@/narrative/engine/types'
import { MotifRegistry } from '@/narrative/motifs'
import { COUNTERS, createState, FLAGS } from '@/narrative/store'
import { PhaseTalk, type PhaseTalkOptions } from './phaseTalk'
import { overnight, phaseForClock, type PersonnelId } from './personnel'

const STAFF = new Map<PersonnelId, string>([['director', 'b-dir'], ['technician', 'b-tech'], ['historian', 'b-his'], ['pr', 'b-pr']])
const GUESTS = ['v1', 'v2', 'v3', 'v4', 'v5']
/** Station minutes at `h`:00 on `day`. */
const at = (day: number, h: number) => (day - 1) * 1440 + h * 60

function setup(substrate: Substrate = 'ai', o: Partial<PhaseTalkOptions> = {}) {
  const shown: ChoicePresentedPayload[] = []
  const barks: string[] = []
  let t = 0
  const state = createState({ mode: 'normal', substrate })
  const talk = new PhaseTalk({
    present: (p) => shown.push(p),
    bark: (_s, text) => barks.push(text),
    staff: () => STAFF,
    roleOf: (id) => (GUESTS.includes(id) ? 'visitor' : id === 'b-g1' ? 'guard' : null),
    visitors: () => GUESTS,
    state: () => state,
    motifs: new MotifRegistry(),
    showStance: () => false,
    now: () => (t += 100),
    rnd: () => 0.999,
    ...o,
  })
  /**
   * Walk up to one body until it has no staff line left to ask; `pick(prompt, options)` answers. Returns the prompts.
   * A thread stage (N4, `tone:thread:`) ends the walk, answered evasive and not counted as heard: these tests are
   * about the staff lines.
   */
  const talkTo = (id: string, pick: (p: ChoicePresentedPayload) => number = () => 0) => {
    const heard: string[] = []
    for (let i = 0; i < 8 && talk.hasDialog(id); i++) {
      talk.approach(id)
      const p = shown[shown.length - 1]
      if (p.choiceId.startsWith('tone:thread:')) return talk.answer(p.choiceId, 2), heard
      heard.push(p.prompt)
      talk.answer(p.choiceId, pick(p))
    }
    return heard
  }
  const talkToStaff = () => [...STAFF.values()].flatMap((id) => talkTo(id))
  return { talk, shown, barks, state, talkTo, talkToStaff }
}

const SLIP = /Firmware's patched/
const RULE = /One rule tonight/
const broken = (s: ReturnType<typeof setup>) => s.state.flags[FLAGS.disclosureBroken] === true
const optionIndex = (p: ChoicePresentedPayload, re: RegExp) => p.options.findIndex((x) => re.test(x.text))

describe('disclosure channel: the technician\'s slip', () => {
  it('"Firmware?" with guests present breaks disclosure on the AI draw', () => {
    const s = setup('ai')
    s.talk.episodeStarted('Reception')
    expect(s.talkTo('b-tech').some((h) => SLIP.test(h))).toBe(true)
    expect(broken(s)).toBe(true)
  })
  it('the second answer lets it pass', () => {
    const s = setup('ai')
    s.talk.episodeStarted('Reception')
    expect(s.talkTo('b-tech', () => 1).some((h) => SLIP.test(h))).toBe(true)
    expect(broken(s)).toBe(false)
  })
  it('with no guest to overhear it, nothing breaks', () => {
    const s = setup('ai', { visitors: () => [] })
    s.talk.episodeStarted('Reception')
    expect(s.talkTo('b-tech').some((h) => SLIP.test(h))).toBe(true)
    expect(broken(s)).toBe(false)
  })
  it('the clone never hears it', () => {
    const s = setup('clone')
    s.talk.episodeStarted('Reception')
    expect(s.talkToStaff().some((h) => SLIP.test(h))).toBe(false)
    expect(broken(s)).toBe(false)
  })
})

describe('disclosure channel: his own admission (the PR\'s rule)', () => {
  const prWalk = (first: number, second: number) => {
    const s = setup('ai')
    s.talk.episodeStarted('Reception')
    const heard = s.talkTo('b-pr', (p) => (RULE.test(p.prompt) ? first : /Are you going to say it/.test(p.prompt) ? second : 0))
    return { ...s, heard }
  }
  it('"And if I say otherwise?" brings the follow-up; saying it aloud breaks disclosure', () => {
    const s = prWalk(1, 0)
    const i = s.heard.findIndex((h) => RULE.test(h))
    expect(i).toBeGreaterThanOrEqual(0)
    expect(s.heard[i + 1]).toMatch(/Are you going to say it/)
    expect(broken(s)).toBe(true)
  })
  it('backing down at the follow-up keeps it hidden', () => {
    const s = prWalk(1, 1)
    expect(s.heard.some((h) => /Are you going to say it/.test(h))).toBe(true)
    expect(broken(s)).toBe(false)
  })
  it('"Clear" ends it: no follow-up, nothing broken', () => {
    const s = prWalk(0, 0)
    expect(s.heard.some((h) => RULE.test(h))).toBe(true)
    expect(s.heard.some((h) => /Are you going to say it/.test(h))).toBe(false)
    expect(broken(s)).toBe(false)
  })
  it('the follow-up is not left behind in the content for the next Reception', () => {
    const before = STAFF_LINES.Reception.pr!.length
    prWalk(1, 0)
    expect(STAFF_LINES.Reception.pr).toHaveLength(before)
  })
  it('the clone never hears the rule', () => {
    const s = setup('clone')
    s.talk.episodeStarted('Reception')
    expect(s.talkTo('b-pr', () => 1).some((h) => RULE.test(h) || /Are you going to say it/.test(h))).toBe(false)
    expect(broken(s)).toBe(false)
  })
})

describe('disclosure channel: the journalist (gate lifted)', () => {
  const ask = (substrate: Substrate) => {
    const s = setup(substrate)
    s.talk.episodeStarted('Reception')
    s.talk.approach('v3')
    return { ...s, p: s.shown[s.shown.length - 1] }
  }
  it('the AI draw offers four replies and "A machine…" breaks disclosure', () => {
    const s = ask('ai')
    expect(s.p.options).toHaveLength(4)
    s.talk.answer(s.p.choiceId, optionIndex(s.p, /A machine that remembers/))
    expect(broken(s)).toBe(true)
  })
  it('the clone gets three', () => {
    expect(ask('clone').p.options).toHaveLength(3)
  })
})

describe('the public reacts to a break', () => {
  const bark = (isBroken: boolean, ep: 'Reception' | 'Concert') => {
    const s = setup('ai', { visitors: () => [] })
    s.state.flags[FLAGS.disclosureBroken] = isBroken
    s.talk.episodeStarted(ep)
    s.talk.approach('v1')
    return s.barks[0]
  }
  for (const ep of ['Reception', 'Concert'] as const) {
    it(`${ep}: a visitor barks from the disclosed pool instead of the phase pool`, () => {
      expect(BARKS.visitor.disclosed).toContain(bark(true, ep))
      expect(BARKS.visitor[ep]).toContain(bark(false, ep))
    })
  }
  it('the disclosed pool replaces the phase pool at every draw', () => {
    for (let k = 0; k < 20; k++) {
      const s = setup('ai', { visitors: () => [], rnd: () => k / 20 })
      s.state.flags[FLAGS.disclosureBroken] = true
      s.talk.episodeStarted('Reception')
      s.talk.approach('v1')
      expect(BARKS.visitor.Reception).not.toContain(s.barks[0])
    }
  })
  it('guards keep their own pool', () => {
    const s = setup('ai')
    s.state.flags[FLAGS.disclosureBroken] = true
    s.talk.episodeStarted('Reception')
    s.talk.approach('b-g1')
    expect(BARKS.guard.Reception).toContain(s.barks[0])
  })
})

describe('night lines', () => {
  const nightText = (id: PersonnelId) => STAFF_LINES.Night[id]![0].text
  it('phaseForClock: a roam after 19:00 is Night; day hours and episodes keep their own', () => {
    expect(phaseForClock('Roam', at(2, 18))).toBe('Roam')
    for (const p of ['Roam', 'Roam2', 'Zoo'] as const) expect(phaseForClock(p, at(2, 20)), p).toBe('Night')
    expect(phaseForClock('Roam', at(3, 3))).toBe('Night')
    for (const p of ['Opening', 'Reception', 'Concert'] as const) expect(phaseForClock(p, at(2, 20)), p).toBe(p)
  })
  it('one line per staff member; one of them carries the skipped third', () => {
    expect(Object.keys(STAFF_LINES.Night).sort()).toEqual(['director', 'historian', 'pr', 'technician'])
    for (const l of Object.values(STAFF_LINES.Night)) expect(l).toHaveLength(1)
    expect(nightText('director')).toMatch(/Nobody asks why it skips/)
    expect(HINTS_THIRD.map((h) => h.text)).toContain(nightText('director'))
  })
  for (const [night, who] of [[1, 'director'], [2, 'technician'], [3, 'historian'], [4, 'pr']] as const) {
    it(`night ${night}: only the ${who}'s night line is offered`, () => {
      expect(overnight(night)).toBe(who)
      const s = setup('clone', { clock: () => at(night, 20) })
      s.talk.breakStarted('Opening')
      expect(s.talk.phase).toBe('Night')
      expect(s.talkToStaff()).toEqual([nightText(who)])
    })
  }
  it('the shift change brings the night in, and the morning takes it out again', () => {
    let now = at(2, 18)
    const s = setup('clone', { clock: () => now })
    s.talk.breakStarted('Opening')
    expect(s.talk.phase).toBe('Roam')
    now = at(2, 19)
    s.talk.refresh()
    expect(s.talk.phase).toBe('Night')
    expect(s.talkToStaff()).toEqual([nightText('technician')])
    now = at(3, 7)
    s.talk.refresh()
    expect(s.talk.phase).toBe('Roam')
    expect(s.talkToStaff()).toContain(STAFF_LINES.Roam.director![0].text)
  })
})

describe('the roam after the Reception (Roam2)', () => {
  const texts = (lines: Partial<Record<string, readonly Line[]>>) => Object.values(lines).flatMap((l) => l!.map((x) => x.text))
  it('never offers a Roam line; every one of the four has something new', () => {
    const s = setup('clone')
    s.talk.breakStarted('Reception')
    const heard = s.talkToStaff()
    expect(heard.sort()).toEqual(texts(STAFF_LINES.Roam2).sort())
    expect(heard.filter((h) => texts(STAFF_LINES.Roam).includes(h))).toEqual([])
    for (const id of STAFF.keys()) expect(STAFF_LINES.Roam2[id]?.length, id).toBeGreaterThan(0)
  })
  it('the other roams are unchanged', () => {
    for (const after of ['Opening', 'Zoo'] as const) {
      const s = setup('clone')
      s.talk.breakStarted(after)
      expect(s.talk.phase).toBe(after === 'Zoo' ? 'Zoo' : 'Roam')
    }
  })
  it('the archive voice can still be taken here, and is not offered again once held', () => {
    const fresh = setup('clone')
    fresh.talk.breakStarted('Reception')
    fresh.talkTo('b-his')
    expect(fresh.state.motifs).toContain(ARCHIVE_VOICE)
    const held = setup('clone')
    held.state.motifs.push(ARCHIVE_VOICE)
    held.talk.breakStarted('Reception')
    expect(held.talkTo('b-his')).toHaveLength(STAFF_LINES.Roam2.historian!.filter((l) => !l.grants).length)
  })
})

describe('public mood from written content', () => {
  const run = (stance: 'expected' | 'himself' | 'evasive') => {
    const s = setup('clone')
    const pick = (p: ChoicePresentedPayload) => {
      const c = [...RECEPTION_CHOICES, CONCERT_CHOICE].find((x) => x.prompt === p.prompt)
      return c ? c.options.findIndex((o) => o.stance === stance) : 0
    }
    s.talk.episodeStarted('Reception')
    for (const g of GUESTS) s.talkTo(g, pick)
    s.talk.episodeStarted('Concert')
    s.talkTo('b-pr', pick)
    return s.state
  }
  it('all-himself leaves the public cold, logged', () => {
    const state = run('himself')
    expect(state.counters[COUNTERS.publicMood]).toBe(-7)
    expect(state.log.filter((e) => e.kind === 'custom' && /public_mood/.test(e.label ?? ''))).toHaveLength(6)
  })
  it('all-expected warms it; evasive leaves it alone', () => {
    expect(run('expected').counters[COUNTERS.publicMood]).toBe(6)
    expect(run('evasive').counters[COUNTERS.publicMood]).toBe(0)
  })
})
