/**
 * F12 (INBOX a41c9e60 d): an Opening started at night, when only the one on overnight duty is on board. The real
 * `StaffShifts` places the personnel and the real flow handler begins the lab interview.
 */
import { describe, expect, it, vi } from 'vitest'
import { PERSONNEL_IDS, staffPresent } from '@/episodes/personnel'
import { createEventBus, type DirectorEvents } from '@/station/venueDirector'
import { EpisodeFlow, type EpisodeFlowOptions } from './episodeFlow'
import { StaffShifts, type ShiftCrowd } from './staffShifts'
import { StoryLog } from './storyLog'
import { LabInterview } from '@/episodes/labInterview'

vi.mock('@/episodes/beep', () => ({ beep: vi.fn() }))

function openingAt(minutes: number, interview?: LabInterview) {
  let n = 0
  const pawns: { id: string; archetype: { id: string }; access: Set<string>; dress(): void }[] = []
  const make = (a: string) => {
    const p = { id: `npc${n++}`, archetype: { id: a }, access: new Set<string>(), dress() {}, face() {}, reschedule() {} }
    pawns.push(p)
    return p
  }
  const crowd = { pawns, spawn: (a: string) => make(a), spawnCrowd: () => [make('staff')], remove: () => {} }
  const story = new StoryLog()
  const clock = { minutes }
  let flow: EpisodeFlow | undefined
  const shifts = new StaffShifts({ crowd: crowd as unknown as ShiftCrowd, clock, story, beforePlace() {}, bindCast() {}, onPersonnelChange: () => flow?.personnelChanged() })
  const begin = vi.fn()
  const quiet = () => {}
  flow = new EpisodeFlow({
    dialog: { withdraw: quiet }, shifts, talk: { episodeStarted: quiet, breakStarted: quiet, ambient: quiet },
    interview: interview ?? { begin, stop: quiet }, director: { between: null, current: null, complete: quiet, resume: quiet },
    clock: { toNextMorning: quiet }, crowd, zoo: { episodeStarted: quiet, episodeEnded: quiet, breakStarted: quiet, stopArrivals: quiet },
    concert: { episodeStarted: quiet, playTape: quiet }, prompts: () => ({ setLive: quiet, liveIds: [] }), livePointsFor: () => [], story,
  } as unknown as EpisodeFlowOptions)
  const bus = createEventBus<DirectorEvents>()
  flow.wire(bus, createEventBus() as never)
  const start = () => bus.emit('episode_started', { index: 0, episode: 'Opening', volume: 'room-ne-a', t: 0 } as never)
  return { start, begin, shifts, clock }
}

describe('F12 an Opening restarted at night', () => {
  it('KNOWN POSITIVE: at 22:00 only one of the personnel is on board', () => {
    expect(PERSONNEL_IDS.filter((id) => staffPresent(id, 22 * 60))).toHaveLength(1)
  })

  it('restart at 22:00 does not throw; whoever is on board is interviewed under their own body', () => {
    for (let day = 0; day < 4; day++) {
      const t = openingAt(day * 1440 + 22 * 60) // each of the four nights of the rota
      expect(t.start).not.toThrow()
      const speakers = t.begin.mock.calls[0]![0] as { npcId: string }[]
      const here = [...t.shifts.staff.values()].map((b) => b.id)
      for (const s of speakers.filter((x) => !x.npcId.startsWith('away:'))) expect(here).toContain(s.npcId)
    }
  })

  it('with the Doctor off board it cannot end; in the morning she is back with her lines (merged with the long-stay fix)', () => {
    const asked: string[] = []
    let open = ''
    const interview = new LabInterview({ present: (p) => (asked.push(String(p.speakerId)), (open = p.choiceId)), endWhenHeard: true, goal: Infinity }) // as `openingInterview` (Q131)
    const t = openingAt(1440 + 22 * 60, interview) // the second night: not the Doctor's
    expect(t.shifts.staff.has('director')).toBe(false)
    t.start()
    const talkTo = (id: 'director' | 'historian' | 'technician') => {
      const body = t.shifts.staff.get(id)?.id
      for (let i = 0; i < 6 && body && interview.approach(body); i++) interview.answer(open, 0)
    }
    talkTo('historian')
    talkTo('technician')
    expect(interview.done).toBe(false)
    t.clock.minutes = 2 * 1440 + 8 * 60
    t.shifts.markJumped()
    t.shifts.update()
    talkTo('director')
    talkTo('historian')
    expect(asked.some((s) => s.startsWith('Doctor'))).toBe(true)
    expect(interview.done).toBe(true)
  })
})
