/**
 * The underdeck workshop (owner order O98, playthrough 2026-12-05 round 3: "the mechanic (Emil Strand) and the machines
 * move to the underdeck … reached by a technical door at the bottom of the lift; underdeck is underutilized"). The room
 * is a rectangle on deck 0 (`SECTOR.underdeck`, built by `sectorLayout.ts`), not a pavilion, so its furniture is placed
 * here in world coordinates, back to its walls, instead of through the room solver. The kit is the deck 1 workshop's
 * (O77 / Q40), moved down: two workbenches, the tool wall, a shelf, a stack of parts crates, his lockers and his cot
 * (O78: he lives there). Two of its nine colliding items stayed behind for the collider cap (ledger Q49: 400, at the cap):
 * the bench stool and the second crate stack. The deck 1 room became the music room (O97, `deck1.ts`).
 *
 * Mounted with the rooms (`mount.ts` `outdoorPlacements`), its own collider group; the colliding cuboids close their
 * cells on the crowd's grid like every room's. Every position is `[proposal]`.
 */
import type { EntityDef, Placement } from '@/entities'
import { SECTOR, UNDERDECK_DOOR, deckFloorY } from '../sectorLayout'
import { ROOM_DEFS } from './catalog'
import { footprint } from './solve'

export { UNDERDECK_DOOR }
export const UNDERDECK_GROUP = 'room:underdeck'

const W = SECTOR.underdeck
const T = SECTOR.wall / 2
const Y0 = deckFloorY(0)

/** Where the mechanic stands (O98): before his benches, facing the technical door. */
export const UNDERDECK_SPOTS = {
  mechanic: { x: -20.2, z: -60.4 },
} as const

type Wall = 'w' | 'n' | 's'
/** A wall's yaw for an item whose front (local −z) faces into the room. */
const YAW: Readonly<Record<Wall, number>> = { w: -Math.PI / 2, n: 0, s: Math.PI }

/** An item of `def` with its back to `wall`, `gap` m off it, centred at `along` (z on the west wall, x on the others). */
function againstWall(defs: ReadonlyMap<string, EntityDef>, key: string, def: string, wall: Wall, along: number, gap = 0.05): Placement {
  const d = defs.get(def)
  if (!d) throw new Error(`underdeck: no def ${def}`)
  const back = footprint(d).z1 + gap // the back (local +z) against the wall
  const at: [number, number, number] =
    wall === 'w' ? [W.x0 + T + back, Y0, along] : wall === 'n' ? [along, Y0, W.z1 - T - back] : [along, Y0, W.z0 + T + back]
  return { id: `room:underdeck:${key}`, def, at, yaw: YAW[wall], colliderGroup: UNDERDECK_GROUP }
}

/** The underdeck's furniture, world placements. */
export function underdeckPlacements(defs: readonly EntityDef[] = ROOM_DEFS): Placement[] {
  const byId = new Map(defs.map((d) => [d.def, d]))
  return [
    againstWall(byId, 'bench-1', 'amen.workbench', 'w', -63.1),
    againstWall(byId, 'bench-2', 'amen.workbench', 'w', -60.4),
    againstWall(byId, 'tools', 'amen.tool-wall', 'w', -57.4),
    againstWall(byId, 'shelf', 'med.shelf', 'n', -21.6),
    againstWall(byId, 'locker', 'amen.lockers', 'n', -19.0),
    againstWall(byId, 'crates', 'prop.cargo-stack.2', 's', -20.6, 0.2),
    againstWall(byId, 'cot', 'amen.cot', 's', -14.6, 0.1),
  ]
}

export const UNDERDECK_PLACEMENTS: readonly Placement[] = underdeckPlacements()
