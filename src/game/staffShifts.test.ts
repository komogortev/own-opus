/**
 * M4.4: the shifts out of `StationModule`. Known positive: the New game baseline in the pane on main 3f6daaf showed, at
 * Day 1 07:05, "guards (early): Guard A, Guard B  staff 4  Barista 1" and the story "early shift on duty: Guard A, Guard B".
 */
import { describe, expect, it, vi } from 'vitest'
import { CAFE_SPOT, CREW, PERSONNEL_IDS, STAFF_HOURS } from '@/episodes/personnel'
import { NAMED_CAST } from '@/characters/cast'
import { StaffShifts, type ShiftCrowd } from './staffShifts'
import { StoryLog } from './storyLog'

type Fake = { id: string; archetype: { id: string }; access: Set<string>; dress: ReturnType<typeof vi.fn>; reschedule: ReturnType<typeof vi.fn>; via: 'spawn' | 'crowd' }

function fakeCrowd() {
  const pawns: Fake[] = []
  let n = 0
  const make = (archetype: string, via: Fake['via']): Fake => {
    const p = { id: `npc${n++}`, archetype: { id: archetype }, access: new Set<string>(), dress: vi.fn(), reschedule: vi.fn(), via }
    pawns.push(p)
    return p
  }
  const crowd = {
    pawns,
    spawn: vi.fn((a: string) => make(a, 'spawn')),
    spawnCrowd: vi.fn((_v: string, _h: [number, number], o: { mix: Record<string, number> }) => [make(Object.keys(o.mix)[0]!, 'crowd')]),
    remove: vi.fn((p: Fake) => void pawns.splice(pawns.indexOf(p), 1)),
  }
  return crowd
}

function setup(minutes: number) {
  const crowd = fakeCrowd()
  const clock = { minutes }
  const story = new StoryLog()
  const o = { beforePlace: vi.fn(), bindCast: vi.fn(), onPersonnelChange: vi.fn() }
  const shifts = new StaffShifts({ crowd: crowd as unknown as ShiftCrowd, clock, story, ...o })
  return { crowd, clock, story, shifts, ...o }
}

