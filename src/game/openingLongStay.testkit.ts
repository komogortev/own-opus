/**
 * Headless long stay in the Opening (research 2026-12-04, `docs/research/opening-long-stay-2026-12-04.md`; test support,
 * not imported by the game). Real parts: Rapier, the venue colliders and gates, the NPC crowd and lift, the director,
 * the episode flow, the shifts, the station clock and the lab interview. Faked: the dialog overlay, the roam talk, the
 * Zoo and the Concert (none of them takes part in the Opening).
 */
import { Scene, Texture } from 'three'
import { LabInterview } from '@/episodes/labInterview'
import { StationClock } from '@/episodes/stationClock'
import type { PersonnelId } from '@/episodes/personnel'
import type { ChoicePresentedPayload } from '@/narrative/engine/types'
import { StationPhysics } from '@/station/StationPhysics'
import { SECTOR, SECTOR_BOXES, deckFloorY, probeGround } from '@/station/sectorLayout'
import { HULL_REACH } from '@/universe/stationShape'
import { LAB_DOOR, LAB_START } from '@/station/venueDressings'
import { PAVILIONS, inRoom } from '@/station/pavilions'
import { TALK_REACH_M } from '@/episodes/interact'
import { VenueScene } from '@/station/venueScene'
import { StationCrowd } from '@/station/npc/crowd'
import { mountStationProps } from '@/station/stationProps'
import type { NpcPawn } from '@/station/npc/NpcPawn'
import { syncNavDressings } from '@/station/navDressings'
import { EpisodeDirector, createEventBus, type DirectorEvents } from '@/station/venueDirector'
import { EpisodeFlow, type EpisodeFlowOptions } from './episodeFlow'
import { StaffShifts } from './staffShifts'
import { StoryLog } from './storyLog'

const DT = 1 / 60
const Y2 = deckFloorY(2)
/** A stretch of real time is stepped after each 07:00 / 19:00 boundary, s (leavers are out or `lost` well inside it). */
const SETTLE_S = 180

/** The deck 2 cells (1 m centres) he can walk to from where he wakes, as the gates and furniture stand now (the method of `venueGates.test.ts`). */
function reachableCells(physics: StationPhysics): [number, number][] {
  const walk = SECTOR_BOXES.filter((b) => b.walkable)
  const open = (x: number, z: number) => {
    const g = probeGround(walk, x, Y2 + 0.05, z, 0.3)
    return g.ground !== null && Math.abs(g.ground - Y2) < 0.3
  }
  const first: [number, number] = [Math.floor(LAB_START.x) + 0.5, Math.floor(LAB_START.z) + 0.5]
  const seen = new Set([first.join()])
  const out = [first]
  for (let i = 0; i < out.length; i++) {
    const [cx, cz] = out[i]
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n: [number, number] = [cx + dx, cz + dz]
      if (Math.abs(n[0]) > HULL_REACH || Math.abs(n[1]) > HULL_REACH || seen.has(n.join()) || !open(...n)) continue
      if ([0.5, 1.6].some((h) => physics.castDistance({ x: cx, y: Y2 + h, z: cz }, { x: dx, y: 0, z: dz }, 1) < 1)) continue
      seen.add(n.join())
      out.push(n)
    }
  }
  return out
}

export interface LabStay {
  interview: LabInterview
  shifts: StaffShifts
  clock: StationClock
  director: EpisodeDirector
  /** Station hours since the Opening began. */
  hours(): number
  /**
   * No meditation, up to `h` station hours into the stay (pace ×1: 1 s = 1 station minute). Fixed steps run for
   * `SETTLE_S` after every 07:00 / 19:00 boundary; the quiet rest of each half day is leapt without `markJumped`.
   */
  waitUntil(h: number): void
  /** M, yes: an hour passes at once (`StationModule` dialog submit: `clock.skip(), shifts.markJumped()`). */
  meditate(): void
  /** Bodies he can walk up to (within talk reach of a cell open to him) that hold an interview line. */
  askable(): NpcPawn[]
  /** He says yes to every line anyone in reach still has for him, until the Opening ends or nobody has one. */
  sayYes(): { done: boolean; yes: number }
  /** Where a body stands against the lab: inside the lab room, and metres from its street door. */
  place(p: NpcPawn): { inLab: boolean; fromDoor: number }
  crowd: StationCrowd
  /** For reports: who the interview holds against who is on board. */
  snapshot(): { hour: number; clock: string; yes: number; onShift: Record<string, string>; bodies: string[]; askable: string[] }
  dispose(): void
}

