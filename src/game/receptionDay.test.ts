/** Reception scene pass (2026-12-04, owner picks S-A, L-A, T-A): the dressing's layout and the evening's behaviour. */
import { describe, expect, it, vi } from 'vitest'
import { RECEPTION_CHOICES } from '@/narrative/content/visitContent'
import { NAMED_CAST, type CastEntry, type RecurringId } from '@/characters/cast'
import { PILOT_RECEPTION } from '@/narrative/content/threads'
import { guestTitle } from '@/episodes/phaseTalk'
import { placements } from '@/episodes/personnel'
import { TALK_REACH_M } from '@/episodes/interact'
import { deckFloorY } from '@/station/sectorLayout'
import {
  DRESSINGS,
  RECEPTION_ASK,
  RECEPTION_BUTTON,
  RECEPTION_BUTTON_CAP,
  RECEPTION_TABLE,
  RECEPTION_TABLES,
  clearOfAisles,
} from '@/station/venueDressings'
import { ASKER_FACE_M, LOOK_AWAY_S, MURMUR, NOD_S, ReceptionDay, STAGGER_S, type ReceptionDayOptions } from './receptionDay'
import { StoryLog } from './storyLog'

const Y1 = deckFloorY(1)

/** A crowd body as the evening touches it (as `zooDay.test.ts`; not imported, so its suite does not run twice). */
function mockPawn(id: string, state: string, x = 0, y = 0, z = 0) {
  const p = {
    id,
    archetype: { id: 'visitor' },
    state,
    volume: 'atrium-hall' as string | null,
    feet: [x, y, z] as [number, number, number],
    walker: { position: { x, z }, feetY: y, heading: { x: 0, z: 1 }, placeAt: vi.fn() },
    reschedule: vi.fn(),
    face: vi.fn((fx: number, fz: number) => {
      const d = Math.hypot(fx - p.walker.position.x, fz - p.walker.position.z) || 1
      p.walker.heading = { x: (fx - p.walker.position.x) / d, z: (fz - p.walker.position.z) / d }
    }),
  }
  return p
}
const DT = 1 / 60

describe('reception dressing (S-A)', () => {
  it('a loose scatter of cocktail tables, each ring clear of the aisles and of each other', () => {
    expect(RECEPTION_TABLES.length).toBeGreaterThanOrEqual(15)
    for (const t of RECEPTION_TABLES) expect(clearOfAisles(t.x, t.z, RECEPTION_TABLE.ring + 0.5), `${t.x},${t.z}`).toBe(true)
    for (const [i, a] of RECEPTION_TABLES.entries()) for (const b of RECEPTION_TABLES.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2 * RECEPTION_TABLE.ring + 0.6)
    // Not the old grid: the x positions are not all on one 4.5 m lattice.
    expect(new Set(RECEPTION_TABLES.map((t) => t.x.toFixed(2))).size).toBeGreaterThan(8)
  })
  it('no personnel post is within reach of the dismiss button (KNOWN POSITIVE: the first S-A post, 1.85 m off, took its E)', () => {
    const pl = placements('Reception')
    for (const [id, p] of Object.entries(pl)) expect(Math.hypot(p.at[0] - RECEPTION_BUTTON.x, p.at[2] - RECEPTION_BUTTON.z), id).toBeGreaterThan(TALK_REACH_M + 0.5)
    expect(Math.hypot(-4.6 - RECEPTION_BUTTON.x, 8.6 - RECEPTION_BUTTON.z)).toBeLessThan(TALK_REACH_M + 0.5)
    // Nor is any table ring (a guest standing there would be nearer than the button).
    for (const t of RECEPTION_TABLES) expect(Math.hypot(t.x - RECEPTION_BUTTON.x, t.z - RECEPTION_BUTTON.z) - RECEPTION_TABLE.ring).toBeGreaterThan(TALK_REACH_M)
  })
  it('five asking tables beside his aisle, each asker on its table ring', () => {
    expect(RECEPTION_ASK).toHaveLength(5)
    expect(new Set(RECEPTION_ASK.map((a) => a.table)).size).toBe(5)
    for (const a of RECEPTION_ASK) expect(Math.hypot(a.spot[0] - a.table.x, a.spot[1] - a.table.z)).toBeCloseTo(RECEPTION_TABLE.ring, 5)
  })
  it('the button stands off every aisle and collides; its cap is the box the scene lights', () => {
    expect(clearOfAisles(RECEPTION_BUTTON.x, RECEPTION_BUTTON.z, 0.1)).toBe(true)
    expect(clearOfAisles(-6.25, 7.5, 0.1)).toBe(false) // KNOWN POSITIVE: the old spot stood in the aisle
    const boxes = DRESSINGS.reception.boxes
    const cap = boxes[RECEPTION_BUTTON_CAP]
    expect([cap.center[0], cap.center[2]]).toEqual([RECEPTION_BUTTON.x, RECEPTION_BUTTON.z])
    expect(cap.center[1]).toBeGreaterThan(Y1 + 1)
    expect(boxes[RECEPTION_BUTTON_CAP - 1].collide).toBe(true)
    expect(boxes.every((b) => b.opacity === undefined)).toBe(true) // no glass mesh: no draw call added
  })
})

