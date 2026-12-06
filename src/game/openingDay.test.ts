import { describe, expect, it, vi } from 'vitest'
import { LINE_GAP_S, readerGap, type QueuedLine } from '@/episodes/lineQueue'

/** Her hold: the closing lines at the reader's pace (dialogue pass 2026-12-05) and the mode line after them. */
const holdFor = (said: readonly QueuedLine[], speed = 1) => ((said.reduce((s, l) => s + readerGap()(l.text), 0) + 2 * LINE_GAP_S) * speed)
import { GLANCE_S, LAB_UP_S, LET_OUT_S, OpeningDay, type LabBody, type OpeningDayOptions } from './openingDay'
import { STAFF_LINES, type Line } from '@/narrative/content/staffLines'
import { INTENTS } from '@/narrative/content/intents'
import { OPENING_LINES, placements } from '@/episodes/personnel'
import { BED_GOAL } from '@/narrative/content/goals'
import { EPISODE_START } from '@/episodes/episodeStart'
import { TALK_REACH_M } from '@/episodes/interact'
import { paint } from '@/render/palette'
import { PAVILIONS, inRoom } from '@/station/pavilions'
import { DRESSINGS, LAB_BED, LAB_DOOR } from '@/station/venueDressings'
import { NavGrid } from '@/station/npc/navGrid'
import { SECTOR_BOXES } from '@/station/sectorLayout'
import { SECTOR_VOLUMES } from '@/station/venues'

const body = (x: number, z: number): LabBody & { face: ReturnType<typeof vi.fn>; bow: ReturnType<typeof vi.fn>; reschedule: ReturnType<typeof vi.fn> } => ({
  feet: [x, 13, z],
  volume: 'room-ne-a',
  face: vi.fn(),
  bow: vi.fn(),
  reschedule: vi.fn(),
})

const L = (text: string, closing?: string): Line => ({ text, closing })
const DOC_LINES = [L('hear me?'), L('stand?'), L('copy? go on?', 'You are a copy.'), L('agreed?', 'You may walk.')]
const AFTER = { volume: 'room-se-b', at: [21, 13, -39] as [number, number, number], dwell: [1e6, 1e6] as [number, number] }

function setup(o: Partial<OpeningDayOptions> = {}) {
  const bodies = { doc: body(30, 37), his: body(32, 39) }
  const heard: Record<string, Line[]> = { doc: [], his: [] }
  const iv = { isActive: true, counts: { yes: 0 }, goal: 3, heard: (id: string) => heard[id] ?? [], has: (id: string) => id in bodies }
  const mood = { set: vi.fn() }
  const say = vi.fn()
  const him = { x: 31.66, z: 35.69 }
  const day = new OpeningDay({
    story: { say },
    interview: () => iv,
    body: (id) => bodies[id as keyof typeof bodies],
    doctor: () => 'doc',
    lab: () => ['doc', 'his'],
    doctorLines: DOC_LINES,
    doctorTitle: 'Doctor Brandt',
    afterwards: AFTER,
    him: () => him,
    mood: () => mood,
    ...o,
  })
  day.episodeStarted('Opening')
  return { day, bodies, heard, iv, mood, say, him }
}

describe('OpeningDay L-A: wake, the room comes up, the station comes back', () => {
  it('wakes in opening.wake at once; the first answer (yes or no) brings the room up over 6 s, once', () => {
    const { day, mood } = setup()
    expect(mood.set).toHaveBeenLastCalledWith('opening.wake', 0)
    day.answered('doc', DOC_LINES[0], 1)
    day.answered('doc', DOC_LINES[0], 0)
    expect(mood.set.mock.calls.filter((c) => c[0] === 'opening.lab')).toEqual([['opening.lab', LAB_UP_S]])
  })
  it('the end eases back to the street over 4 s; KNOWN NEGATIVE: another episode sets no Opening light', () => {
    const { day, mood } = setup()
    day.complete()
    expect(mood.set).toHaveBeenLastCalledWith('street', LET_OUT_S)
    mood.set.mockClear()
    day.episodeStarted('Zoo')
    day.answered('doc', DOC_LINES[0], 0) // a stray answer after the Opening changes nothing
    expect(mood.set).not.toHaveBeenCalled()
  })
})