export async function labStay(): Promise<LabStay> {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const scene = new Scene()
  const venue = new VenueScene(physics, scene, new Texture())
  const props = mountStationProps(scene, venue.colliders, new Texture())
  const crowd = new StationCrowd(physics)
  const clock = new StationClock()
  const story = new StoryLog()
  const bus = createEventBus<DirectorEvents>()
  const shown: ChoicePresentedPayload[] = []
  const director = new EpisodeDirector({
    stage: venue,
    roster: { spawn: () => {}, release: () => {} },
    bus,
    breaks: true,
    sequence: ['Opening', 'Zoo'],
    durations: { Opening: Infinity },
    streamed: ['Opening', 'Zoo'],
  })
  // As `openingInterview` builds it (Q131): the greeting ends it; her detail is put at once.
  const interview = new LabInterview({ present: (p) => void shown.push(p), onComplete: () => director.complete(), endWhenHeard: true, goal: Infinity, followUps: true })
  const shifts = new StaffShifts({
    crowd,
    clock,
    story,
    beforePlace: () => syncNavDressings({ venue, crowd }),
    bindCast: () => {},
    onPersonnelChange: () => flow.personnelChanged(),
  })
  const flow: EpisodeFlow = new EpisodeFlow({
    dialog: { withdraw: () => {} },
    shifts,
    talk: { episodeStarted: () => {}, breakStarted: () => {}, ambient: () => false },
    interview,
    director,
    clock,
    crowd,
    zoo: { episodeStarted: () => {}, episodeEnded: () => {}, breakStarted: () => {} },
    concert: { episodeStarted: () => {} },
    prompts: () => ({ setLive: () => {}, liveIds: [] }),
    livePointsFor: () => [],
    story,
  } as unknown as EpisodeFlowOptions)
  flow.wire(bus, crowd.bus)
  director.start()

  const start = clock.minutes
  const hours = () => (clock.minutes - start) / 60
  const step = () => {
    clock.tick(DT)
    crowd.step(DT)
    shifts.update()
  }
  const settle = (s: number) => {
    for (let i = 0; i < s / DT; i++) step()
  }
  settle(1)

  let cells: [number, number][] | undefined
  const inReach = (p: NpcPawn) => {
    cells ??= reachableCells(physics) // the Opening's gates and dressings do not change while it runs
    const [x, y, z] = p.feet
    return Math.abs(y - Y2) < 2 && cells.some(([cx, cz]) => Math.hypot(cx - x, cz - z) <= TALK_REACH_M)
  }
  const askable = () => crowd.pawns.filter((p) => interview.has(p.id) && inReach(p))
  return {
    interview,
    shifts,
    clock,
    director,
    hours,
    waitUntil(h) {
      while (hours() < h) {
        const since = (hours() % 12) * 3600 / 60
        const quiet = Math.min(h, (Math.floor(hours() / 12) + 1) * 12 - 0.05)
        if (since > SETTLE_S && quiet - hours() > 0.1) clock.skip((quiet - hours()) * 60)
        step()
      }
    },
    meditate() {
      clock.skip()
      shifts.markJumped()
      step()
    },
    askable,
    crowd,
    place: (p) => ({
      inLab: inRoom(PAVILIONS.find((v) => v.id === 'lab')!, p.feet[0], p.feet[2]),
      fromDoor: Math.hypot(p.feet[0] - LAB_DOOR.x, p.feet[2] - LAB_DOOR.z),
    }),
    sayYes() {
      for (let guard = 0; guard < 20 && interview.isActive; guard++) {
        const body = askable()[0]
        if (!body || !interview.approach(body.id)) break
        interview.answer(shown[shown.length - 1]!.choiceId, 0)
      }
      return { done: interview.done, yes: interview.counts.yes }
    },
    snapshot() {
      return {
        hour: Math.round(hours() * 10) / 10,
        clock: clock.label(),
        yes: interview.counts.yes,
        onShift: Object.fromEntries([...shifts.staff].map(([id, b]) => [id as PersonnelId, b.id])),
        bodies: crowd.pawns.filter((p) => p.archetype.id === 'staff').map((p) => `${p.id} ${p.volume ?? '-'} ${p.state} (${p.feet.map((v) => v.toFixed(1)).join(',')})${interview.has(p.id) ? (inReach(p) ? ' HAS-LINE' : ' has-line-out-of-reach') : ''}`),
        askable: askable().map((p) => p.id),
      }
    },
    dispose() {
      crowd.dispose()
      props.dispose()
      venue.colliders.setClosedGates([])
      physics.dispose()
    },
  }
}
