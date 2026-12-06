import type { HallSound } from '@/episodes/hallSound'
/** M4.6d: the Concert and the cassette's game side out of `StationModule`, same behaviour. */
import { describe, expect, it, vi } from 'vitest'
import type { CassetteEvent } from '@/episodes/cassette'
import { AFTER_TAPE_S, AGITATION_S, Concert, DEFY_LEAVE_EVERY, DEVICE_REACH_M, DOCTOR_WALK_CAP_S, HUSH_S, LEAVE_AFTER_CARD_S, REACT_HOLD_S, type ConcertOptions } from './concert'
import { CONCERT_SEATS, STAGE_FOCUS, STAGE_PLINTH, STAGE_Y } from '@/station/venueDressings'
import { MAKERS_BOW } from '@/narrative/content/playbackContent'
import type { Outcome } from '@/narrative/store'
import { StoryLog } from './storyLog'
import { VISIT_MOTIFS } from '@/narrative/content/visitContent'
import { MotifRegistry } from '@/narrative/motifs'
import { createState } from '@/narrative/store'
import { MOTIF_SPEAKER } from '@/episodes/motifToast'

const FIXED_DT = 1 / 60

/** A pawn as the Concert uses it. */
function body(archetype: string, cast = '') {
  const b = {
    archetype: { id: archetype },
    cast: { id: cast },
    seated: false,
    feet: [0, 6, 0] as [number, number, number],
    reschedule: vi.fn(),
    face: vi.fn(),
    bow: vi.fn(),
    walker: { distanceWalked: 0, velocity: { set: vi.fn() }, placeAt: vi.fn((p: { x: number; y: number; z: number }) => (b.feet = [p.x, p.y, p.z])) },
  }
  return b
}

function setup(episode = 'Concert', withEngine = false, o: { visitors?: number; outcome?: Outcome | null; him?: { x: number; y: number; z: number } } = {}) {
  const story = new StoryLog()
  const complete = vi.fn()
  const show = vi.fn()
  const visitors = Array.from({ length: o.visitors ?? 1 }, () => body('visitor'))
  const visitor = visitors[0]
  const staff = body('staff', 'director')
  const mood = { set: vi.fn() }
  const ep = { now: episode as string | undefined }
  const engine = withEngine ? { state: createState({ mode: 'normal', substrate: 'clone' }), motifs: new MotifRegistry(VISIT_MOTIFS) } : undefined
  engine?.state.motifs.push('rc.record.requiem')
  const resolveConcert = vi.fn((): Outcome | null => o.outcome ?? null)
  const concert = new Concert({
    story,
    show,
    engine: () => engine,
    episode: () => ep.now,
    complete,
    pawns: () => [...visitors, staff] as unknown as ReturnType<ConcertOptions['pawns']>,
    resolveConcert,
    mood: () => mood,
    him: () => o.him,
  })
  const deck = { playFromTop: vi.fn(async () => {}), toggle: vi.fn(async () => {}), rewind: vi.fn(async () => {}) }
  const device = { place: 'stage', distanceTo: vi.fn(() => 1) }
  concert.cassette = { deck, device } as unknown as Concert['cassette']
  return { concert, story, complete, show, visitor, visitors, staff, deck, device, ep, resolveConcert, mood }
}

const end = { type: 'end' } as unknown as CassetteEvent
const confirm = { verdict: 'confirm', rule: 'threshold', disclosure: 'n/a', substrate: 'clone', screen: 'confirm:n/a' } as unknown as Outcome
const defy = { ...confirm, verdict: 'defy', screen: 'defy:n/a' } as unknown as Outcome

describe('F4: "[The Doctor comes up to the stage.]" (playtest B5)', () => {
  const dist = (a: readonly number[], b: { x: number; y: number; z: number }) => Math.hypot(a[0] - b.x, a[1] - b.y, a[2] - b.z)
  for (const [name, him] of [
    ['on the stage behind the plinth', { x: 2, y: STAGE_Y, z: 16.5 }],
    ['at the plinth', { x: 2, y: STAGE_Y, z: 15.6 }],
    ['at the east speaker', { x: 8.4, y: STAGE_Y, z: 13.9 }],
  ] as const) {
    it(`she is within 1.5 m of him when the key question opens, and the question waits for her (${name})`, () => {
      const t = setup('Concert', false, { him })
      t.staff.feet = [2, STAGE_Y - 0.8, 11.4]
      t.staff.seated = true
      let askedAt = -1
      let from: number[] = []
      let now = 0
      t.concert.ask = () => ((askedAt = now), (from = [...t.staff.feet]))
      t.concert.agitation = AGITATION_S
      while (askedAt < 0 && now < 20) now = run(t.concert, 0.1, now)
      expect(dist(from, him)).toBeLessThanOrEqual(1.5)
      expect(askedAt).toBeGreaterThan(1) // she walks, she does not appear
      expect(askedAt).toBeLessThanOrEqual(DOCTOR_WALK_CAP_S + 0.2)
      expect(Math.hypot(from[0] - STAGE_PLINTH.x, from[2] - STAGE_PLINTH.z)).toBeGreaterThan(0.75)
      expect(t.staff.seated).toBe(false)
    })
  }
})

