/**
 * The station's personnel (owner 2026-12-02, [stated] roles; spots, lines and shifts `[proposal]`):
 *  - the Doctor: medical degree, responsible for the whole project, the station's director;
 *  - the First assistant: technical: station maintenance, every mechanism, the apparatus that makes bodies;
 *  - the Second assistant: historian: mental mapping, injecting memory into the persona;
 *  - the Third assistant does not exist: only references to him (nobody knows him or acknowledges him);
 *  - the Fourth assistant: public relations;
 *  - guards on rotating shifts who leave the station and come back (the people round him have lives of their own).
 * Each does what is expected of them per phase: the Opening (the Doctor and the historian in the lab greet and
 * introduce him; the technician is out on her maintenance round, O42), the free roam, the Zoo, the Reception, the Concert.
 */
import { NAMED_CAST } from '@/characters/cast'
import type { Stop } from '@/station/npc/NpcPawn'
import { deckFloorY } from '@/station/sectorLayout'
import { PAVILIONS, toWorld } from '@/station/pavilions'
import { GREETER } from '@/station/greeter'
import { DECK1_SPOTS } from '@/station/rooms/deck1'
import { UNDERDECK_DOOR, UNDERDECK_SPOTS } from '@/station/rooms/underdeck'
import { ARCHETYPES } from '@/station/npc/archetypes'
import { LAB_BED, LAB_START, RECEPTION_BUFFET_FRONT, STAFF_SEATS, STAGE_FOCUS, STAGE_PLINTH, STAGE_Y } from '@/station/venueDressings'
import { playable, STAFF_LINES, type Line, type TalkPhase } from '@/narrative/content/staffLines'
import { hasIntents, INTENTS } from '@/narrative/content/intents'
import type { Substrate } from '@/narrative/engine/types'

const Y1 = deckFloorY(1)
const Y2 = deckFloorY(2)
const Y3 = deckFloorY(3)
type Vec3 = [number, number, number]

export type PersonnelId = 'director' | 'technician' | 'historian' | 'pr'
export type { Phase } from '@/narrative/content/staffLines'
import type { Phase } from '@/narrative/content/staffLines'

export interface Person {
  id: PersonnelId
  /** Shown as the dialog's speaker. */
  title: string
  role: string
  /** The narrative character the body plays (its own `CastId`; N4 retired the sample pack's ids). */
  cast?: string
}

export const PERSONNEL: Readonly<Record<PersonnelId, Person>> = {
  director: { id: 'director', title: NAMED_CAST.director.title, role: 'station director, medical lead of the project', cast: 'director' },
  technician: { id: 'technician', title: NAMED_CAST.technician.title, role: 'technical: maintenance, mechanisms, the body apparatus', cast: 'technician' },
  historian: { id: 'historian', title: NAMED_CAST.historian.title, role: 'historian: mental mapping, memory injection', cast: 'historian' },
  pr: { id: 'pr', title: NAMED_CAST.pr.title, role: 'public relations', cast: 'pr' },
}
export const PERSONNEL_IDS = Object.keys(PERSONNEL) as PersonnelId[]

/** Where someone is in a phase: one spot (a volume + a point), or a round they walk. */
export interface Placement {
  volume: string
  at: Vec3
  /** A loop of stops (maintenance, patrol); the body starts at `at`. */
  round?: Stop[]
  /** Face this (x, z) once there. */
  face?: readonly [number, number]
  /** Sit there (the Concert's front row). */
  seated?: boolean
  /** Placed, never walked: a spot the NPC grid does not reach (the stage). */
  stay?: boolean
}

const spot = (volume: string, at: Vec3): Placement => ({ volume, at })
/** The technician's maintenance round: lift lobby side, the deck 2 streets, the lab block side `[proposal]`. */
export const MAINTENANCE_ROUND: Stop[] = [
  { volume: 'common-floor', at: [0, Y1, -46], dwell: [15, 30] },
  { volume: 'street-d2', at: [22, Y2, -22], dwell: [15, 30] },
  { volume: 'street-d2', at: [-22, Y2, 22], dwell: [15, 30] },
  { volume: 'street-d2', at: [22, Y2, 22], dwell: [15, 30] },
]
const maintenance = (): Placement => ({ volume: 'common-floor', at: [0, Y1, -46], round: MAINTENANCE_ROUND })

/** Offices `[proposal]` (layout v3.2): the Doctor and the PR in the offices pavilion (room-se-b), the historian in the archive (room-se-a). */
const OFFICE = {
  director: spot('room-se-b', [21, Y2, -39]),
  pr: spot('room-se-b', [23, Y2, -40.5]),
  historian: spot('room-se-a', [33, Y2, -33]),
}
/** Round the lab bed (`LAB_BED`, the v3.2 lab pavilion) `[proposal]`. */
const BED = LAB_BED

