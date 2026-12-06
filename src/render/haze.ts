/**
 * Haze per place (ART-PROFILE P3: "haze is the open/closed dial", authored per place). Linear fog in a palette colour.
 * Used today by the dev asset gallery (each prop is shown in its place's haze); the station applies it per volume
 * when the polishing pass gets there. Values are tuned by eye in the gallery `[proposal]`.
 */
import { paint, type PaletteSlot } from './palette'

/** The story places a station prop stands in (SCENARIO §4b). */
export type PlaceId = 'gate' | 'archive' | 'observation' | 'route' | 'lab' | 'quarters' | 'office' | 'server'

export interface PlaceHaze {
  slot: PaletteSlot
  /** Fog starts, m from the camera. */
  near: number
  /** Fog is solid, m from the camera. */
  far: number
  /** Closed places haze in close; open ones far (P3). */
  mood: 'closed' | 'open'
}

export const PLACE_HAZE: Readonly<Record<PlaceId, PlaceHaze>> = {
  // the edge of the confinement: workaday, moderately open
  gate: { slot: 'haze.gate', near: 6, far: 26, mood: 'open' },
  // the record: a dusty, warm, closed room
  archive: { slot: 'haze.archive', near: 3, far: 14, mood: 'closed' },
  // the outside made vast: cool and far
  observation: { slot: 'haze.observation', near: 10, far: 45, mood: 'open' },
  // where the public passes: open
  route: { slot: 'haze.route', near: 8, far: 34, mood: 'open' },
  // the medical suite: clinical, cool, a closed room (scene detail grade slice 1) [proposal]
  lab: { slot: 'haze.lab', near: 4, far: 18, mood: 'closed' },
  // his quarters: warm, private, the most closed room he has (scene detail grade slice 2) [proposal]
  quarters: { slot: 'haze.quarters', near: 3, far: 15, mood: 'closed' },
  // the offices: a working room, closed, daylight-neutral (slice 4) [proposal]
  office: { slot: 'haze.office', near: 4, far: 18, mood: 'closed' },
  // the server room: cold and close (slice 4) [proposal]
  server: { slot: 'haze.server', near: 3, far: 12, mood: 'closed' },
}

export function hazeColor(place: PlaceId): number {
  return paint(PLACE_HAZE[place].slot)
}