describe('OpeningDay T-A: the speaker faces him; a nod or a look', () => {
  it('asked: the speaker turns to him', () => {
    const { day, bodies, him } = setup()
    day.asked('his')
    expect(bodies.his.face).toHaveBeenCalledWith(him.x, him.z)
  })
  it('yes: a nod facing him, no walk', () => {
    const { day, bodies } = setup()
    day.answered('doc', DOC_LINES[0], 0)
    expect(bodies.doc.bow).toHaveBeenCalledOnce()
    expect(bodies.doc.reschedule).not.toHaveBeenCalled()
  })
  it('no: the speaker and a colleague look at each other for a moment, in place, then both face him again', () => {
    const { day, bodies, him } = setup()
    day.answered('doc', DOC_LINES[0], 1)
    expect(bodies.doc.bow).not.toHaveBeenCalled()
    const [plan] = bodies.doc.reschedule.mock.calls[0]
    expect(plan[0]).toMatchObject({ at: bodies.doc.feet, dwell: [GLANCE_S, GLANCE_S], face: [32, 39] })
    expect(plan[1]).toMatchObject({ at: bodies.doc.feet, face: [him.x, him.z] })
    const [other] = bodies.his.reschedule.mock.calls[0]
    expect(other[0]).toMatchObject({ at: bodies.his.feet, face: [30, 37] })
  })
})

describe('OpeningDay T-A: what he must hear is said before the lab lets him go', () => {
  it('the third yes before the Doctor\'s lines 3 and 4: both said as statements, in order, and the door is marked', () => {
    const { day, heard } = setup()
    heard.doc = [DOC_LINES[0], DOC_LINES[1]]
    expect(day.complete()).toEqual([
      { speaker: 'Doctor Brandt', text: 'You are a copy.' },
      { speaker: 'Doctor Brandt', text: 'You may walk.' },
      { speaker: 'Doctor Brandt', text: BED_GOAL.given }, // O96: her goal line, always last (N1: the bed)
    ])
    expect(day.doorOpen).toBe(true)
  })
  it('KNOWN NEGATIVE: a closing line he was asked (answered either way) is not said again', () => {
    const { day, heard } = setup()
    heard.doc = [DOC_LINES[0], DOC_LINES[1], DOC_LINES[2]]
    expect(day.complete().map((l) => l.text)).toEqual(['You may walk.', BED_GOAL.given])
    heard.doc = [...DOC_LINES]
    expect(setupWith(heard.doc).complete().map((l) => l.text)).toEqual([BED_GOAL.given]) // O96: only the goal is left
  })
  it('no Doctor on board: nothing to say', () => {
    expect(setup({ doctor: () => undefined }).day.complete()).toEqual([])
  })
  it('the break holds the Doctor facing him for her lines and the mode line, then sends her to her roam spot; once', () => {
    const { day, bodies, heard, him } = setup()
    heard.doc = [DOC_LINES[0]]
    const said = day.complete()
    day.breakStarted('Opening')
    const [plan] = bodies.doc.reschedule.mock.calls[0]
    expect(said).toHaveLength(3) // 2 closing + the goal
    expect(plan[0]).toMatchObject({ dwell: [holdFor(said), holdFor(said)], face: [him.x, him.z] })
    expect(holdFor(said)).toBeGreaterThanOrEqual(4 * LINE_GAP_S) // never shorter than one gap a line
    expect(plan[1]).toBe(AFTER)
    day.breakStarted('Opening')
    expect(bodies.doc.reschedule).toHaveBeenCalledOnce()
  })
  it('every closing line heard: she still holds for the goal line (O96) and the mode line; KNOWN NEGATIVE: ended by N, no hold', () => {
    const { day, bodies, heard } = setup()
    heard.doc = [...DOC_LINES]
    const said = day.complete()
    day.breakStarted('Opening')
    expect(said).toHaveLength(1) // the goal
    expect(bodies.doc.reschedule.mock.calls[0][0][0].dwell).toEqual([holdFor(said), holdFor(said)])
    const n = setup()
    n.day.breakStarted('Opening')
    expect(n.bodies.doc.reschedule).not.toHaveBeenCalled()
  })
  it('KNOWN NEGATIVE: lines left unsaid, a break after another episode holds nobody (the break after the Opening still does)', () => {
    const { day, bodies } = setup()
    day.complete()
    day.breakStarted('Zoo')
    expect(bodies.doc.reschedule).not.toHaveBeenCalled()
    day.breakStarted('Opening')
    expect(bodies.doc.reschedule).toHaveBeenCalledOnce()
  })
  it('review fix: at crowd speed ×4 the hold and the look last 4× as many crowd seconds (the lines run on his clock)', () => {
    const { day, bodies, heard } = setup({ crowdSpeed: () => 4 })
    day.answered('doc', DOC_LINES[0], 1)
    expect(bodies.doc.reschedule.mock.calls[0][0][0].dwell).toEqual([4 * GLANCE_S, 4 * GLANCE_S])
    heard.doc = [DOC_LINES[0], DOC_LINES[1], DOC_LINES[2]]
    const said = day.complete()
    day.breakStarted('Opening')
    expect(bodies.doc.reschedule.mock.calls[1][0][0].dwell).toEqual([holdFor(said, 4), holdFor(said, 4)]) // closing + goal + mode
  })
  it('review fix: the Opening ended without the interview (N): its break brings the street light back; KNOWN NEGATIVE: after complete(), once', () => {
    const { day, mood } = setup()
    day.answered('doc', DOC_LINES[0], 0)
    day.breakStarted('Opening')
    expect(mood.set).toHaveBeenLastCalledWith('street', LET_OUT_S)
    const s = setup()
    s.day.complete()
    s.mood.set.mockClear()
    s.day.breakStarted('Opening')
    expect(s.mood.set).not.toHaveBeenCalled()
  })
})