function setup(n = 12, asking = 5, o: Partial<ReceptionDayOptions> = {}) {
  const pawns = Array.from({ length: n }, (_, i) => {
    const p = Object.assign(mockPawn(`v${i}`, 'dwell', 0, Y1, 0), { cast: { id: `visitor.${i}`, seed: i, title: 'Visitor' } as Pick<CastEntry, 'id' | 'seed' | 'title' | 'name'>, bow: vi.fn(), dress: vi.fn() })
    p.dress.mockImplementation((e: CastEntry) => void (p.cast = e))
    return p
  })
  const askers = new Map(pawns.slice(0, asking).map((p, i) => [p.id, RECEPTION_CHOICES[i]] as const))
  const mood = { set: vi.fn() }
  const sound = { murmur: vi.fn(), applause: vi.fn(), rumble: vi.fn(), dispose: vi.fn() }
  const lightButton = vi.fn()
  const turnHim = vi.fn()
  const day = new ReceptionDay({
    crowd: { pawns } as unknown as ReceptionDayOptions['crowd'],
    story: new StoryLog(),
    askers: () => askers,
    mood: () => mood,
    hall: (fn) => fn(sound),
    lightButton,
    turnHim,
    rnd: () => 0.5,
    ...o,
  })
  return { day, pawns, askers, mood, sound, lightButton, turnHim }
}

const firstPlan = (p: ReturnType<typeof mockPawn>) => p.reschedule.mock.lastCall![0]

