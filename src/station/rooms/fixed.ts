/**
 * Boxes the episodes own inside a room (they collide and carry story), by pavilion id: the dresser treats them like a
 * worn dressing's boxes (nothing stands within `OBSTACLE_GAP` unless an item says closer), and skins may cover them.
 */
import { SECTOR, SECTOR_BOXES, deckFloorY, type SectorBox } from '../sectorLayout'
import { QUARTERS_BED, QUARTERS_TABLE } from '../quarters'

/** The reception's built boxes on deck 1: the lift shaft's walls and the desk beside it (`sectorLayout.ts`). */
const RECEPTION_FIXED: readonly SectorBox[] = SECTOR_BOXES.filter((b) => {
  const y = deckFloorY(1)
  if (b.pavilion || b.center[1] < y || b.center[1] > y + 6) return false
  const l = SECTOR.lift
  const inShaft = b.kind === 'wall' && b.center[0] > l.x0 - 0.5 && b.center[0] < l.x1 + 0.5 && b.center[2] > l.z0 - 0.5 && b.center[2] < l.z1 + 0.5
  const desk = b.kind === 'prop' && b.center[0] > 3 && b.center[0] < 6 && b.center[2] > -63 && b.center[2] < -61.5
  return inShaft || desk
})

export const FIXED_BOXES: Readonly<Record<string, readonly SectorBox[]>> = {
  his: [QUARTERS_BED, QUARTERS_TABLE],
  rec: RECEPTION_FIXED,
}
