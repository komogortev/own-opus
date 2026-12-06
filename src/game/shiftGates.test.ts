/**
 * Shift changes against closed gates (found by the research of 2026-12-04, `docs/research/opening-long-stay-2026-12-04.md`).
 * The gates collide, the NPC route planner does not know them: leavers walked into the lab door and arrivals into the
 * main gate, and both ended `lost`. The station's own people hold keys (`Archetype.keys`); the public and he do not.
 *
 * Real parts: Rapier, the venue colliders, gates and dressings, the NPC crowd and lift, the shifts. The clock is a plain
 * number held still while the bodies walk, so each boundary is crossed WITHOUT a time skip (a skip removes and places
 * bodies instantly, which hides the defect).
 */
import { Scene, Texture } from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { CAFE_SPOT, CREW, CREW_IDS, crewPresent, GUARD_PAIRS, placements, type Phase } from '@/episodes/personnel'
import { StationPhysics } from '@/station/StationPhysics'
import { SECTOR_BOXES } from '@/station/sectorLayout'
import { DRESSING_DEFAULTS } from '@/station/venueDressings'
import { VenueScene } from '@/station/venueScene'
import { GATE_SETS, type GateSetId } from '@/station/venueGates'
import { closePropCells, mountStationProps } from '@/station/stationProps'
import { syncNavDressings } from '@/station/navDressings'
import { StationCrowd } from '@/station/npc/crowd'
import type { NpcPawn } from '@/station/npc/NpcPawn'
import { StaffShifts } from './staffShifts'
import { StoryLog } from './storyLog'

const DT = 1 / 60
/** Simulated s the bodies get after a boundary: the longest walk (spawn room → lab, with the lift) fits well inside. */
const WALK_S = 200
const H = 60
const DAY = 24 * H

/** From day 1 13:00: guards, personnel + barista, guards, guards, personnel + barista, guards. */
const BOUNDARIES = [14 * H, 19 * H, 22 * H, DAY + 6 * H, DAY + 7 * H, DAY + 14 * H]

/** Each gate set with the staging it runs with in the game (the phase the personnel are placed for, the hall's dressing). */
const CASES: [GateSetId, Phase, string | null][] = [
  ['lab-only', 'Opening', null],
  ['premises', 'Roam', null],
  ['premises+obs', 'Roam', null],
  ['visit', 'Reception', 'reception'],
  ['visit', 'Concert', 'concert'],
  ['visit+obs', 'Zoo', 'zoo'],
  ['open', 'Roam', null],
]

let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  dispose = undefined
})

const onShift = (s: StaffShifts) => [...s.staff.values(), ...s.guards.values(), ...s.crew.values(), s.barista!.body]
/** The outgoing are gone and the incoming have left the arrivals' side (a `lost` body never settles). */
const settled = (crowd: StationCrowd, s: StaffShifts) =>
  crowd.pawns.every((p) => onShift(s).includes(p)) &&
  [...s.staff.values(), s.barista!.body].every((p) => p.state === 'dwell' || p.loop) &&
  [...s.guards.values()].every((g) => g.volume !== 'spawn-room' && g.volume !== 'lobby')

async function station(set: GateSetId, phase: Phase, hall: string | null) {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const scene = new Scene()
  const venue = new VenueScene(physics, scene, new Texture())
  const props = mountStationProps(scene, venue.colliders, new Texture())
  const crowd = new StationCrowd(physics)
  closePropCells(crowd.nav, props)
  venue.applyGateSet(set)
  for (const [slot, id] of Object.entries(DRESSING_DEFAULTS)) venue.setDressing(slot, slot === 'atrium-hall' && hall ? hall : id)
  const clock = { minutes: 13 * H }
  const shifts = new StaffShifts({ crowd, clock, story: new StoryLog(), beforePlace: () => syncNavDressings({ venue, crowd }), bindCast: () => {}, onPersonnelChange: () => {} })
  shifts.place(phase, 'instant')
  shifts.update()
  dispose = () => {
    crowd.dispose()
    props.dispose()
    venue.colliders.setClosedGates([])
    physics.dispose()
  }
  const walk = (s: number) => {
    for (let i = 0; i < s / DT; i++) crowd.step(DT)
  }
  walk(2)
  return {
    venue,
    crowd,
    shifts,
    walk,
    /** The clock reaches `minutes` without a skip, and the bodies get up to `WALK_S` to leave and arrive. */
    cross(minutes: number) {
      clock.minutes = minutes
      shifts.update()
      for (let s = 0; s < WALK_S; s++) {
        walk(1)
        if (settled(crowd, shifts)) break
      }
    },
  }
}

