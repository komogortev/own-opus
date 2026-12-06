/**
 * The worn dressings' furniture closes its cells on the NPC grid (moved out of `StationModule`, Reception scene pass
 * 2026-12-04, to keep the module under its line ratchet). 2026-12-02: the historian, starting inside the lab's curtained
 * bed bay, clipped the curtain's end on every route out and ended `lost`; the grid knew only the station.
 */
import { DRESSINGS } from './venueDressings'
import { deckAt } from './sectorLayout'
import type { StationLayer } from './StationLayer'

/** Set each worn dressing's colliding boxes as one block group on the crowd's grid (`dressing:<slot>`). */
export function syncNavDressings(layer: Pick<StationLayer, 'venue' | 'crowd'>): void {
  for (const [slot, id] of Object.entries(layer.venue.worn)) {
    const boxes = id ? (DRESSINGS[id]?.boxes ?? []) : []
    layer.crowd.nav.setBlocks(
      `dressing:${slot}`,
      boxes
        .filter((b) => b.collide)
        .map((b) => ({
          deck: deckAt(b.center[1] - b.half[1]),
          rect: { x0: b.center[0] - b.half[0], x1: b.center[0] + b.half[0], z0: b.center[2] - b.half[2], z1: b.center[2] + b.half[2] },
        })),
    )
  }
}