describe('StaffShifts (M4.4)', () => {
  it('first step at Day 1 07:05 (a jump): personnel placed instantly, early guards and barista 1 spawned in place — the pane baseline', () => {
    const t = setup(7 * 60 + 5)
    t.shifts.update()
    expect(t.shifts.staff.size).toBe(PERSONNEL_IDS.length)
    expect(t.shifts.staff.size).toBe(4)
    expect([...t.shifts.guards.keys()]).toEqual(['Guard A', 'Guard B'])
    expect(t.shifts.barista?.name).toBe('Barista 1')
    expect(t.story.last).toBe('early shift on duty: Guard A, Guard B')
    expect(t.shifts.shiftId.split(':')[0]).toBe('early')
    // Instant: nobody comes by the lift after a jump.
    expect(t.crowd.spawnCrowd).not.toHaveBeenCalled()
    expect(t.beforePlace).toHaveBeenCalledTimes(1)
    expect(t.onPersonnelChange).toHaveBeenCalledTimes(1)
  })

  it('a step with no boundary changes nothing', () => {
    const t = setup(7 * 60 + 5)
    t.shifts.update()
    const spawns = t.crowd.spawn.mock.calls.length
    t.clock.minutes += 1
    t.shifts.update()
    expect(t.crowd.spawn.mock.calls.length).toBe(spawns)
    expect(t.onPersonnelChange).toHaveBeenCalledTimes(1)
  })

  it('crossing the evening boundary without a jump: the day personnel walk home, one stays overnight', () => {
    const t = setup(STAFF_HOURS.to - 1)
    t.shifts.update()
    const before = new Map(t.shifts.staff)
    t.clock.minutes = STAFF_HOURS.to
    t.shifts.update()
    expect(t.shifts.staff.size).toBe(1)
    const left = [...before].filter(([id]) => !t.shifts.staff.has(id)).map(([, b]) => b as unknown as Fake)
    expect(left).toHaveLength(3)
    for (const b of left) expect(b.reschedule).toHaveBeenLastCalledWith([{ leave: true }])
    expect(t.story.last).toMatch(/^the personnel go home; .+ stays overnight$/)
  })

  it('a guard shift change without a jump: the new pair arrives by the lift, the old pair is sent home', () => {
    const t = setup(13 * 60 + 59)
    t.shifts.update()
    const old = [...t.shifts.guards.values()] as unknown as Fake[]
    t.clock.minutes = 14 * 60
    t.shifts.update()
    expect([...t.shifts.guards.keys()]).toEqual(['Guard C', 'Guard D'])
    for (const b of old) expect(b.reschedule).toHaveBeenLastCalledWith([{ leave: true }])
    expect(([...t.shifts.guards.values()] as unknown as Fake[]).every((b) => b.via === 'crowd')).toBe(true)
    expect(t.story.last).toBe('shift change: Guard C, Guard D come on, the others go home')
  })

  it('after markJumped the non-visitors who are not on shift are removed at once', () => {
    const t = setup(7 * 60 + 5)
    t.shifts.update()
    const stray = t.crowd.spawn('staff') as Fake
    t.shifts.markJumped()
    t.shifts.update()
    expect(t.crowd.pawns.includes(stray)).toBe(false)
  })

  it('place() binds every placed personnel body to its cast entry and records the phase', () => {
    const t = setup(7 * 60 + 5)
    t.shifts.place('Zoo', 'instant')
    expect(t.shifts.phase).toBe('Zoo')
    expect(t.bindCast.mock.calls.length).toBeGreaterThan(0)
    for (const [npcId] of t.bindCast.mock.calls) expect([...t.shifts.staff.values()].some((b) => b.id === npcId)).toBe(true)
  })

  it('the crew (O73 O76 O78): placed at their posts by day, cast bound; at the evening the receptionist and the clerk go home, the mechanic stays', () => {
    const t = setup(7 * 60 + 5)
    t.shifts.update()
    expect([...t.shifts.crew.keys()].sort()).toEqual(['clerk', 'mechanic', 'receptionist'])
    expect(t.story.last).toBe('early shift on duty: Guard A, Guard B') // the pane baseline's story line is unchanged
    for (const id of ['receptionist', 'mechanic', 'clerk'] as const) {
      const body = t.shifts.crew.get(id) as unknown as Fake
      expect(body.dress).toHaveBeenCalledWith(NAMED_CAST[id])
      expect(t.bindCast).toHaveBeenCalledWith(body.id, id)
      expect(t.crowd.spawn).toHaveBeenCalledWith('resident', CREW[id].post().at, expect.anything(), false)
    }
    expect(t.crowd.spawn).toHaveBeenCalledWith('resident', CAFE_SPOT.at, expect.anything(), false)
    const rc = t.shifts.crew.get('receptionist') as unknown as Fake
    expect(t.shifts.postOf(rc.id)).toBe('receptionist')
    expect(t.shifts.postOf(t.shifts.barista!.body.id)).toBe('barista')
    expect(t.shifts.postOf([...t.shifts.staff.values()][0]!.id)).toBeUndefined() // known negative: the personnel hold no post
    const me = t.shifts.crew.get('mechanic') as unknown as Fake
    t.clock.minutes = STAFF_HOURS.to
    t.shifts.update()
    expect([...t.shifts.crew.keys()]).toEqual(['mechanic'])
    expect(rc.reschedule).toHaveBeenLastCalledWith([{ leave: true }])
    expect(me.reschedule).not.toHaveBeenCalled()
    // Next morning, without a jump: the receptionist comes back up by the lift.
    t.clock.minutes = 1440 + STAFF_HOURS.from
    t.shifts.update()
    expect(t.shifts.crew.has('receptionist')).toBe(true)
    expect((t.shifts.crew.get('receptionist') as unknown as Fake).via).toBe('crowd')
  })
})