const describeBody = (p: NpcPawn) => `${p.id} ${p.archetype.id} ${p.volume ?? '-'} ${p.state} (${p.feet.map((v) => v.toFixed(1)).join(',')}) ${p.lastFailure}`
const label = (minutes: number) => `day ${Math.floor(minutes / DAY) + 1} ${String(Math.floor((minutes % DAY) / H)).padStart(2, '0')}:00`

describe('KNOWN POSITIVE: without keys the closed gates still stop a body', () => {
  it('lab-only: guards stripped of their keys end lost at the main gate on the next shift change', async () => {
    const t = await station('lab-only', 'Opening', null)
    const spawn = t.crowd.spawn.bind(t.crowd)
    t.crowd.spawn = (...a) => {
      const p = spawn(...a)
      p.walker.mover.holdsKeys = false
      return p
    }
    for (const p of t.crowd.pawns) p.walker.mover.holdsKeys = false
    t.cross(14 * H)
    expect(t.crowd.pawns.filter((p) => p.archetype.id === 'guard' && p.state === 'lost')).toHaveLength(4)
  }, 120_000)

  it('the public holds none: a visitor sent through the closed main gate ends lost', async () => {
    const t = await station('premises', 'Roam', null)
    const [v] = t.crowd.arrivals(1)
    t.walk(WALK_S)
    expect(v!.state).toBe('lost')
  }, 120_000)
})

describe('shift changes with the gates of each set closed', () => {
  it('every gate set is covered', () => {
    expect([...new Set(CASES.map(([s]) => s))].sort()).toEqual(Object.keys(GATE_SETS).sort())
  })

  it.each(CASES)('%s (%s): nobody ends lost, the outgoing are gone, the incoming reach their posts', async (set, phase, hall) => {
    const t = await station(set, phase, hall)
    const posts = placements(phase)
    for (const at of BOUNDARIES) {
      t.cross(at)
      const when = label(at)
      const lost = t.crowd.pawns.filter((p) => p.state === 'lost').map(describeBody)
      expect(lost, `${when}: lost bodies`).toEqual([])
      const kept = onShift(t.shifts)
      expect(t.crowd.pawns.filter((p) => !kept.includes(p)).map(describeBody), `${when}: still here after their shift`).toEqual([])
      expect(t.shifts.guards.size, when).toBe(GUARD_PAIRS[0].length)
      const away = (p: NpcPawn, to: readonly number[]) => Math.hypot(p.feet[0] - to[0], p.feet[2] - to[2]) > 2 || Math.abs(p.feet[1] - to[1]) > 1
      for (const [id, body] of t.shifts.staff) if (!posts[id].round) expect(away(body, posts[id].at), `${when}: ${id} not at the post: ${describeBody(body)}`).toBe(false)
      expect(away(t.shifts.barista!.body, CAFE_SPOT.at), `${when}: barista not at the café: ${describeBody(t.shifts.barista!.body)}`).toBe(false)
      // The crew (O73 O76 O78): on board by their hours, each at the post.
      expect([...t.shifts.crew.keys()].sort(), when).toEqual(CREW_IDS.filter((id) => crewPresent(id, at)).sort())
      for (const [id, body] of t.shifts.crew) expect(away(body, CREW[id].post().at), `${when}: ${id} not at the post: ${describeBody(body)}`).toBe(false)
      for (const g of t.shifts.guards.values()) expect(['spawn-room', 'lobby'], `${when}: guard still outside: ${describeBody(g)}`).not.toContain(g.volume)
    }
  }, 300_000)
})