/**
 * Per phase. The Opening: the technician is on her maintenance round, not in the lab (owner 2026-12-05, O42 / ledger
 * Q25; it supersedes 2026-12-02's "may or may not be", which was a coin toss here).
 */
export function placements(phase: Phase): Record<PersonnelId, Placement> {
  switch (phase) {
    case 'Opening': {
      // Opening pass S-A (2026-12-04), all facing him (before: one side-on, one with his back to him): the Doctor at the
      // bed's near side, in talk reach of where he wakes (she speaks first); the historian across the bed on its far side;
      // the technician out on her round (O42). Not at the bed's head: on the NPC grid's 1 m cells it is an island (in the
      // pane the historian stood there "lost" when the roam called him to the archive).
      const him = [LAB_START.x, LAB_START.z] as const
      const lab = (at: Vec3): Placement => ({ volume: 'room-ne-a', at, face: him })
      return {
        director: lab([BED.x - 1.1, Y2, BED.z - 0.5]),
        historian: lab([BED.x + 2.0, Y2, BED.z + 0.5]),
        technician: maintenance(),
        pr: OFFICE.pr,
      }
    }
    case 'Roam':
      return { director: OFFICE.director, historian: OFFICE.historian, pr: OFFICE.pr, technician: maintenance() }
    case 'Zoo':
      // The Doctor and the PR watch the public watching him from the terrace; the historian from the balcony.
      return { director: spot('obs-deck', [-13.6, Y3, -3]), pr: spot('obs-deck', [-13.6, Y3, 3]), historian: spot('street-d2', [14, Y2, -6]), technician: maintenance() }
    case 'Reception': {
      // Scene pass S-A (2026-12-04): hosts at posts, not in a row on the aisle. The Doctor at the buffet; the fourth
      // assistant greets him from further down his aisle (4.4 m from the dismiss button: at 1.85 m their dialog took the
      // button's E); the historian and the technician at either end of the cross-hall walk, facing the room. Each spot is
      // on an aisle, so clear of the tables `[proposal]`.
      const post = (at: Vec3, face: readonly [number, number]): Placement => ({ volume: 'atrium-hall', at, face })
      return {
        director: post([RECEPTION_BUFFET_FRONT.x, Y1, RECEPTION_BUFFET_FRONT.z], [RECEPTION_BUFFET_FRONT.x, 0]),
        pr: post([-2, Y1, 6.42], [-6.25, 10]),
        historian: post([12, Y1, -10], [0, 0]),
        technician: post([-12, Y1, -10], [0, 0]),
      }
    }
    case 'Concert': {
      // Scene pass (owner pick S-A): the front row, the Doctor in the middle facing the plinth (his bow is in the
      // player's frame from the stage); the fourth assistant hosts on the stage beside the plinth, where the word is asked.
      const [west, centre, east] = STAFF_SEATS
      const seat = (at: Vec3): Placement => ({ volume: 'atrium-hall', at, face: STAGE_FOCUS, seated: true })
      // 1.6 m from his start on the stage (`EPISODE_START.Concert`), the cassette 1.4 m: while the host has the word for him she
      // wins E (a dialog counts 0.5 m nearer, `interact.ts` pickTarget); without one the cassette answers at once (INBOX c7e2a913).
      const host: Vec3 = [STAGE_PLINTH.x + 1.6, STAGE_Y, STAGE_PLINTH.z + 1.4]
      return { director: seat(centre), historian: seat(west), technician: seat(east), pr: { volume: 'atrium-hall', at: host, face: [STAGE_PLINTH.x, STAGE_PLINTH.z - 6], stay: true } }
    }
  }
}

/** Volumes the personnel may walk (their archetype's plus the offices, the lab and the terrace). */
export const PERSONNEL_ACCESS = ['room-ne-a', 'room-ne-b', 'room-n-a', 'room-n-b', 'room-se-a', 'room-se-b', 'obs-deck', 'common-floor', 'atrium-hall', 'street-d2', 'lobby']

// ─── What they say ───────────────────────────────────────────────────────────
// The text lives in `src/narrative/content/staffLines.ts`, keyed by CastId and phase; these two views feed the scene.

export type { Line } from '@/narrative/content/staffLines'

/** The Opening: the Doctor greets and introduces, the historian introduces themself (the technician is on her round, O42). */
export const OPENING_LINES: Readonly<Partial<Record<PersonnelId, Line[]>>> = playableByStaff('Opening')

