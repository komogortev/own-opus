/**
 * Mounts the room dressings in the station (plan `docs/plans/scene-detail-grade.md`, slice 0): one `EntityWorld` for
 * every room, one set (`rooms`), so a prop kind shared by rooms is one draw call; colliders per room
 * (`room:<pavilion>` groups through the venue's `VenueColliders`); the colliding cuboids close their cells on the
 * crowd's grid (block group `rooms`, as `closePropCells` does for the station props).
 *
 * The grade: `?detail=prototype` (dev flag) builds no room dressing, for before/after screenshots and perf
 * comparison; anything else is the base grade (plan §8 Q4, owner "Approved as recommended" 2026-12-04).
 */
import type { Scene, Texture } from 'three'
import { EntityWorld, createPalette, type ColliderPort, type EntityDef, type Placement } from '@/entities'
import { PALETTE } from '@/render/palette'
import { PROP_LOOK_T2 } from '@/render/propLook'
import { PAVILIONS, toLocal, type Pavilion } from '../pavilions'
import { DRESSINGS, DRESSING_DEFAULTS } from '../venueDressings'
import { FIXED_BOXES } from './fixed'
import { detailGrade } from './grade'
import { ROOM_DEFS, ROOM_SKINS, ROOM_SPECS, SKIN_DEFS } from './catalog'
import { OUTDOOR_GROUP, OUTDOOR_PLACEMENTS } from './deck1'
import { UNDERDECK_PLACEMENTS } from './underdeck'
import { SMALL_PROP_SET } from '../stationShadow'
import { solveRoom, sizeCollider, type Obb, type SolvedRoom } from './solve'
import type { DetailGrade, RoomSpec } from './types'

export const ROOM_SET = 'rooms'
/** Small props (no collider by the size rule): their own set, which receives shadows but casts none (`stationShadow.ts`). */
export const ROOM_SMALL_SET = SMALL_PROP_SET

/** Draw calls (batches) every room dressing together may add, skins included: the Concert peak's 141 at 1920 × 1080 → ≤ 175 (plan §6). */
export const ROOM_DRAW_BUDGET = 34

export { detailGrade }

/** The colliding boxes of the dressing a pavilion's volume wears by default, as room-frame footprints. */
export function wornObstacles(p: Pavilion): Obb[] {
  const id = DRESSING_DEFAULTS[p.role.volume]
  const boxes = [...(id ? (DRESSINGS[id]?.boxes ?? []) : []), ...(FIXED_BOXES[p.id] ?? [])]
  return boxes
    .filter((b) => b.collide)
    .map((b) => {
      const [cu, cv] = toLocal(p, b.center[0], b.center[2])
      return { cu, cv, hx: b.half[0], hz: b.half[2], phi: p.rot } // world-axis aligned: world yaw 0 = room φ rot
    })
}

/** Every room's solve at `grade` (prototype → none). */
export function solveRooms(
  grade: DetailGrade,
  specs: Readonly<Record<string, RoomSpec>> = ROOM_SPECS,
  defs: readonly EntityDef[] = ROOM_DEFS,
  pavilions: readonly Pavilion[] = PAVILIONS,
): SolvedRoom[] {
  if (grade === 'prototype') return []
  const byId = new Map(defs.map((d) => [d.def, d]))
  return pavilions.filter((p) => specs[p.id]).map((p) => solveRoom(p, specs[p.id], byId, pavilions, wornObstacles(p)))
}

/** The skins at `grade` (prototype → none): world placements over worn boxes, in the rooms' set, no collider group. */
export function skinPlacements(grade: DetailGrade, skins: Readonly<Record<string, readonly Placement[]>> = ROOM_SKINS): Placement[] {
  return grade === 'prototype' ? [] : Object.values(skins).flatMap((list) => list.map((pl) => ({ ...pl, set: ROOM_SET })))
}

/**
 * The placements of the solved rooms, a collider group per room: furniture in `rooms`, small props (no collider by the
 * size rule) in `rooms-small`. `defs` decides which is which; without it everything goes in `rooms`.
 */
export function roomPlacements(rooms: readonly SolvedRoom[], defs?: readonly EntityDef[]): Placement[] {
  const small = new Set((defs ?? []).filter((d) => sizeCollider(d) === 'none').map((d) => d.def))
  return rooms.flatMap((r) => r.placements.map((pl) => ({ ...pl, set: small.has(pl.def) ? ROOM_SMALL_SET : ROOM_SET, colliderGroup: `room:${r.pavilion.replace(/_/g, '-')}` })))
}

/**
 * The furniture that stands outside the pavilions at `grade` (prototype → none): the minibar's tables on the common
 * floor (O61), one collider group, and the underdeck workshop's kit on deck 0 (O98, its own group, `underdeck.ts`);
 * small parts (the parasols, the poles, the stool) in the small set.
 */
export function outdoorPlacements(grade: DetailGrade, defs?: readonly EntityDef[], list: readonly Placement[] = [...OUTDOOR_PLACEMENTS, ...UNDERDECK_PLACEMENTS]): Placement[] {
  if (grade === 'prototype') return []
  const small = new Set((defs ?? []).filter((d) => sizeCollider(d) === 'none').map((d) => d.def))
  return list.map((pl) => ({ ...pl, set: small.has(pl.def) ? ROOM_SMALL_SET : ROOM_SET, colliderGroup: pl.colliderGroup ?? OUTDOOR_GROUP }))
}

export interface MountedRooms {
  world: EntityWorld
  rooms: SolvedRoom[]
  grade: DetailGrade
}

export function mountRooms(
  scene: Scene,
  colliders: ColliderPort,
  ramp: Texture,
  grade: DetailGrade = detailGrade(),
  specs: Readonly<Record<string, RoomSpec>> = ROOM_SPECS,
  defs: readonly EntityDef[] = [...ROOM_DEFS, ...SKIN_DEFS],
  skins: Readonly<Record<string, readonly Placement[]>> = ROOM_SKINS,
): MountedRooms {
  const rooms = solveRooms(grade, specs, defs)
  const world = new EntityWorld({ scene, palette: createPalette({ slots: PALETTE, ramp }), defs, colliders, look: PROP_LOOK_T2 })
  world.build([...roomPlacements(rooms, defs), ...skinPlacements(grade, skins), ...(specs === ROOM_SPECS ? outdoorPlacements(grade, defs) : [])])
  for (const r of rooms) if (r.rejected.some((x) => x.why !== 'dropped by the seed')) console.warn('[rooms]', r.pavilion, 'rejected', r.rejected)
  return { world, rooms, grade }
}