function setupWith(docHeard: Line[]) {
  const s = setup()
  s.heard.doc = docHeard
  return s.day
}

describe('OpeningDay: the hint counts his yes answers; the door marker', () => {
  it('"(1 of 3)" on a lab person with a line once he has said yes; KNOWN NEGATIVE: before a yes, on a point, once over', () => {
    const { day, iv } = setup()
    const t = { kind: 'npc' as const, id: 'doc', label: 'Ilse Brandt', d: 1, dialog: true }
    expect(day.hint(t)).toBe(t)
    iv.counts.yes = 1
    expect(day.hint(t)).toMatchObject({ label: 'Ilse Brandt (1 of 3)' })
    expect(day.hint({ kind: 'point', id: 'bed', label: 'Go to sleep?', d: 1 })).toMatchObject({ label: 'Go to sleep?' })
    iv.isActive = false
    expect(day.hint(t)).toBe(t)
  })
  it('the door marker stands over the lab door while he is in the lab and comes down for good once he is out', () => {
    const { day, him } = setup()
    expect(day.marks()).toEqual([])
    day.complete()
    expect(day.marks()).toHaveLength(1)
    expect(day.marks()[0][0]).toBe(LAB_DOOR.x)
    him.x = 0
    him.z = 0
    expect(day.marks()).toEqual([])
    him.x = 31.66
    him.z = 35.69
    expect(day.marks()).toEqual([])
  })
})

