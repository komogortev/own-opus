/** M4.6b: the director's bus handlers and the prompt points' yes out of `StationModule`; the order is behaviour. */
import { describe, expect, it, vi } from 'vitest'
import { createEventBus, type DirectorEvents } from '@/station/venueDirector'
import { EpisodeFlow, TALK_PREFIX, type EpisodeFlowOptions } from './episodeFlow'
import { StoryLog } from './storyLog'
import { LEAVE_LINES } from '@/narrative/content/staffLines'

vi.mock('@/episodes/beep', () => ({ beep: vi.fn() }))

function setup(director: Partial<EpisodeFlowOptions['director']> = {}) {
  const log: string[] = []
  const rec = (name: string) => vi.fn((...a: unknown[]) => void log.push(a.length ? `${name}(${JSON.stringify(a[0])})` : name))
  const staff = new Map([['director', { id: 'npc-dr' }], ['historian', { id: 'npc-hi' }], ['technician', { id: 'npc-te' }]])
  const pl = { director: { volume: 'room-ne-a' }, historian: { volume: 'room-ne-a' }, technician: { volume: 'atrium-hall' } }
  const shifts = { staff, place: vi.fn((phase: string) => (log.push(`place(${phase})`), pl)), markJumped: rec('markJumped') }
  const visitor = { archetype: { id: 'visitor' }, reschedule: vi.fn() }
  const live = { ids: [] as string[] }
  const o = {
    dialog: { withdraw: vi.fn((m: (c: { choiceId: string }) => boolean) => log.push(`withdraw(${['talk:1', 'tone:1', 'lab:1', 'pt:bed', 'pt:dismiss'].filter((id) => m({ choiceId: id })).join(',')})`)) },
    shifts,
    talk: { episodeStarted: rec('talk.episodeStarted'), breakStarted: rec('talk.breakStarted'), ambient: rec('talk.ambient') },
    interview: { begin: rec('interview.begin'), stop: rec('interview.stop') },
    director: { between: null, current: { episode: 'Reception' }, complete: rec('complete'), resume: rec('resume'), ...director },
    clock: { toNextMorning: rec('toNextMorning') },
    crowd: { pawns: [visitor, { archetype: { id: 'staff' }, reschedule: vi.fn() }] },
    zoo: { episodeStarted: rec('zoo.episodeStarted'), episodeEnded: rec('zoo.episodeEnded'), breakStarted: rec('zoo.breakStarted'), stopArrivals: rec('zoo.stopArrivals') },
    concert: { episodeStarted: rec('concert.episodeStarted'), playTape: rec('concert.playTape') },
    prompts: () => ({ setLive: (ids: readonly string[]) => (log.push(`setLive(${ids.join(',')})`), (live.ids = [...ids])), get liveIds() { return live.ids } }),
    livePointsFor: (ep: string) => (ep === 'Reception' ? ['dismiss', 'bed'] : []),
    story: new StoryLog(),
  }
  const flow = new EpisodeFlow(o as unknown as EpisodeFlowOptions)
  const bus = createEventBus<DirectorEvents>()
  const crowdBus = createEventBus<Record<string, unknown>>()
  flow.wire(bus, crowdBus as never)
  return { flow, bus, crowdBus, log, o, visitor, live }
}