/** Free roam: one exchange each, met anywhere he can go (owner: "additional conversation"). */
export const ROAM_LINES: Readonly<Record<PersonnelId, Line[]>> = playableByStaff('Roam') as Record<PersonnelId, Line[]>

/**
 * A phase's lines that can be played now (lines resting on an open owner decision stay out). A phase in the intent table
 * (Q131: the Opening, the first roam) plays its rows' pools only.
 */
export function playableByStaff(phase: TalkPhase, substrate?: Substrate): Partial<Record<PersonnelId, Line[]>> {
  const out: Partial<Record<PersonnelId, Line[]>> = {}
  for (const id of PERSONNEL_IDS) {
    const lines = playable(hasIntents(phase) ? INTENTS[phase][id]?.pool : STAFF_LINES[phase][id], substrate)
    if (lines.length) out[id] = lines
  }
  return out
}

/**
 * He is the only permanent inhabitant; everyone else comes in shifts (owner 2026-12-02). The personnel work day hours
 * `[proposal]`: in by the lift before the morning episode, out by the lift in the evening.
 */
export const STAFF_HOURS = { from: 7 * 60, to: 19 * 60 }
export const staffOnDuty = (minuteOfDay: number): boolean => {
  const m = ((minuteOfDay % 1440) + 1440) % 1440
  return m >= STAFF_HOURS.from && m < STAFF_HOURS.to
}

/** The day whose night it is (19:00 → 07:00 belongs to the day it started), or null in day hours. `total` = clock minutes. */
export function nightOf(total: number): number | null {
  const day = Math.floor(total / 1440) + 1
  const m = ((total % 1440) + 1440) % 1440
  if (m >= STAFF_HOURS.to) return day
  if (m < STAFF_HOURS.from) return day - 1
  return null
}

/** What the staff talk about at `total` clock minutes: after hours a roam's talk is the night line; episodes keep theirs. */
export function phaseForClock(phase: TalkPhase, total: number): TalkPhase {
  return nightOf(total) !== null && (phase === 'Roam' || phase === 'Roam2' || phase === 'Zoo') ? 'Night' : phase
}

/** One of the personnel stays every night (owner 2026-12-02): the Doctor first, then the assistants in turn (no third). */
export const NIGHT_ORDER: readonly PersonnelId[] = ['director', 'technician', 'historian', 'pr']
export const overnight = (night: number): PersonnelId => NIGHT_ORDER[(((night - 1) % NIGHT_ORDER.length) + NIGHT_ORDER.length) % NIGHT_ORDER.length]

/** Is this person on board at `total` clock minutes: everyone by day, at night only the one on overnight duty. */
export function staffPresent(id: PersonnelId, total: number): boolean {
  const n = nightOf(total)
  return n === null || overnight(n) === id
}

/** Baristas on 12-hour day and night shifts, three rotating so nobody works two in a row `[proposal]`. */
export const BARISTAS = ['Barista 1', 'Barista 2', 'Barista 3'] as const
export function baristaOn(total: number): (typeof BARISTAS)[number] {
  const n = nightOf(total)
  const day = n ?? Math.floor(total / 1440) + 1
  const shift = 2 * (day - 1) + (n === null ? 0 : 1)
  return BARISTAS[shift % BARISTAS.length]
}
/**
 * A post inside pavilion `id`: on its door-to-centre axis, `t` of the way from the centre to the street door, facing the
 * door. By pavilion, never by fixed coordinates: the rooms move and are dressed by other work (`pavilions.ts`).
 */
export function pavilionPost(id: string, t = 0.35): Placement {
  const p = PAVILIONS.find((q) => q.id === id)
  if (!p) throw new Error(`no pavilion "${id}"`)
  const [x, z] = toWorld(p, 0, t * p.rz)
  const door = toWorld(p, 0, p.rz)
  return { volume: p.role.volume, at: [x, deckFloorY(p.deck), z], face: door }
}

/**
 * What a body posted at `p` may walk: a resident's volumes plus the post's own. A resident's access lacks some public
 * rooms (the minibar): without it the planner finds no path into the post (pane 2026-12-05: the barista stood `lost`).
 */
export function postAccess(p: Placement): string[] {
  return [...new Set([...ARCHETYPES.resident.access, p.volume])]
}

/** A post on a reserved deck 1 spot (`DECK1_SPOTS`, kept clear of furniture by the room solver), facing its room's door. */
function spotPost(s: { room: string; x: number; z: number }): Placement {
  const p = PAVILIONS.find((q) => q.id === s.room)!
  return { volume: p.role.volume, at: [s.x, deckFloorY(p.deck), s.z], face: toWorld(p, 0, p.rz) }
}

