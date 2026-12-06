/**
 * The quiet room's lectern (interior round 2, Q163; owner 2026-12-05: "comes to the pedestal, presses E to skip time …
 * we skip 1 or couple hours"). Headless: the interact point in reach, the question it asks, the answer routed through
 * `routeChoice` to the scene's meditate (the clock and the shifts, as `StationModule` wires it), and what the world
 * reads after the jump: the shifts change at once (nobody walks home across the jump, nobody arrives by the lift), and
 * the universe clock (the orbit's and the sky's time) moved by the same span.
 * Known positive: the same hours passed WITHOUT the jump mark walk the old guards home and bring the new pair by the lift.
 */
import { describe, expect, it, vi } from 'vitest'
import { StationClock } from '@/episodes/stationClock'
import { UniverseTime } from '@/universe/time'
import { PAVILIONS } from '@/station/pavilions'
import { deckFloorY } from '@/station/sectorLayout'
import { QUIET_CHOICE, QUIET_HOURS, UTILITY_CHOICES, checkPresented, quietQuestion, routeChoice } from './choiceRouter'
import { LECTERN_ID, LECTERN_INSTANCE, interiorReach, lecternSpot, useInteriorPoint, type InteriorPointsEnv } from './interiorPoints'
import { StaffShifts, type ShiftCrowd } from './staffShifts'
import { StoryLog } from './storyLog'
import type { ChoiceMadeStimulus } from '@/episodes/choiceDialog'
import type { PublicElevator } from '@/station/publicElevator'

type Fake = { id: string; archetype: { id: string }; access: Set<string>; dress: ReturnType<typeof vi.fn>; reschedule: ReturnType<typeof vi.fn>; via: 'spawn' | 'crowd' }

function fakeCrowd() {
  const pawns: Fake[] = []
  let n = 0
  const make = (archetype: string, via: Fake['via']): Fake => {
    const p = { id: `npc${n++}`, archetype: { id: archetype }, access: new Set<string>(), dress: vi.fn(), reschedule: vi.fn(), via }
    pawns.push(p)
    return p
  }
  return {
    pawns,
    spawn: vi.fn((a: string) => make(a, 'spawn')),
    spawnCrowd: vi.fn((_v: string, _h: [number, number], o: { mix: Record<string, number> }) => [make(Object.keys(o.mix)[0]!, 'crowd')]),
    remove: vi.fn((p: Fake) => void pawns.splice(pawns.indexOf(p), 1)),
  }
}

/** The scene's wiring of the answer (`StationModule`): meditate = skip the clock, mark the jump, read the label. */
function world(hour: number, minute = 0) {
  const time = new UniverseTime()
  const clock = new StationClock(time, 1, hour)
  time.skip(minute) // 1 universe s = 1 station min
  const crowd = fakeCrowd()
  const story = new StoryLog()
  const shifts = new StaffShifts({ crowd: crowd as unknown as ShiftCrowd, clock, story, beforePlace: vi.fn(), bindCast: vi.fn(), onPersonnelChange: vi.fn() })
  shifts.update()
  const notice = vi.fn()
  const meditate = (min?: number) => (clock.skip(min), shifts.markJumped(), clock.label())
  const answer = (option: number) => routeChoice({ payload: { choiceId: QUIET_CHOICE, option } } as unknown as ChoiceMadeStimulus, { meditate, notice, story })
  return { time, clock, crowd, story, shifts, notice, answer }
}

const quiet = PAVILIONS.find((p) => p.id === 'quiet')!
const lectern = { id: LECTERN_INSTANCE, def: 'amen.lectern', at: [quiet.x + 1, deckFloorY(1), quiet.z - 2] as [number, number, number] }
const env = (present = vi.fn()): InteriorPointsEnv & { present: ReturnType<typeof vi.fn> } => ({
  elevator: { onCar: () => false, isOpenAt: () => false, destinations: () => [], opts: { serves: () => true } } as unknown as PublicElevator,
  placements: () => [lectern],
  present,
})

describe('the quiet room lectern (Q163)', () => {
  it('in reach beside the lectern on deck 1, out of reach 3 m off or on another deck; at the prototype grade the room centre stands in', () => {
    const e = env()
    const [x, y, z] = lectern.at
    expect(interiorReach(e, { x: x + 1.2, y, z })?.id).toBe(LECTERN_ID)
    expect(interiorReach(e, { x: x + 3, y, z })).toBeUndefined()
    expect(interiorReach(e, { x: x + 1.2, y: deckFloorY(2), z })).toBeUndefined()
    expect(lecternSpot([])).toEqual({ x: quiet.x, y: deckFloorY(1), z: quiet.z })
  })

  it('the key asks how long: one hour, two hours, not now; the question is a utility, not a story branch', () => {
    const e = env()
    useInteriorPoint(e, LECTERN_ID, { x: 0, y: 6, z: 0 })
    expect(e.present).toHaveBeenCalledWith(quietQuestion())
    expect(quietQuestion().options.map((o) => o.text)).toEqual(['One hour', 'Two hours', 'Not now'])
    expect(QUIET_HOURS).toEqual([1, 2])
    expect(UTILITY_CHOICES).toContain(QUIET_CHOICE)
    const story = new StoryLog()
    checkPresented(quietQuestion(), story)
    expect(story.last ?? '').not.toMatch(/branch register/)
  })

  it('"One hour" moves the clock 60 min and "Two hours" 120 min, for the universe too (orbit and sky read it); "Not now" moves nothing', () => {
    for (const [opt, min] of [[0, 60], [1, 120], [2, 0]] as const) {
      const w = world(10)
      const t0 = w.time.t
      const m0 = w.clock.minutes
      expect(w.answer(opt)).toBe('handled')
      expect(w.clock.minutes - m0).toBe(min)
      expect(w.time.t - t0).toBe(min) // universe seconds: STATION_MIN_PER_UNIVERSE_S = 1
      if (min) expect(w.notice).toHaveBeenCalledWith('Quiet room', expect.stringContaining(w.clock.label()))
      else expect(w.notice).not.toHaveBeenCalled()
    }
  })

  it('two hours across the 14:00 guard change: the new pair is on post at once, the old pair is gone (no walk home, no lift arrival)', () => {
    const w = world(13, 30)
    const old = [...w.shifts.guards.values()] as unknown as Fake[]
    expect([...w.shifts.guards.keys()]).toEqual(['Guard A', 'Guard B'])
    w.answer(1)
    w.shifts.update()
    expect(w.clock.label()).toBe('Day 1 15:30')
    expect([...w.shifts.guards.keys()]).toEqual(['Guard C', 'Guard D'])
    for (const b of old) expect(w.crowd.pawns.includes(b)).toBe(false)
    const fresh = [...w.shifts.guards.values()] as unknown as Fake[]
    expect(fresh.every((b) => b.via === 'spawn')).toBe(true)
  })

  it('KNOWN POSITIVE: the same two hours without the jump mark walk the old pair home and bring the new one by the lift', () => {
    const w = world(13, 30)
    const old = [...w.shifts.guards.values()] as unknown as Fake[]
    w.clock.skip(120) // no markJumped
    w.shifts.update()
    for (const b of old) expect(b.reschedule).toHaveBeenLastCalledWith([{ leave: true }])
    expect(([...w.shifts.guards.values()] as unknown as Fake[]).every((b) => b.via === 'crowd')).toBe(true)
  })
})