describe('EpisodeFlow (M4.6b)', () => {
  it('Opening start: talk questions back, personnel placed, talk dealt, the Doctor\'s greeting (Q131); then points, concert, Zoo', () => {
    const t = setup()
    t.bus.emit('episode_started', { index: 0, episode: 'Opening', volume: 'room-ne-a', t: 0 } as never)
    expect(t.log).toEqual([
      'withdraw(talk:1,tone:1)',
      'place(Opening)',
      'talk.episodeStarted("Opening")',
      expect.stringMatching(/^interview\.begin\(\[\{"npcId":"npc-dr",[^\]]*\]/),
      'setLive()',
      'withdraw(pt:bed,pt:dismiss)',
      'concert.episodeStarted("Opening")', // scene pass: the Concert seats its house only on its own start
      'zoo.episodeStarted("Opening")',
    ])
    expect(t.log[3]).not.toContain('npc-te') // the technician is not in the lab today
    expect(t.log[3]).not.toContain('npc-hi') // Q131: Feld waits for E in the roam
  })

  it('break: personnel walk to their roam spots, the talk changes, only the bed asks, the Zoo core reopens', () => {
    const t = setup()
    t.bus.emit('break_started', { after: 'Zoo', index: 1, t: 0 } as never)
    expect(t.log).toEqual(['place(Roam)', 'talk.breakStarted("Zoo")', 'setLive(bed)', 'withdraw(pt:dismiss)', 'zoo.breakStarted'])
  })

  it('episode end: the interview stops and takes its question back; the Zoo stops', () => {
    const t = setup()
    t.bus.emit('episode_ended', { index: 0, episode: 'Opening', t: 0 } as never)
    expect(t.log).toEqual(['interview.stop', 'withdraw(lab:1)', 'zoo.episodeEnded'])
  })

  it('a near: proximity is an ambient bark, nothing else', () => {
    const t = setup()
    t.crowdBus.emit('proximity_enter', { zoneId: 'near:npc-hi', npcId: 'npc-hi' })
    t.crowdBus.emit('proximity_enter', { zoneId: 'gate:x', npcId: 'npc-hi' })
    expect(t.log).toEqual(['talk.ambient("npc-hi")'])
  })

  it('bed yes in a decorated roam: no points, the day completes, next morning, shifts jump; he wakes into the break (review 2026-12-04 finding 2)', () => {
    const t = setup()
    t.flow.onYes('bed')
    expect(t.log).toEqual(['setLive()', 'complete', 'toNextMorning', 'markJumped'])
    expect(t.log).not.toContain('resume') // the break after the Reception (stage 3, the roam) is not skipped
  })

  it('D4-A: bed yes after the Reception while easy holds the concert: next morning, no resume, the bed asks again', () => {
    const t = setup({ between: { after: 'Reception' } as never })
    ;(t.o.talk as Record<string, unknown>).holdConcert = () => true
    t.flow.onYes('bed')
    expect(t.log).toEqual(['setLive()', 'toNextMorning', 'markJumped', 'setLive(bed)', 'withdraw(pt:dismiss)'])
  })
  it('KNOWN NEGATIVE: the date named (or normal), the same bed resumes the director', () => {
    const t = setup({ between: { after: 'Reception' } as never })
    ;(t.o.talk as Record<string, unknown>).holdConcert = () => false
    t.flow.onYes('bed')
    expect(t.log).toContain('resume')
  })

  it('bed yes in a break: no complete', () => {
    const t = setup({ between: { after: 'Zoo' } as never })
    t.flow.onYes('bed')
    expect(t.log).not.toContain('complete')
  })

  it('dismiss: visitors leave, the dismiss point stops asking; zoo-button: arrivals stop, no points', () => {
    const t = setup()
    t.live.ids = ['dismiss', 'bed']
    t.flow.onYes('dismiss')
    expect(t.visitor.reschedule).toHaveBeenCalledWith([{ leave: true }])
    expect(t.live.ids).toEqual(['bed'])
    expect(t.o.story.last).toBe('the guests are asked to leave: they finish what they are doing and drift out')
    t.flow.onYes('zoo-button')
    expect(t.log.slice(-2)).toEqual(['zoo.stopArrivals', 'setLive()'])
    t.flow.onYes('cassette')
    expect(t.log).toContain('concert.playTape')
    expect(t.o.story.last).toBe('the cassette plays')
  })

  it('F1: asking the guests to leave answers on screen (playtest C6)', () => {
    const t = setup()
    const notice = vi.fn()
    t.live.ids = ['dismiss', 'bed']
    new EpisodeFlow({ ...t.o, notice } as unknown as EpisodeFlowOptions).onYes('dismiss')
    expect(notice).toHaveBeenCalledWith('Button', expect.stringContaining('asked to leave'))
  })

  it('O74 + O73: the lift waits for him and the receptionist says he cannot leave; nobody at her desk, nobody says it', () => {
    const t = setup()
    const notice = vi.fn()
    const lift = { onHeld: null as ((deck: number) => void) | null }
    const shifts = { ...t.o.shifts, crew: new Map([['receptionist', { id: 'npc-rc' }]]) }
    new EpisodeFlow({ ...t.o, shifts, crowd: { ...t.o.crowd, lift }, notice } as unknown as EpisodeFlowOptions)
    expect(lift.onHeld).toBeTypeOf('function')
    lift.onHeld!(1)
    lift.onHeld!(1)
    expect(notice.mock.calls).toEqual([
      ['Receptionist', LEAVE_LINES[0], 'line'], // said to him: it waits on the dialogue bar
      ['Receptionist', LEAVE_LINES[1], 'line'],
    ])
    // Known negative: off duty (night), the car still waits but nobody speaks for her.
    shifts.crew.clear()
    lift.onHeld!(1)
    expect(notice).toHaveBeenCalledTimes(2)
  })

  it('Reception pass: with the evening wired, the dismiss goes to it (nobody is rescheduled here); start and break reach it', () => {
    const t = setup()
    const reception = { episodeStarted: vi.fn(), breakStarted: vi.fn(), dismiss: vi.fn() }
    const flow = new EpisodeFlow({ ...t.o, reception } as unknown as EpisodeFlowOptions)
    const bus = createEventBus<DirectorEvents>()
    flow.wire(bus, createEventBus<Record<string, unknown>>() as never)
    t.live.ids = ['dismiss', 'bed']
    flow.onYes('dismiss')
    expect(reception.dismiss).toHaveBeenCalledOnce()
    expect(t.visitor.reschedule).not.toHaveBeenCalled()
    bus.emit('episode_started', { index: 2, episode: 'Reception', volume: 'atrium-hall', t: 0 } as never)
    expect(reception.episodeStarted).toHaveBeenCalledWith('Reception')
    bus.emit('break_started', { after: 'Reception' } as never)
    expect(reception.breakStarted).toHaveBeenCalledOnce()
  })

  it('Opening pass: the Doctor speaks first; the Opening hook runs after the Concert light reset; the break tells it what ended', () => {
    const t = setup()
    const opening = { episodeStarted: vi.fn((ep: string) => t.log.push(`opening.episodeStarted(${ep})`)), breakStarted: vi.fn() }
    const flow = new EpisodeFlow({ ...t.o, opening } as unknown as EpisodeFlowOptions)
    const bus = createEventBus<DirectorEvents>()
    flow.wire(bus, createEventBus<Record<string, unknown>>() as never)
    bus.emit('episode_started', { index: 0, episode: 'Opening', volume: 'room-ne-a', t: 0 } as never)
    expect((t.o.interview.begin as ReturnType<typeof vi.fn>).mock.calls[0][1]).toBe('npc-dr')
    expect(t.log.indexOf('opening.episodeStarted(Opening)')).toBeGreaterThan(t.log.indexOf('concert.episodeStarted("Opening")'))
    opening.breakStarted.mockImplementation(() => void t.log.push('opening.breakStarted'))
    bus.emit('break_started', { after: 'Opening' } as never)
    expect(opening.breakStarted).toHaveBeenCalledWith('Opening')
    // Her hold is a reschedule, and a pawn keeps only the last pending plan: it must come after the shifts' walk.
    expect(t.log.lastIndexOf('opening.breakStarted')).toBeGreaterThan(t.log.lastIndexOf('place(Roam)'))
  })

  it('Reception pass: no ambient bark while a dialog is open (KNOWN POSITIVE: closed, it barks)', () => {
    const t = setup()
    const near = { zoneId: 'near:npc-v', npcId: 'npc-v' }
    t.crowdBus.emit('proximity_enter', near as never)
    expect(t.log).toContain('talk.ambient("npc-v")')
    t.log.length = 0
    ;(t.o.dialog as Record<string, unknown>).open = true
    t.crowdBus.emit('proximity_enter', near as never)
    expect(t.log).not.toContain('talk.ambient("npc-v")')
  })

  it('personnel changed: roam-talk questions go back (an end beat stays), the talk is dealt again, the interview follows the bodies', () => {
    const t = setup()
    const rebound: (string | undefined)[] = []
    Object.assign(t.o.talk, { refresh: vi.fn(() => void t.log.push('talk.refresh')), openFlowChoice: () => 'tone:1' })
    Object.assign(t.o.interview, { rebind: (bodyOf: (who: string) => string | undefined) => void rebound.push(bodyOf('director'), bodyOf('pr')) })
    t.flow.personnelChanged()
    expect(t.log).toEqual(['withdraw(talk:1)', 'talk.refresh'])
    expect(rebound).toEqual(['npc-dr', undefined])
  })

  it('TALK_PREFIX is the roam talk prefix the scene used', () => {
    expect(TALK_PREFIX).toBe('talk:')
  })
})
