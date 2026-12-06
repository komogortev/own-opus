/**
 * The public elevator's shaft (interior round 2, Q160): footprint, door and its sector boxes. A leaf module (no import of
 * `sectorLayout.ts`, which builds these boxes into the station), so the layout and the ride (`publicElevator.ts`) can
 * both read it without a cycle. Heights come in as the deck pitch and slab.
 */
import type { Rect, SectorBox } from './sectorLayout'

/** Shaft footprint, station-local m (outer faces of its glass walls). */
export const ELEVATOR: Rect & { decks: readonly number[]; door: number; doorH: number } = { x0: -14, x1: -10, z0: -30, z1: -26, decks: [1, 2, 3], door: 2.0, doorH: 3.0 }
/** Door centre x (the north face's middle) and plane z. */
export const ELEVATOR_DOOR = { x: (ELEVATOR.x0 + ELEVATOR.x1) / 2, z: ELEVATOR.z1 }
/** Where he stands to call it: in front of the door. */
export const ELEVATOR_FRONT = { x: ELEVATOR_DOOR.x, z: ELEVATOR_DOOR.z + 1.2 }
/** Glass wall thickness, m. */
export const ELEVATOR_WALL = 0.12
const T = ELEVATOR_WALL
/** Inner footprint of the car. */
export const ELEVATOR_CAR = { x0: ELEVATOR.x0 + T, x1: ELEVATOR.x1 - T, z0: ELEVATOR.z0 + T, z1: ELEVATOR.z1 - T }
/** The shaft's slab hole on decks 2 and 3 (the car's footprint). */
export const ELEVATOR_HOLE: Rect = { x0: ELEVATOR.x0, x1: ELEVATOR.x1, z0: ELEVATOR.z0, z1: ELEVATOR.z1 }

/**
 * The shaft as sector boxes: glass on four sides from deck 1's floor to the roof slab, with a door gap on the north face
 * of every deck (a frame lintel and a lit strip over it), a frame post at each corner. The glass collides; the trim does not.
 */
export function elevatorBoxes(pitch: number, slab: number, decks: number): SectorBox[] {
  const deckFloorY = (d: number) => d * pitch
  const e = ELEVATOR
  const out: SectorBox[] = []
  const box = (kind: SectorBox['kind'], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, collide = true): SectorBox => ({
    kind,
    center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
    half: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2],
    collide,
    walkable: false,
  })
  const y0 = deckFloorY(e.decks[0])
  const yTop = deckFloorY(decks) - slab
  out.push(box('glass', e.x0, e.x1, y0, yTop, e.z0, e.z0 + T)) // south
  out.push(box('glass', e.x0, e.x0 + T, y0, yTop, e.z0, e.z1)) // west
  out.push(box('glass', e.x1 - T, e.x1, y0, yTop, e.z0, e.z1)) // east
  const dx0 = ELEVATOR_DOOR.x - e.door / 2
  const dx1 = ELEVATOR_DOOR.x + e.door / 2
  // North: the side panels full height; over each deck's door a panel from the door head to the next deck's floor.
  out.push(box('glass', e.x0, dx0, y0, yTop, e.z1 - T, e.z1))
  out.push(box('glass', dx1, e.x1, y0, yTop, e.z1 - T, e.z1))
  for (const d of e.decks) {
    const top = d === e.decks[e.decks.length - 1] ? yTop : deckFloorY(d + 1)
    out.push(box('glass', dx0, dx1, deckFloorY(d) + e.doorH, top, e.z1 - T, e.z1))
    out.push(box('frame', dx0 - 0.08, dx1 + 0.08, deckFloorY(d) + e.doorH, deckFloorY(d) + e.doorH + 0.14, e.z1 - T - 0.03, e.z1 + 0.03, false)) // lintel
    out.push(box('light', dx0, dx1, deckFloorY(d) + e.doorH + 0.14, deckFloorY(d) + e.doorH + 0.2, e.z1 - 0.02, e.z1 + 0.04, false)) // lit strip over the door
  }
  for (const [x, z] of [[e.x0, e.z0], [e.x1, e.z0], [e.x0, e.z1], [e.x1, e.z1]]) out.push(box('frame', x - 0.1, x + 0.1, y0, yTop, z - 0.1, z + 0.1, false)) // corner posts
  return out
}

