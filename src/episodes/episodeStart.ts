/**
 * Where HE stands when each episode starts (owner 2026-12-02: "the director places him at each episode's start
 * point", built with the Zoo). The director emits `episode_started`; the scene teleports the player here.
 *
 * Owner-named points: Opening = the lab bed, Zoo = inside the walls, Concert = the stage. Resident and Reception
 * are `[proposal]`: Resident = his quarters, facing the cassette player; Reception = the hall, on the cross-hall
 * aisle (kept clear of the reception's tables by the aisle rule). Positions are feet, station-local m; heading is
 * the direction he faces. Checked by `episodeStart.test.ts`: each point lies in the episode's volume, clear of
 * that episode's props and colliders, and the Zoo point inside the walls.
 */
import { deckFloorY } from '@/station/sectorLayout'
import { LAB_START, STAGE_Y } from '@/station/venueDressings'
import { QUARTERS_TABLE } from './cassetteDevice'
import type { DirectorEvents, EpisodeId } from '@/station/venueDirector'

export interface StartPoint {
  /** The volume he starts in (the matcher's volume for the episode, or the room inside the premises). */
  volume: string
  feet: [number, number, number]
  heading: [number, number, number]
  /** Owner-named (`stated`) or this build's choice (`proposal`). */
  basis: 'stated' | 'proposal'
}

const Y1 = deckFloorY(1)
const Y2 = deckFloorY(2)

export const EPISODE_START: Readonly<Record<EpisodeId, StartPoint>> = {
  // At the bed's foot, facing the bed and the staff across it (lab dressing: `LAB_START`, v3.2 lab pavilion).
  Opening: { volume: 'room-ne-a', feet: [LAB_START.x, Y2, LAB_START.z], heading: [0, 0, 1], basis: 'stated' },
  // His quarters, 2.2 m in front of the cassette player's table (`QUARTERS_TABLE`), facing it.
  Resident: { volume: 'room-nw-a', feet: [QUARTERS_TABLE.center[0], Y2, QUARTERS_TABLE.center[2] - 2.2], heading: [0, 0, 1], basis: 'proposal' },
  // The middle of the walled core, facing north.
  Zoo: { volume: 'atrium-hall', feet: [0, Y1, 0], heading: [0, 0, 1], basis: 'stated' },
  // On the cross-hall aisle, facing the lobby side where the guests come in.
  Reception: { volume: 'atrium-hall', feet: [-6.25, Y1, 10], heading: [0, 0, -1], basis: 'proposal' },
  // On the stage behind the device plinth (x 2, z 14.6), facing the audience (south).
  Concert: { volume: 'atrium-hall', feet: [2, STAGE_Y, 16], heading: [0, 0, -1], basis: 'stated' },
}

interface BusLike {
  on<K extends keyof DirectorEvents>(type: K, fn: (p: DirectorEvents[K]) => void): () => void
}

/** Teleports him on every `episode_started`; returns the unsubscribe. */
export function placeOnEpisodeStart(bus: BusLike, teleport: (feet: [number, number, number], heading: [number, number, number]) => void): () => void {
  return bus.on('episode_started', (p) => {
    const s = EPISODE_START[p.episode]
    teleport(s.feet, s.heading)
  })
}
