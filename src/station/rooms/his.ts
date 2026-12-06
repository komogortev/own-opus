/**
 * His quarters (room 201, pavilion `his`, room-nw-a) and his shower (`hisw`) at the base grade (scene detail grade
 * slice 2, plan `docs/plans/scene-detail-grade.md` §3, §7; owner O19: a number on the door, bed, shower, a desk that is
 * not a PC, a chair).
 *
 * - **Skins**: his bed and the cassette player's side table keep their boxes (`station/quarters.ts`, re-exported by the episodes:
 *   colliders, the bed's prompt, the player's height and the Resident
 *   start in front of the table are unchanged). At the base grade the boxes are not drawn and these defs are drawn
 *   over them, world-axis aligned like the boxes.
 * - **Base**: a bedside table with its lamp at the bed's head, the wardrobe on the wall between the street door and
 *   the bed, the writing desk with its chair on the outer wall between the shower door and the cassette table.
 *   The shower room: the cabin on its far wall, the basin under its mirror, a towel rail, a bench with a towel,
 *   a bath mat before the cabin.
 * - The door light (the key card's, a later system, plan §7) mounts on top of the "201" plate: `plateLightMount(plates, 'his', deckFloorY)`
 *   in `pavilionMesh.ts`.
 *
 * Every position is `[proposal]`.
 */
import type { Placement } from '@/entities'
import { QUARTERS_BED, QUARTERS_TABLE } from '../quarters'
import { deckFloorY } from '../sectorLayout'
import { PAVILIONS, toLocal } from '../pavilions'
import type { RoomSpec } from './types'

const HIS = PAVILIONS.find((p) => p.id === 'his')!
const Y2 = deckFloorY(HIS.deck)

/** The bed's head end (world z sign; the def's head is at its local +z) and the side the bedside table stands (world x sign). */
export const BED_HEAD = -1
export const BED_TABLE_SIDE = -1

const bed = { x: QUARTERS_BED.center[0], z: QUARTERS_BED.center[2], hx: QUARTERS_BED.half[0], hz: QUARTERS_BED.half[2] }
const frac = (x: number, z: number) => {
  const [u, v] = toLocal(HIS, x, z)
  return { u: u / HIS.rx, v: v / HIS.rz }
}

/** The skins over the episodes' boxes: world positions (the boxes are world-axis aligned). */
export const HIS_SKINS: readonly Placement[] = [
  { id: 'room:his:skin-bed', def: 'lodge.bed', at: [bed.x, Y2, bed.z], yaw: BED_HEAD > 0 ? 0 : Math.PI },
  { id: 'room:his:skin-table', def: 'lodge.cassette-table', at: [QUARTERS_TABLE.center[0], Y2, QUARTERS_TABLE.center[2]] },
]

/** The bedside table: beside the bed's head, its front toward the bed's foot (world-aligned like the bed). */
const bedside = frac(bed.x + BED_TABLE_SIDE * (bed.hx + 0.3), bed.z + BED_HEAD * (bed.hz - 0.25))
/** Where he stands to lie down: the bed's open side (toward the room's middle), at its middle. */
const bedSide = frac(bed.x - BED_TABLE_SIDE * (bed.hx + 0.45), bed.z)
/** The Resident start (`episodeStart.ts`: 2.2 m in front of the cassette table). */
const resident = frac(QUARTERS_TABLE.center[0], QUARTERS_TABLE.center[2] - 2.2)
/** The bedside table's front faces the bed's foot: world yaw 0 faces −z. Room-frame yaw = world yaw + the room's rotation. */
const bedsideYaw = (BED_HEAD > 0 ? 0 : Math.PI) + HIS.rot

export const HIS_SPEC: RoomSpec = {
  archetype: 'lodging',
  story: [
    { key: 'bed-side', u: bedSide.u, v: bedSide.v, r: 0.6 },
    { key: 'resident-start', u: resident.u, v: resident.v, r: 0.9 },
  ],
  items: [
    { key: 'bedside', def: 'lodge.bedside', at: 'floor', u: bedside.u, v: bedside.v, yaw: bedsideYaw, clearWorn: 0.05 },
    { key: 'bed-lamp', def: 'lodge.bed-lamp', at: 'on', parent: 'bedside', anchor: 'top', dx: 0.05 },
    // The wardrobe between the street door and the bed.
    { key: 'wardrobe', def: 'lodge.wardrobe', at: 'wall', t: -0.14 },
    // The writing desk on the outer wall between the shower door and the cassette table (owner O19: not a PC).
    { key: 'desk', def: 'lodge.desk', at: 'wall', t: 0.36 },
    { key: 'chair', def: 'lodge.chair', at: 'by', parent: 'desk', out: 0.3 },
    { key: 'notebook', def: 'lodge.notebook', at: 'on', parent: 'desk', anchor: 'top', dx: 0.05, dz: -0.05, yaw: -0.15 },
    { key: 'book', def: 'lodge.book', at: 'on', parent: 'desk', anchor: 'top', dx: -0.38, dz: 0.1, yaw: 0.3 },
    { key: 'desk-lamp', def: 'med.desk-lamp', at: 'on', parent: 'desk', anchor: 'top', dx: 0.45, dz: 0.16, yaw: -0.4 },
  ],
}

export const HISW_SPEC: RoomSpec = {
  archetype: 'shower',
  items: [
    { key: 'shower', def: 'lodge.shower', at: 'wall', t: 0.5 },
    { key: 'mat', def: 'lodge.bath-mat', at: 'by', parent: 'shower', out: 0.35, turn: 0 },
    { key: 'vanity', def: 'lodge.vanity', at: 'wall', t: 0.17 },
    { key: 'rail', def: 'lodge.towel-rail', at: 'wall', t: 0.34 },
    { key: 'bench', def: 'lodge.bench', at: 'wall', t: -0.4 },
    { key: 'towel', def: 'lodge.towel', at: 'on', parent: 'bench', anchor: 'top' },
  ],
}
