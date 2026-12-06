/**
 * The director's `Roster`, backed by the slice 2 `StationCrowd` (EPISODES §4f).
 *
 * `[proposal]` placeholders until the content pack names its cast:
 *  - 'premises' (resident episodes) = residents on the deck 2 street (`street-d2`, his common floor);
 *  - a private volume (the opening's lab) = residents placed there;
 *  - any other volume = visitors placed in that volume's floor/gallery zones;
 *  - casting: the first residents spawned play the pack's resident characters in order, the first visitor
 *    of a visit plays its visiting character. Bodies are re-cast on every spawn.
 */
import type { Roster } from '@/station/venueDirector'
import type { ArchetypeId } from '@/station/npc/archetypes'
import { PUBLIC_ROUTE } from '@/station/npc/routes'
import { SECTOR_VOLUMES } from '@/station/venues'
import type { EpisodeWiring } from './wireEpisodes'

export interface CrowdLike {
  spawnCrowd(
    volumeId: string,
    headcount: [number, number],
    o?: { mix?: Partial<Record<ArchetypeId, number>>; zones?: ('floor' | 'gallery')[]; access?: readonly string[] },
  ): { id: string }[]
  clear(): void
  /** With these, `release()` removes only what the roster brought plus the public, so the station's own people
   * (personnel, guards on shift: owner 2026-12-02) stay across episodes. Without them it clears everyone. */
  readonly pawns?: readonly { id: string; archetype: { id: string } }[]
  remove?(p: { id: string }): void
}

export interface CastList {
  residents: readonly string[]
  visitors: readonly string[]
}

export const PREMISES_FLOOR = 'street-d2'

export function crowdRoster(crowd: CrowdLike, wiring: Pick<EpisodeWiring, 'bind' | 'cast'>, cast: CastList, log?: string[]): Roster {
  const brought = new Set<string>()
  return {
    spawn(volumeId, headcount, o) {
      // The director says who comes (a visit = visitors); without it, a private volume means residents.
      const residents = o ? !o.visitors : volumeId === 'premises' || SECTOR_VOLUMES.find((v) => v.id === volumeId)?.access === 'private'
      const where = volumeId === 'premises' ? PREMISES_FLOOR : volumeId
      // Visitors sent where the public route never goes (the Zoo's top floor) are let in for this visit.
      const extra = !residents && !PUBLIC_ROUTE.includes(where) ? [where] : []
      const bodies = crowd.spawnCrowd(where, [headcount, headcount], {
        mix: residents ? { resident: 1 } : { visitor: 1 },
        ...(o?.zones ? { zones: [...o.zones] } : {}),
        ...(extra.length ? { access: extra } : {}),
      })
      for (const b of bodies) brought.add(b.id)
      const roles = residents ? cast.residents : cast.visitors
      bodies.slice(0, roles.length).forEach((b, i) => wiring.bind(b.id, roles[i]))
      log?.push(`spawn ${bodies.length}/${headcount} in ${where}; cast ${Math.min(bodies.length, roles.length)}`)
    },
    release() {
      if (crowd.pawns && crowd.remove) {
        for (const b of [...crowd.pawns]) if (brought.has(b.id) || b.archetype.id === 'visitor') crowd.remove(b)
      } else crowd.clear()
      brought.clear()
      wiring.cast.clear()
      log?.push('release')
    },
  }
}
