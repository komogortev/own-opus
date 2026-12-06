/**
 * The ceiling switch on its stand (Q141, owner 2026-12-05): on the deck 3 terrace (`CEILING_STAND` in
 * `station/sectorLayout.ts`) a pedestal like the Zoo's; the interact key in reach flips the top floor's ceiling between
 * opaque and see-through to the sky. The same state as the C key (`StationLayer.ceilingTransparent`); nothing else
 * changes. Always live: deck 3 is reached only when its gate is open, so the stand needs no gate of its own.
 *
 * Wraps the interaction options like the music room does (`episodes/musicRoom.ts` `withMusicRoom`): the nearer of the
 * stand and the other points is the point in reach; using it flips the ceiling, else the other point is used.
 */
import { TALK_REACH_M } from '@/episodes/interact'
import type { PromptPoint } from '@/episodes/dayCycle'
import { CEILING_STAND, deckFloorY } from '@/station/sectorLayout'
import type { InteractionOptions } from './interaction'

export const CEILING_STAND_ID = 'ceiling-stand'

export interface Ceiling {
  ceilingTransparent: boolean
  setCeilingTransparent(on: boolean): void
}

/** The stand as a point in reach of `feet` (same deck, within talk reach), labelled by what pressing it does. */
export function ceilingStandReach(feet: { x: number; y: number; z: number }, open: boolean): (PromptPoint & { d: number }) | undefined {
  const y = deckFloorY(3)
  if (Math.abs(feet.y - y) >= 2) return undefined
  const d = Math.hypot(feet.x - CEILING_STAND.x, feet.z - CEILING_STAND.z)
  if (d > TALK_REACH_M) return undefined
  const prompt = open ? 'Close the ceiling' : 'Open the ceiling to the sky'
  return { id: CEILING_STAND_ID, y, x: CEILING_STAND.x, z: CEILING_STAND.z, r: TALK_REACH_M, speaker: 'Switch', prompt, d }
}

export function withCeilingStand(ceiling: Ceiling, o: InteractionOptions): InteractionOptions {
  let last: { id: string } | undefined
  return {
    ...o,
    point: () => {
      const other = o.point()
      const own = ceilingStandReach(o.feet(), ceiling.ceilingTransparent)
      last = !own ? other : !other || own.d < other.d ? own : other
      return last as ReturnType<InteractionOptions['point']>
    },
    usePoint: () => {
      if (last?.id !== CEILING_STAND_ID) return o.usePoint()
      ceiling.setCeilingTransparent(!ceiling.ceilingTransparent)
      o.story.say(`ceiling: ${ceiling.ceilingTransparent ? 'open to the sky' : 'closed'} (stand)`)
    },
  }
}