/** Where the barista works: behind the order counter of his café, the minibar (O75 O76; Q48 settled 2026-12-05). */
export const CAFE_SPOT: Placement = spotPost(DECK1_SPOTS.barista)

// ─── The crew (O73 O76 O78, ledger Q39 `[assumed]`) ─────────────────────────

/** People with a post who are not the personnel: they bark hearsay (`BARKS`), and have no phase dialogs. */
export type CrewId = 'receptionist' | 'mechanic' | 'clerk'

export interface CrewMember {
  id: CrewId
  role: string
  /** Where they stand. */
  post: () => Placement
  /** 'day' = in by the lift with the personnel (`STAFF_HOURS`); 'always' = lives on board (the mechanic, O78). */
  hours: 'day' | 'always'
}

export const CREW: Readonly<Record<CrewId, CrewMember>> = {
  // O73: the greeter at her desk outside the reception's main door; she tells him he cannot leave.
  receptionist: { id: 'receptionist', role: 'greeter at the hall desk: arrivals, and the one who says he cannot leave', post: () => ({ volume: 'common-floor', at: [GREETER.stand.x, Y1, GREETER.stand.z], face: GREETER.face }), hours: 'day' },
  // O78: "the floor's base mechanic … lives in the workshop, fixes things and maintains the steam room". O98 (round 3):
  // the workshop moved to the underdeck (deck 0, through the technical door at the bottom of the lift).
  mechanic: {
    id: 'mechanic',
    role: 'base mechanic: repairs, the steam room; lives in the underdeck workshop',
    post: () => ({ volume: 'underdeck-workshop', at: [UNDERDECK_SPOTS.mechanic.x, deckFloorY(0), UNDERDECK_SPOTS.mechanic.z], face: [UNDERDECK_DOOR.x, UNDERDECK_DOOR.z] }),
    hours: 'always',
  },
  // O76: a person responsible for the gift shop, to talk to (no till: payment is cashless and automated).
  clerk: { id: 'clerk', role: 'gift shop clerk', post: () => spotPost(DECK1_SPOTS.clerk), hours: 'day' },
}
export const CREW_IDS = Object.keys(CREW) as CrewId[]

/** Is this crew member on board at `total` clock minutes. */
export function crewPresent(id: CrewId, total: number): boolean {
  return CREW[id].hours === 'always' || nightOf(total) === null
}

// ─── Guards on shifts ────────────────────────────────────────────────────────

/** Three 8-hour shifts, two guards each `[proposal]`. */
export const SHIFTS = [
  { id: 'early', from: 6 * 60, guards: ['Guard A', 'Guard B'] },
  { id: 'late', from: 14 * 60, guards: ['Guard C', 'Guard D'] },
  { id: 'night', from: 22 * 60, guards: ['Guard E', 'Guard F'] },
] as const

/** The guard pairs; which pair takes which shift rotates every station day (owner 2026-12-02: overnight shifts rotate). */
export const GUARD_PAIRS = [
  ['Guard A', 'Guard B'],
  ['Guard C', 'Guard D'],
  ['Guard E', 'Guard F'],
] as const
/** The shift on at `total` clock minutes and its pair; the station day turns over at 06:00 (a night counts to its evening). */
export function guardsOn(total: number): { id: string; guards: readonly string[] } {
  const sh = shiftAt(total)
  const day = Math.floor((total - SHIFTS[0].from) / 1440) + 1
  const i = SHIFTS.indexOf(sh)
  return { id: sh.id, guards: GUARD_PAIRS[(((i + day - 1) % 3) + 3) % 3] }
}

export function shiftAt(minuteOfDay: number): (typeof SHIFTS)[number] {
  const m = ((minuteOfDay % 1440) + 1440) % 1440
  if (m >= SHIFTS[2].from || m < SHIFTS[0].from) return SHIFTS[2]
  return m >= SHIFTS[1].from ? SHIFTS[1] : SHIFTS[0]
}

/** Each guard's patrol (by position in the shift) `[proposal]`: the lobby door ↔ the hall's south side; the deck 2 street. */
export const PATROLS: readonly Stop[][] = [
  [
    { volume: 'common-floor', at: [3, Y1, -47], dwell: [20, 40] },
    { volume: 'atrium-hall', at: [-14, Y1, -16], dwell: [10, 20] },
    { volume: 'atrium-hall', at: [14, Y1, -16], dwell: [10, 20] },
  ],
  [
    { volume: 'street-d2', at: [32, Y2, 22], dwell: [20, 40] },
    { volume: 'street-d2', at: [-32, Y2, 22], dwell: [20, 40] },
    { volume: 'street-d2', at: [0, Y2, -22], dwell: [10, 20] },
  ],
]
