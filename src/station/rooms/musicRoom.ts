/**
 * The music room's instruments as the room dresses them (owner order O97, playthrough 2026-12-05 round 3): which items
 * of the deck 1 music room (pavilion `work`, `deck1.ts` `MUSIC_SPEC`) are playable, and where he stands to play each:
 * in front of it, on its front side (local −z). The play itself (the tunes, the recording onto the cassette) is
 * `episodes/musicRoom.ts`; station sits below episodes (import direction M0), so the spots are computed here.
 */
import type { Placement } from '@/entities'

/** The pavilion the music room is (the deck 1 workshop until O97). */
export const MUSIC_ROOM = 'work'

/** The playable instruments: their room item key (`room:work:<key>`) → how far before it he stands, m `[proposal]`. */
export const PLAY_OUT: Readonly<Record<string, number>> = { piano: 1.05, chimes: 0.85, violin: 0.6, drum: 0.65 }
export type InstrumentId = 'piano' | 'chimes' | 'violin' | 'drum'

/** Where he stands to play an instrument: world x, feet y, z. */
export interface InstrumentSpot {
  id: string
  x: number
  y: number
  z: number
}

/** The play spots of the instruments among `placements` (the solved rooms'; any frame-free world placement list). */
export function instrumentSpots(placements: readonly Placement[]): InstrumentSpot[] {
  const out: InstrumentSpot[] = []
  for (const pl of placements) {
    const m = /^room:work:([a-z]+)$/.exec(pl.id)
    if (!m || !(m[1] in PLAY_OUT)) continue
    const yaw = pl.yaw ?? 0
    const d = PLAY_OUT[m[1]]
    out.push({ id: m[1], x: +(pl.at[0] - Math.sin(yaw) * d).toFixed(3), y: pl.at[1], z: +(pl.at[2] - Math.cos(yaw) * d).toFixed(3) })
  }
  return out
}