describe('ReceptionDay: groups and askers (S-A)', () => {
  it('the start: the evening light, askers at their tables with their title on the tag, everyone else in groups of 3–4 facing a table', () => {
    const { day, pawns, mood } = setup(20)
    day.episodeStarted('Reception')
    expect(mood.set).toHaveBeenCalledWith('reception.evening', 3)
    for (const [i, p] of pawns.slice(0, 5).entries()) {
      expect((p as unknown as { cast: { name: string } }).cast.name).toBe(guestTitle(RECEPTION_CHOICES[i]))
      const [stop] = firstPlan(p)
      expect([stop.at[0], stop.at[2]]).toEqual(RECEPTION_ASK[i].spot)
      expect(stop.face).toEqual([RECEPTION_ASK[i].table.x, RECEPTION_ASK[i].table.z])
      expect(p.walker.placeAt).toHaveBeenCalled()
    }
    const sizes = new Map<number, number>()
    for (const p of pawns.slice(5)) {
      const t = day.tableOf.get(p.id)!
      sizes.set(t, (sizes.get(t) ?? 0) + 1)
      const [stand] = firstPlan(p)
      expect(stand.face).toEqual([RECEPTION_TABLES[t].x, RECEPTION_TABLES[t].z])
      expect(p.reschedule.mock.lastCall![1]).toBe(true) // loops: drifts to another table and back
    }
    expect(Math.max(...sizes.values())).toBeLessThanOrEqual(4)
  })
  it('Q90: each recurring asker wears their own seeded entry (one face from the Zoo to the Concert); other guests keep theirs', () => {
    const { day, pawns } = setup(12)
    day.episodeStarted('Reception')
    for (const [i, p] of pawns.slice(0, 5).entries()) {
      const own = NAMED_CAST[RECEPTION_CHOICES[i].speaker as RecurringId]
      expect(p.dress).toHaveBeenCalledWith(own)
      expect(p.cast.seed).toBe(own.seed)
      expect(p.cast.name).toBe(guestTitle(RECEPTION_CHOICES[i]))
    }
    // planted negative: the guests without a question are never dressed
    for (const p of pawns.slice(5)) expect(p.dress).not.toHaveBeenCalled()
  })
  it('Q90 review fix: the pilot, the sixth asker with no table left, still wears his own entry and his tag', () => {
    const { day, pawns, askers } = setup(12)
    askers.set(pawns[5].id, PILOT_RECEPTION)
    day.episodeStarted('Reception')
    expect(pawns[5].dress).toHaveBeenCalledWith(NAMED_CAST.pilot)
    expect(pawns[5].cast.name).toBe(guestTitle(PILOT_RECEPTION))
  })
  it('KNOWN NEGATIVE: any other episode groups nobody and sets no light', () => {
    const { day, pawns, mood } = setup()
    day.episodeStarted('Zoo')
    day.step(DT, { x: 0, y: Y1, z: 0 })
    expect(pawns.every((p) => p.reschedule.mock.calls.length === 0)).toBe(true)
    expect(mood.set).not.toHaveBeenCalled()
  })
  it('an asker turns to him within ASKER_FACE_M, not beyond, and back to the table when he goes', () => {
    const { day, pawns } = setup(6, 1)
    day.episodeStarted('Reception')
    const a = pawns[0]
    const [sx, sz] = RECEPTION_ASK[0].spot
    a.walker.position = { x: sx, z: sz }
    a.walker.heading = { x: 1, z: 0 }
    a.face.mockClear()
    day.step(DT, { x: sx, y: Y1, z: sz + ASKER_FACE_M + 1 }) // beyond: nothing
    expect(a.face).not.toHaveBeenCalled()
    day.step(DT, { x: sx, y: Y1, z: sz + ASKER_FACE_M - 1 })
    expect(a.face).toHaveBeenCalledWith(sx, sz + ASKER_FACE_M - 1)
    day.step(DT, { x: sx, y: Y1, z: sz + 20 })
    expect(a.face).toHaveBeenLastCalledWith(RECEPTION_ASK[0].table.x, RECEPTION_ASK[0].table.z)
  })
})