describe('Opening pass S-A: the lab as he wakes in it', () => {
  const LAB = PAVILIONS.find((p) => p.id === 'lab')!
  const [sx, , sz] = EPISODE_START.Opening.feet
  const [hx, , hz] = EPISODE_START.Opening.heading
  it('the start camera (3.8 m behind him) is in the lab, and the curtain is not between it and him', () => {
    const curtain = DRESSINGS.lab.boxes.find((b) => b.color === paint('lab.curtain'))!
    const cam = [sx - hx * 3.8, sz - hz * 3.8]
    expect(inRoom(LAB, cam[0], cam[1])).toBe(true)
    for (let k = 0; k <= 100; k++) {
      const x = sx + ((cam[0] - sx) * k) / 100
      const z = sz + ((cam[1] - sz) * k) / 100
      const inside = Math.abs(x - curtain.center[0]) <= curtain.half[0] + 0.3 && Math.abs(z - curtain.center[2]) <= curtain.half[2] + 0.3
      expect(inside, `step ${k}`).toBe(false)
    }
  })
  it('every lab person faces him; the Doctor (first to speak) is in talk reach of his start', () => {
    const o = placements('Opening')
    for (const id of ['director', 'historian'] as const) expect(o[id].face, id).toEqual([sx, sz])
    expect(Math.hypot(o.director.at[0] - sx, o.director.at[2] - sz)).toBeLessThan(TALK_REACH_M - 0.3)
  })
  it('every lab spot can walk out of the lab with its furniture on the grid (KNOWN POSITIVE: the head of the bed is an island)', () => {
    const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
    nav.setBlocks('dressing:lab', DRESSINGS.lab.boxes.filter((b) => b.collide).map((b) => ({ deck: 2, rect: { x0: b.center[0] - b.half[0], x1: b.center[0] + b.half[0], z0: b.center[2] - b.half[2], z1: b.center[2] + b.half[2] } })))
    const out = (x: number, z: number) => !!nav.path(2, x, z, LAB_DOOR.x, LAB_DOOR.z, null)
    expect(out(LAB_BED.x + 0.95, LAB_BED.z + 1.6)).toBe(false) // where the historian first stood in this pass
    const o = placements('Opening')
    for (const id of ['director', 'historian'] as const) expect(out(o[id].at[0], o[id].at[2]), id).toBe(true)
    expect(out(sx, sz)).toBe(true)
  })
  it('the content (Q131): no Opening line has a closing line any more: everything after her greeting waits for E in the roam', () => {
    expect((OPENING_LINES.director ?? []).filter((l) => l.closing)).toEqual([])
  })
})

describe('owner 2026-12-05 "Yes, keep him in the lab": Feld stays until his body check is answered', () => {
  const FELD = INTENTS.Roam.historian!
  const SPOT = { volume: 'room-se-a', at: [33, 13, -33] as [number, number, number], dwell: [1e6, 1e6] as [number, number] }
  const feld = () => {
    const s = setup({ staffId: (who) => (who === 'historian' ? 'his' : who === 'director' ? 'doc' : undefined), roamSpot: () => SPOT })
    s.day.complete()
    s.day.breakStarted('Opening')
    return s
  }
  it('the table: his row keeps him in the lab until "Can you stand?"', () => {
    expect(FELD.staysIn).toEqual({ room: 'lab', until: STAFF_LINES.Roam.historian![2] }) // N9: after his introduction and the claim
    expect(FELD.staysIn!.until.text).toBe('Can you stand?')
  })
  it('KNOWN NEGATIVE: without the scene\'s hooks (no staffId) nobody is held', () => {
    const { day, bodies } = setup()
    day.breakStarted('Opening')
    expect(bodies.his.reschedule).not.toHaveBeenCalled()
  })
  it('the break holds him in place, facing him; the claim does not let him go; "Can you stand?" does', () => {
    const { day, bodies, him } = feld()
    expect(bodies.his.reschedule).toHaveBeenCalledOnce()
    const [[stop]] = bodies.his.reschedule.mock.calls[0]
    expect(stop.at).toEqual([32, 13, 39])
    expect(stop.face).toEqual([him.x, him.z])
    day.staffAnswered('his', STAFF_LINES.Roam.historian![0]!) // his introduction
    day.staffAnswered('his', STAFF_LINES.Roam.historian![1]!) // the claim
    expect(bodies.his.reschedule).toHaveBeenCalledOnce()
    day.staffAnswered('doc', FELD.staysIn!.until) // someone else's body: nothing
    expect(bodies.his.reschedule).toHaveBeenCalledOnce()
    day.staffAnswered('his', FELD.staysIn!.until)
    expect(bodies.his.reschedule).toHaveBeenLastCalledWith([SPOT])
    day.staffAnswered('his', FELD.staysIn!.until) // once
    expect(bodies.his.reschedule).toHaveBeenCalledTimes(2)
  })
})
