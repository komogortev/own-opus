/**
 * Interior round 2's interact points (owner playthrough notes 2026-12-05), wrapped round the interaction options like
 * the music room (`episodes/musicRoom.ts` `withMusicRoom`) and the ceiling stand: the nearest of these and the other
 * points is the point in reach; using one of these acts here, else the other point is used.
 *
 *  - The quiet room's lectern (Q163): "comes to the pedestal, presses E to skip time, reading the book". The interact
 *    key asks how long (one hour, two hours, not now: `choiceRouter.quietQuestion`); the answer skips the clock the way
 *    meditation does, so the shifts, the NPCs' plans, the orbit and the sky catch up as they do after meditation.
 *  - The public elevator (Q160): outside a door, "Call the elevator"; inside the car, "Choose a floor" (the floor
 *    question, `PublicElevator.floorQuestion`).
 */
import { TALK_REACH_M } from '@/episodes/interact'
import type { PromptPoint } from '@/episodes/dayCycle'
import type { Placement } from '@/entities'
import type { ChoicePresentedPayload } from '@/narrative/engine/types'
import { PAVILIONS } from '@/station/pavilions'
import { deckFloorY } from '@/station/sectorLayout'
import { ELEVATOR_FRONT, PublicElevator } from '@/station/publicElevator'
import type { Lift } from '@/station/Lift'
import { quietQuestion } from './choiceRouter'

export const LECTERN_ID = 'quiet-lectern'
export const LIFT_CALL_ID = 'lift-call'
export const LIFT_FLOOR_ID = 'lift-floor'
/** The reception lift, decks 0–1 (owner 2026-12-07: "functioning elevator on pressing E"): in the car, ride to the other deck. */
export const LIFT_RIDE_ID = 'lift-ride'
/** The lectern's instance id in the dressed quiet room (`station/rooms/deck1.ts` `QUIET_SPEC`, key `lectern`). */
export const LECTERN_INSTANCE = 'room:quiet:lectern'
/** He reads at the lectern from within this distance of it, m (it collides, so he stands beside it). */
export const LECTERN_REACH_M = 2.0

type Feet = { x: number; y: number; z: number }
type Point = PromptPoint & { d: number }

/** The lectern in the dressed room; at the prototype grade (no room dressing) the quiet room's centre. */
export function lecternSpot(placements: readonly Placement[]): { x: number; y: number; z: number } {
  const pl = placements.find((p) => p.id === LECTERN_INSTANCE)
  if (pl) return { x: pl.at[0], y: pl.at[1], z: pl.at[2] }
  const q = PAVILIONS.find((p) => p.id === 'quiet')!
  return { x: q.x, y: deckFloorY(q.deck), z: q.z }
}

export interface InteriorPointsEnv {
  elevator: PublicElevator
  /** The reception lift, decks 0–1 (`station/Lift.ts`); absent: no ride point. */
  lift?: Pick<Lift, 'onCar' | 'phase' | 'otherDeck' | 'go'>
  /** The dressed rooms' placements (the lectern's). */
  placements: () => readonly Placement[]
  /** Ask a question in the choice dialog. */
  present: (q: ChoicePresentedPayload) => void
}

/** Which of this round's points is in reach of `feet`, if any (the nearest). */
export function interiorReach(env: InteriorPointsEnv, feet: Feet): Point | undefined {
  const out: Point[] = []
  const lec = lecternSpot(env.placements())
  if (Math.abs(feet.y - lec.y) < 1.5) {
    const d = Math.hypot(feet.x - lec.x, feet.z - lec.z)
    if (d <= LECTERN_REACH_M) out.push({ id: LECTERN_ID, x: lec.x, y: lec.y, z: lec.z, r: LECTERN_REACH_M, speaker: 'Lectern', prompt: 'Read a while: let an hour or two pass', d })
  }
  const l = env.lift
  if (l && l.onCar(feet.x, feet.y, feet.z) && (l.phase === 'open' || l.phase === 'opening'))
    out.push({ id: LIFT_RIDE_ID, x: feet.x, y: feet.y, z: feet.z, r: 1, speaker: 'Lift', prompt: l.otherDeck === 0 ? 'Ride down to the underdeck' : 'Ride up to deck 1', d: 0 })
  const e = env.elevator
  if (e.onCar(feet.x, feet.y, feet.z)) {
    if (e.phase !== 'moving' && e.destinations().length) out.push({ id: LIFT_FLOOR_ID, x: feet.x, y: feet.y, z: feet.z, r: 1, speaker: 'Elevator', prompt: 'Choose a floor', d: 0 })
  } else {
    const deck = PublicElevator.deckOf(feet.y)
    const d = Math.hypot(feet.x - ELEVATOR_FRONT.x, feet.z - ELEVATOR_FRONT.z)
    if (deck !== undefined && d <= TALK_REACH_M && !e.isOpenAt(deck) && e.opts.serves(deck))
      out.push({ id: LIFT_CALL_ID, x: ELEVATOR_FRONT.x, y: deckFloorY(deck), z: ELEVATOR_FRONT.z, r: TALK_REACH_M, speaker: 'Elevator', prompt: 'Call the elevator', d })
  }
  return out.sort((a, b) => a.d - b.d)[0]
}

/** Use the point `id` (one of this round's). Returns a line for the story log. */
export function useInteriorPoint(env: InteriorPointsEnv, id: string, feet: Feet): string {
  if (id === LECTERN_ID) return env.present(quietQuestion()), 'quiet room: he opens the book'
  if (id === LIFT_FLOOR_ID) return env.present(env.elevator.floorQuestion()), 'elevator: which floor?'
  if (id === LIFT_RIDE_ID) return env.lift?.go() ? `lift: to deck ${env.lift.otherDeck}` : 'lift: already on its way'
  const deck = PublicElevator.deckOf(feet.y)
  return deck !== undefined && env.elevator.call(deck) ? `elevator: called to deck ${deck}` : 'elevator: does not stop here now'
}

export function withInteriorPoints<O extends { feet(): Feet; point(): Point | undefined; usePoint(): void; story: { say(t: string): void } }>(env: InteriorPointsEnv, o: O): O {
  let last: Point | undefined
  const own = new Set([LECTERN_ID, LIFT_CALL_ID, LIFT_FLOOR_ID, LIFT_RIDE_ID])
  return {
    ...o,
    point: () => {
      const other = o.point()
      const mine = interiorReach(env, o.feet())
      last = !mine ? other : !other || mine.d < other.d ? mine : other
      return last as Point | undefined
    },
    usePoint: () => {
      if (!last || !own.has(last.id)) return o.usePoint()
      o.story.say(useInteriorPoint(env, last.id, o.feet()))
    },
  }
}