describe('ReceptionDay: the question and the answer (T-A)', () => {
  it('a question turns the asker to him and him to the asker; outside the Reception nothing turns', () => {
    const { day, pawns, turnHim } = setup()
    day.asked('v0')
    expect(turnHim).not.toHaveBeenCalled() // KNOWN NEGATIVE: not started
    day.episodeStarted('Reception')
    day.step(DT, { x: 3, y: Y1, z: 4 })
    pawns[0].walker.position = { x: 1, z: 1 }
    day.asked('v0')
    expect(pawns[0].face).toHaveBeenLastCalledWith(3, 4)
    expect(turnHim).toHaveBeenCalledWith(1, 1)
  })
  it('expected: a nod facing him; himself: a look away then round the table; evasive: back to the table; the murmur steps with the mood', () => {
    const { day, pawns, sound } = setup(12)
    day.episodeStarted('Reception')
    day.step(DT, { x: 0, y: Y1, z: 10 })
    const reply = (i: number, stance: string) => RECEPTION_CHOICES[i].options.find((o) => o.stance === stance)!
    for (const p of pawns.slice(0, 3)) p.feet = [p.walker.position.x, Y1, p.walker.position.z]
    pawns[0].feet = [2, Y1, 2]
    day.answered('v0', reply(0, 'expected'))
    const [nod, stay] = firstPlan(pawns[0])
    expect((pawns[0] as unknown as { bow: ReturnType<typeof vi.fn> }).bow).toHaveBeenCalled()
    expect(nod.dwell).toEqual([NOD_S, NOD_S])
    expect(nod.face).toEqual([0, 10])
    expect(stay.face).toEqual([RECEPTION_ASK[0].table.x, RECEPTION_ASK[0].table.z])
    pawns[1].feet = [2, Y1, 2]
    day.answered('v1', reply(1, 'himself'))
    const [away, round] = firstPlan(pawns[1])
    expect(away.dwell).toEqual([LOOK_AWAY_S, LOOK_AWAY_S])
    expect(away.face).toEqual([4, -6]) // straight away from him
    const t1 = RECEPTION_ASK[1].table
    expect([round.at[0], round.at[2]]).toEqual([2 * t1.x - 2, 2 * t1.z - 2]) // the far side of the ring
    day.answered('v2', reply(2, 'evasive'))
    expect(firstPlan(pawns[2])).toHaveLength(1)
    expect(day.moodStep).toBe((reply(0, 'expected').mood ?? 0) + (reply(1, 'himself').mood ?? 0))
    sound.murmur.mockClear()
    day.moodStep = 1
    day.step(DT, { x: 0, y: Y1, z: 10 })
    const up = sound.murmur.mock.lastCall![0]
    day.moodStep = -2
    day.step(DT, { x: 0, y: Y1, z: 10 })
    expect(sound.murmur.mock.lastCall![0]).toBeLessThan(up)
  })
  it('the guests near the asker turn to look at him; those far do not', () => {
    const { day, pawns } = setup(8)
    day.episodeStarted('Reception')
    day.step(DT, { x: 0, y: Y1, z: 10 })
    pawns[0].feet = [5, Y1, 5]
    pawns[6].walker.position = { x: 6, z: 5 }
    pawns[7].walker.position = { x: 15, z: 5 }
    pawns[6].face.mockClear()
    pawns[7].face.mockClear()
    day.answered('v0', RECEPTION_CHOICES[0].options[0])
    expect(pawns[6].face).toHaveBeenCalledWith(0, 10)
    expect(pawns[7].face).not.toHaveBeenCalled()
  })
})

describe('ReceptionDay: review fixes', () => {
  it('a guest answered after the dismiss reacts and still leaves (KNOWN POSITIVE: before the fix the plan ended standing)', () => {
    const { day, pawns } = setup(8)
    day.episodeStarted('Reception')
    day.step(DT, { x: 0, y: Y1, z: 10 })
    day.dismiss()
    for (const stance of ['expected', 'himself', 'evasive'] as const) {
      const i = ['expected', 'himself', 'evasive'].indexOf(stance)
      day.answered(`v${i}`, RECEPTION_CHOICES[i].options.find((o) => o.stance === stance)!)
      const plan = firstPlan(pawns[i])
      expect(plan[plan.length - 1], stance).toEqual({ leave: true })
      expect(plan.every((s: { dwell?: number[] }) => !s.dwell || s.dwell[0] < 1e5), stance).toBe(true)
    }
  })
  it('a sixth asker never takes an asking table whose asker answered and still stands there', () => {
    const { day, pawns, askers } = setup(10, 5)
    day.episodeStarted('Reception')
    day.step(DT, { x: 0, y: Y1, z: 10 })
    askers.delete('v0')
    day.answered('v0', RECEPTION_CHOICES[0].options[0])
    askers.set('v9', RECEPTION_CHOICES[0])
    pawns[9].reschedule.mockClear()
    day.step(DT, { x: 0, y: Y1, z: 10 })
    expect(day.askerAt.has('v9')).toBe(false)
    expect(pawns[9].reschedule).not.toHaveBeenCalled() // keeps its group
    expect(day.usedAsk.size).toBe(5)
  })
})

