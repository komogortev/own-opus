/**
 * The cassette player on the interact key (pause world, owner 2026-12-14: "cassette should interact normally through
 * f"): P is the pause now, so the player is one more thing in reach of F. Walk up to it, the hint reads "F  Play the
 * tape" (or "Stop the tape" while it plays), F plays / stops it. R still rewinds (`Concert.key`).
 *
 * Only in the quarters: on the stage F already plays the tape as the Concert's own prompt (`PROMPT_POINTS.cassette`,
 * "Play the cassette?", `episodes/dayCycle.ts`), so the player there adds no second F target on the same spot.
 *
 * Wraps the interact key's options like the music room does (`episodes/musicRoom.ts` `withMusicRoom`): the point in
 * reach is the nearer of the scene's point and the player; using it, when it is the player, works the deck through the
 * concert (the same reach and story lines as the old key).
 */
import { DEVICE_REACH_M, type Concert } from './concert'
import { nearerPoint } from '@/episodes/musicRoom'
import type { InteractionOptions } from './interaction'

export const CASSETTE_POINT_ID = 'cassette-player'

type Feet = { x: number; y: number; z: number }
type Point = { id: string; d: number; prompt: string; speaker: string; x: number; y: number; z: number; r: number }

/** The player as a prompt point, when in reach of his chest (feet + 1 m); undefined without one or out of reach. */
export function cassettePoint(concert: Pick<Concert, 'cassette'>, feet: Feet): Point | undefined {
  const c = concert.cassette
  if (!c || c.device.place !== 'quarters') return undefined
  const d = c.device.distanceTo(feet.x, feet.y + 1, feet.z)
  if (d > DEVICE_REACH_M) return undefined
  const p = c.device.object.position
  const prompt = c.deck.playing ? 'Stop the tape' : 'Play the tape'
  return { id: CASSETTE_POINT_ID, d, prompt, speaker: 'Cassette player', x: p.x, y: p.y, z: p.z, r: DEVICE_REACH_M }
}

export function withCassette(concert: Pick<Concert, 'cassette' | 'key'>, o: InteractionOptions): InteractionOptions {
  let last: { id: string } | undefined
  return {
    ...o,
    point: () => (last = nearerPoint<NonNullable<ReturnType<InteractionOptions['point']>>>(o.point(), cassettePoint(concert, o.feet()))),
    usePoint: () => {
      if (last?.id !== CASSETTE_POINT_ID) return o.usePoint()
      const f = o.feet()
      concert.key('p', { x: f.x, y: f.y + 1, z: f.z })
    },
  }
}