/** Step the Concert and its voice for `s` seconds of fixed steps, from `t0` (returns the end time). */
function run(c: Concert, s: number, t0 = 0): number {
  let t = t0
  for (let i = 0; i < Math.round(s / FIXED_DT); i++) {
    t += FIXED_DT
    c.stepAgitation(FIXED_DT)
    c.voice.tick(t)
  }
  return t
}

describe('Concert (M4.6d)', () => {
  it('F1: P out of reach answers on screen, not only on the developer HUD (playtest C6)', () => {
    const t = setup()
    t.device.distanceTo.mockReturnValue(DEVICE_REACH_M + 1)
    t.concert.key('p', { x: 0, y: 0, z: 0 })
    expect(t.show).toHaveBeenCalledWith('Cassette player', 'Too far away. The cassette player is on the stage.')
  })

  it('scene pass T-A: the button hushes the hall first; the tape starts only after HUSH_S', () => {
    const t = setup()
    t.concert.playTape()
    expect(t.deck.playFromTop).not.toHaveBeenCalled() // known positive: the old button played at once
    expect(t.story.last).toBe('the hall falls quiet')
    run(t.concert, HUSH_S - 0.1)
    expect(t.deck.playFromTop).not.toHaveBeenCalled()
    run(t.concert, 0.2)
    expect(t.deck.playFromTop).toHaveBeenCalledTimes(1)
    expect(t.concert.hush).toBeNull()
  })

  it('outside the Concert the button plays at once (the quarters)', () => {
    const t = setup('Resident')
    t.concert.playTape()
    expect(t.deck.playFromTop).toHaveBeenCalledTimes(1)
  })

  it('its end at the Concert: silence first, nobody moves; the reaction comes after AFTER_TAPE_S', () => {
    const t = setup('Concert', false, { visitors: 6, outcome: defy })
    t.concert.playTape()
    t.concert.onDeckEvent(end)
    expect(t.concert.played).toBe(false)
    expect(t.concert.agitation).toBe(0)
    expect(t.story.last).toBe('the tape has ended: the hall is silent')
    expect(t.concert.lastCassette).toBe('end {"type":"end"}')
    let now = run(t.concert, AFTER_TAPE_S - 0.2)
    for (const v of t.visitors) expect(v.reschedule).not.toHaveBeenCalled()
    expect(t.mood.set).not.toHaveBeenCalledWith('concert.defy', expect.anything())
    now = run(t.concert, 0.4, now)
    expect(t.mood.set).toHaveBeenCalledWith('concert.defy', 3)
    expect(t.show).not.toHaveBeenCalled() // the beats are silent: nothing on the toast
  })

  it('S-A defy: one in DEFY_LEAVE_EVERY of the public leaves, the rest stay seated; the staff stay', () => {
    const t = setup('Concert', false, { visitors: 9, outcome: defy })
    t.concert.episodeStarted('Concert')
    t.concert.playTape()
    t.concert.onDeckEvent(end)
    run(t.concert, AFTER_TAPE_S + 0.1)
    const leaving = t.visitors.filter((v) => v.reschedule.mock.calls.some(([s]) => s[0]?.leave))
    expect(leaving.length).toBe(9 / DEFY_LEAVE_EVERY)
    expect(t.staff.reschedule).not.toHaveBeenCalled()
  })

  it('a silent concert that confirms reads as a confirm (F2)', () => {
    const t = setup('Concert', true, { visitors: 3, outcome: { ...confirm, silent: true } as Outcome })
    t.concert.playTape()
    t.concert.onDeckEvent(end)
    run(t.concert, AFTER_TAPE_S + 0.1)
    expect(t.mood.set).toHaveBeenCalledWith('concert.confirm', 2.5)
  })

  it('S-A confirm: the hall stands facing the stage, nobody leaves; the Doctor rises and bows as the stage direction shows', () => {
    const t = setup('Concert', true, { visitors: 4, outcome: confirm })
    for (const v of t.visitors) v.seated = true
    t.staff.seated = true
    t.concert.playTape()
    run(t.concert, HUSH_S + 0.1)
    t.concert.onDeckEvent(end)
    let now = run(t.concert, AFTER_TAPE_S + 0.1, 10)
    for (const v of t.visitors) {
      expect(v.seated).toBe(false)
      expect(v.face).toHaveBeenCalledWith(...STAGE_FOCUS)
      expect(v.reschedule).not.toHaveBeenCalled()
    }
    expect(t.mood.set).toHaveBeenCalledWith('concert.confirm', 2.5)
    expect(t.staff.bow).not.toHaveBeenCalled()
    now = run(t.concert, REACT_HOLD_S + 0.1, now)
    expect(t.show.mock.calls[0][1]).toBe(MAKERS_BOW[0].text)
    expect(t.staff.bow).toHaveBeenCalledTimes(1)
    expect(t.staff.seated).toBe(false)
    expect(t.staff.face).toHaveBeenCalledWith(0, -10) // turned to the hall (south)
  })

  it('S-A: the Concert seats its house front rows first, facing the plinth; the extra stand at the back; mood house', () => {
    const n = CONCERT_SEATS.length + 2
    const t = setup('Concert', false, { visitors: n })
    t.concert.episodeStarted('Concert')
    expect(t.visitors[0].walker.placeAt).toHaveBeenCalledWith({ x: CONCERT_SEATS[0][0], y: CONCERT_SEATS[0][1], z: CONCERT_SEATS[0][2] })
    expect(t.visitors[0].reschedule).toHaveBeenCalledWith([{ volume: 'atrium-hall', at: CONCERT_SEATS[0], dwell: [1e6, 1e6], face: STAGE_FOCUS, seated: true }])
    const extra = t.visitors[n - 1]
    expect(extra.walker.placeAt).not.toHaveBeenCalled()
    expect(extra.reschedule.mock.calls[0][0][0]).toMatchObject({ volume: 'atrium-hall', face: STAGE_FOCUS })
    expect(extra.reschedule.mock.calls[0][0][0].seated).toBeUndefined()
    expect(t.mood.set).toHaveBeenLastCalledWith('concert.house', 3)
    expect(t.story.last).toBe(`the house is seated: ${CONCERT_SEATS.length} of ${n} in the rows`)
    const u = setup('Reception', false, { visitors: 2 })
    u.concert.episodeStarted('Reception')
    expect(u.visitors[0].reschedule).not.toHaveBeenCalled()
    expect(u.mood.set).toHaveBeenLastCalledWith('street', 0)
  })

  it('S-A: after the end card the public drifts out and the house lights come back, once', () => {
    const t = setup('Concert', true, { visitors: 3, outcome: confirm }) // confirm: nobody leaves before the card
    t.concert.playTape()
    t.concert.onDeckEvent(end)
    let now = 0
    while (!t.complete.mock.calls.length && now < 60) now = run(t.concert, 0.1, now)
    expect(now).toBeGreaterThanOrEqual(AGITATION_S)
    expect(t.complete).toHaveBeenCalledTimes(1)
    now = run(t.concert, LEAVE_AFTER_CARD_S - 0.2, now)
    for (const v of t.visitors) expect(v.reschedule).not.toHaveBeenCalled() // still behind the card
    run(t.concert, 0.4, now)
    for (const v of t.visitors) expect(v.reschedule).toHaveBeenCalledWith([{ leave: true }])
    expect(t.mood.set).toHaveBeenLastCalledWith('street', 6)
    expect(t.concert.afterCard).toBeNull()
  })

  it('a tape end outside the Concert, or not started by the button, changes nothing', () => {
    const t = setup('Reception')
    t.concert.playTape()
    t.concert.onDeckEvent(end)
    expect(t.concert.agitation).toBeNull()
    const u = setup()
    u.concert.onDeckEvent(end)
    expect(u.concert.agitation).toBeNull()
  })

  it('the agitation ends the Concert exactly once, after AGITATION_S, and only when the voice is idle', () => {
    const t = setup()
    t.concert.agitation = 0
    t.concert.voice.push([{ speaker: 'Doctor', text: 'bow' }])
    const steps = Math.ceil(AGITATION_S / FIXED_DT) + 10
    for (let i = 0; i < steps; i++) t.concert.stepAgitation(FIXED_DT)
    expect(t.complete).not.toHaveBeenCalled() // the bow is still queued
    t.concert.voice.clear()
    t.concert.stepAgitation(FIXED_DT)
    t.concert.stepAgitation(FIXED_DT)
    expect(t.complete).toHaveBeenCalledTimes(1)
    expect(t.concert.agitation).toBeNull()
  })

  it('N5: after the hall, T17 then T18 are asked; the end card waits for both answers', () => {
    const t = setup()
    const asked: string[] = []
    const answers: ((o: number) => void)[] = []
    t.concert.ask = (c, done) => (asked.push(c.id), answers.push(done))
    t.concert.agitation = 0
    for (let i = 0; i < Math.ceil(AGITATION_S / FIXED_DT) + 2; i++) t.concert.stepAgitation(FIXED_DT)
    expect(asked).toEqual(['end:tell'])
    expect(t.complete).not.toHaveBeenCalled()
    answers.shift()!(0)
    expect(asked).toEqual(['end:tell', 'end:gesture'])
    expect(t.complete).not.toHaveBeenCalled()
    answers.shift()!(2)
    expect(t.complete).toHaveBeenCalledTimes(1)
    expect(t.concert.afterCard).toBe(0)
  })

  it('an episode start resets the tape flag, the agitation and the queued lines', () => {
    const t = setup()
    t.concert.playTape()
    t.concert.agitation = 3
    t.concert.voice.push([{ speaker: 'x', text: 'y' }])
    t.concert.episodeStarted()
    expect(t.concert.played).toBe(false)
    expect(t.concert.hush).toBeNull()
    expect(t.concert.agitation).toBeNull()
    expect(t.concert.voice.busy).toBe(false)
  })

  it('P/R within reach work the deck; out of reach only say why', () => {
    const t = setup()
    t.concert.key('p', { x: 0, y: 1, z: 0 })
    t.concert.key('r', { x: 0, y: 1, z: 0 })
    expect(t.deck.toggle).toHaveBeenCalledTimes(1)
    expect(t.deck.rewind).toHaveBeenCalledTimes(1)
    t.device.distanceTo.mockReturnValue(DEVICE_REACH_M + 2)
    t.concert.key('p', { x: 0, y: 1, z: 0 })
    expect(t.deck.toggle).toHaveBeenCalledTimes(1)
    expect(t.concert.lastCassette).toBe(`out of reach: the cassette player is ${(DEVICE_REACH_M + 2).toFixed(1)} m away (in the stage); P/R work within ${DEVICE_REACH_M} m`)
  })

  it('N1 on M4: the tape speaks on play, the verdict resolves once at its end, only at the Concert', () => {
    const t = setup('Concert', true)
    t.concert.playTape()
    t.concert.onDeckEvent({ type: 'play' } as unknown as CassetteEvent)
    expect(t.concert.voice.busy).toBe(true) // describeOpus + his recognition line
    expect(t.resolveConcert).not.toHaveBeenCalled()
    t.concert.onDeckEvent(end)
    expect(t.resolveConcert).toHaveBeenCalledTimes(1)
    const u = setup('Reception', true)
    u.concert.playTape()
    u.concert.onDeckEvent(end)
    expect(u.resolveConcert).not.toHaveBeenCalled()
  })

  it('N1.5 on M4: a granted motif shows once on the toast; without an engine nothing shows', () => {
    const t = setup('Zoo', true)
    expect(t.concert.motif('rc.record.requiem')).toBe(true)
    expect(t.concert.motif('rc.record.requiem')).toBe(false)
    expect(t.show).toHaveBeenCalledTimes(1)
    expect(t.show.mock.calls[0][0]).toBe(MOTIF_SPEAKER)
    expect(setup().concert.motif('rc.record.requiem')).toBe(false)
  })
})

describe('review 2026-12-04 finding 6: the hall sound queues what is asked while it loads', () => {
  it('two murmur requests before the sound is ready both reach it, in order', async () => {
    let ready!: (h: HallSound) => void
    const make = vi.fn(() => new Promise<HallSound>((r) => (ready = r)))
    const c = new Concert({ hall: make } as unknown as ConcertOptions)
    const heard: number[] = []
    c.hall((h) => h.murmur(0.2, 2))
    c.hall((h) => h.murmur(0.6, 2))
    expect(make).toHaveBeenCalledTimes(1)
    ready({ murmur: (l: number) => heard.push(l), dispose: vi.fn() } as unknown as HallSound)
    await Promise.resolve(); await Promise.resolve()
    expect(heard).toEqual([0.2, 0.6]) // before the fix: [0.2], the second level dropped
  })
})