describe('ReceptionDay: the dismiss and the empty hall (T-A, L-A)', () => {
  it('the cap lights; groups go table by table after a last look at him; walkers just leave', () => {
    const { day, pawns, lightButton } = setup(16)
    day.episodeStarted('Reception')
    day.step(DT, { x: -6, y: Y1, z: 8 })
    pawns[15].state = 'walking'
    day.dismiss()
    expect(lightButton).toHaveBeenLastCalledWith(true)
    expect(firstPlan(pawns[15])).toEqual([{ leave: true }])
    const waits = pawns.slice(0, 15).map((p) => {
      const [look, go] = firstPlan(p)
      expect(look.face).toEqual([-6, 8])
      expect(go).toEqual({ leave: true })
      return look.dwell[0]
    })
    expect(Math.max(...waits) - Math.min(...waits)).toBeGreaterThanOrEqual(STAGGER_S * 2)
  })
  it('once the hall is empty the light and the murmur go back to the street, once; the murmur drops after the dismiss', () => {
    const { day, pawns, mood, sound } = setup(6)
    day.episodeStarted('Reception')
    day.step(DT, { x: 0, y: Y1, z: 10 })
    const before = sound.murmur.mock.lastCall![0]
    expect(before).toBeCloseTo((6 / MURMUR.fullAt) * MURMUR.base, 5)
    day.dismiss()
    day.step(DT, { x: 0, y: Y1, z: 10 })
    expect(sound.murmur.mock.lastCall![0]).toBeLessThan(before)
    expect(mood.set).not.toHaveBeenCalledWith('street', expect.anything()) // KNOWN NEGATIVE: guests still in
    for (const p of pawns) p.state = 'gone'
    day.step(DT, { x: 0, y: Y1, z: 10 })
    day.step(DT, { x: 0, y: Y1, z: 10 })
    expect(mood.set.mock.calls.filter(([id]) => id === 'street')).toHaveLength(1)
    expect(sound.murmur).toHaveBeenLastCalledWith(0, 1.5)
  })
  it('review 2026-12-04 finding 4: a lost guest is walked out after the dismiss, so the evening light still ends', () => {
    const remove = vi.fn()
    const { day, pawns, mood } = setup(3, 0, { crowd: { pawns: [], remove } as unknown as ReceptionDayOptions['crowd'] })
    ;(day as unknown as { o: { crowd: { pawns: unknown[] } } }).o.crowd.pawns = pawns
    day.episodeStarted('Reception')
    day.step(DT, { x: 0, y: Y1, z: 10 })
    pawns[0].state = 'lost'
    for (const p of pawns.slice(1)) p.state = 'gone'
    day.step(DT, { x: 0, y: Y1, z: 10 })
    expect(remove).not.toHaveBeenCalled() // KNOWN NEGATIVE: before the dismiss a lost guest stays
    day.dismiss()
    remove.mockImplementation((b: { state: string }) => (b.state = 'gone'))
    day.step(DT, { x: 0, y: Y1, z: 10 })
    expect(remove).toHaveBeenCalledWith(pawns[0])
    day.step(DT, { x: 0, y: Y1, z: 10 })
    expect(mood.set).toHaveBeenCalledWith('street', expect.anything())
  })

  it('sleeping without the dismiss puts the street light back at the break; a second break does nothing', () => {
    const { day, mood } = setup()
    day.episodeStarted('Reception')
    day.breakStarted()
    day.breakStarted()
    expect(mood.set.mock.calls.filter(([id]) => id === 'street')).toHaveLength(1)
  })
})
