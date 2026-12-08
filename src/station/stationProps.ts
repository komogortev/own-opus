/**
 * Toy-assets props placed in the station (slice toy-assets): a guard post beside the main gate and a cargo stack in the
 * spawn room (the dock the public route starts from), and the dock door on the spawn room's south wall (O59). Built through `EntityWorld` from the Spec B defs in
 * `entities/defs/stationProps.ts`, with the station's shared toon ramp, colliders through the venue's `VenueColliders`
 * (their own groups, `prop:*`). Positions are `[proposal]`, checked in the pane; E3/E4 move them into dressings and
 * scenario descriptors. `closePropCells` closes the cells under their colliders on the crowd's grid (before it, a pawn
 * sent behind the cargo stack wedged against it and ended `lost`).
 * Slice asset-quality: built with the prop look (`render/propLook.ts`) and the defs' micro-detail.
 */
import type { Scene, Texture } from 'three'
import { EntityWorld, createPalette, type ColliderPort, type Placement } from '@/entities'
import { cargoStack, dockDoor, guardPost } from '@/entities/defs/stationProps'
import { PALETTE } from '@/render/palette'
import { PROP_LOOK_T2 } from '@/render/propLook'
import { GREETER_DESK_PLACEMENT, greeterDesk } from './greeter'
import { BODY_BAND, type NavGrid } from './npc/navGrid'
import { DOCK_DOOR_GAP, SECTOR, boxFootprint, deckAt, deckFloorY } from './sectorLayout'

const Y0 = deckFloorY(0)
const Y1 = deckFloorY(1)

/** The dock door's foot centre (O59): against the spawn room's south wall, east of the lift shaft `[proposal]`. */
export const DOCK_DOOR = { x: DOCK_DOOR_GAP.x, z: SECTOR.spawnRoom.z0 + SECTOR.wall / 2 + 0.25 }

export const STATION_PROP_PLACEMENTS: readonly Placement[] = [
  // Beside the main gate (the reception's north door), on the hall side; it faces the passage (front = −x).
  { id: 'prop:guard-post', def: 'prop.guard-post.booth', at: [5.5, Y1, SECTOR.lobby.z1 + 2.5], yaw: Math.PI / 2 },
  // The spawn room's west corner, clear of the lift and the spawn point: supplies come in with the visitors.
  { id: 'prop:cargo-dock', def: 'prop.cargo-stack.2', at: [-7.5, Y0, -65.5], yaw: 0.35 },
  // The dock door (owner O59): the spawn room's way to the outside, on its south wall (toward the hull), east of the
  // lift shaft so it is seen from the lift's door. Since 2026-12-07 its opening is real: the sliding door `dock` runs in
  // the wall's gap (`doors.ts`) and the frame dresses it (no leaves of its own). Front faces +z (into the room).
  { id: 'prop:dock-door', def: 'prop.dock-door', at: [DOCK_DOOR.x, Y0, DOCK_DOOR.z], yaw: Math.PI },
  // The greeter's desk (owner O73): outside the reception's main door, the passage's west side (`greeter.ts`).
  GREETER_DESK_PLACEMENT,
]

export function mountStationProps(scene: Scene, colliders: ColliderPort, ramp: Texture): EntityWorld {
  const world = new EntityWorld({
    scene,
    palette: createPalette({ slots: PALETTE, ramp }),
    defs: [guardPost({ barrier: false }), cargoStack({ tier: 2 }), dockDoor(), greeterDesk()],
    colliders,
    // slice asset-quality: chamfered edges, faceted shading, rim (no draw call added); asset-t2: baked corner AO
    look: PROP_LOOK_T2,
  })
  world.build(STATION_PROP_PLACEMENTS)
  return world
}

/**
 * Closes the cells under the props' colliders on the crowd's grid (block group `props`). Only the cuboids that reach
 * into the body band count, as for the sector boxes: the guard post's roof is wider than its booth and walls nothing.
 * A turned cuboid closes the axis-aligned rectangle round it. The room dressings use it too, under the key `rooms`.
 */
export function closePropCells(nav: NavGrid, props: Pick<EntityWorld, 'colliderBoxes'>, key = 'props'): void {
  nav.setBlocks(
    key,
    props.colliderBoxes().flatMap((b) => {
      const lo = b.center[1] - b.half[1]
      const deck = deckAt(lo)
      const y = deckFloorY(deck)
      const inBand = b.center[1] + b.half[1] > y + BODY_BAND[0] && lo < y + BODY_BAND[1]
      return inBand ? [{ deck, rect: boxFootprint(b) }] : []
    }),
  )
}
