/**
 * His quarters' two story boxes (room 201, pavilion `his`, room-nw-a): his bed and the cassette player's side table.
 * They live in the station layer so the room dresser (`rooms/`) can stand furniture round them and draw skins over them
 * (import direction M0: station is below episodes); the episodes re-export them (`episodes/dayCycle.ts` the bed and
 * its prompt, `episodes/cassetteDevice.ts` the table and the player's place on it). Moved here unchanged in scene
 * detail grade slice 2.
 *
 * In pavilion-local terms: the bed along the long axis on the outer-glass half, clear of the street door (+v), the
 * inner door to `hisw` and the table `[proposal]` (owner walk-through 2026-12-03: the v2 spot stood outside the
 * pavilion); the table by the outer glass across from the street door.
 */
import { paint } from '@/render/palette'
import { PAVILIONS, toWorld } from './pavilions'
import { deckFloorY, type SectorBox } from './sectorLayout'

const HIS = PAVILIONS.find((p) => p.id === 'his')!
const Y2 = deckFloorY(HIS.deck)

const [BX, BZ] = toWorld(HIS, 0.6 * HIS.rx, -0.3 * HIS.rz)
/** The bed's footprint centre and size (m): width along x, length along z. */
export const QUARTERS_BED_AT = { x: BX, z: BZ, w: 1.1, l: 2.1, h: 0.55 } as const
export const QUARTERS_BED: SectorBox & { color: number } = {
  kind: 'prop',
  center: [BX, Y2 + QUARTERS_BED_AT.h / 2, BZ],
  half: [QUARTERS_BED_AT.w / 2, QUARTERS_BED_AT.h / 2, QUARTERS_BED_AT.l / 2],
  collide: true,
  walkable: false,
  color: paint('quarters.bed'),
}
/** The bed's "Go to sleep?" prompt reach, m (`episodes/dayCycle.ts` `PROMPT_POINTS.bed`). */
export const QUARTERS_BED_REACH = 1.8

const [TX, TZ] = toWorld(HIS, 0, -0.74 * HIS.rz)
/** The cassette table's footprint centre and size (m); the player stands on its top at `h`. */
export const QUARTERS_TABLE_AT = { x: TX, z: TZ, w: 1.2, d: 0.7, h: 0.75 } as const
export const QUARTERS_TABLE: SectorBox & { color: number } = {
  kind: 'prop',
  center: [TX, Y2 + QUARTERS_TABLE_AT.h / 2, TZ],
  half: [QUARTERS_TABLE_AT.w / 2, QUARTERS_TABLE_AT.h / 2, QUARTERS_TABLE_AT.d / 2],
  collide: true,
  walkable: false,
  color: paint('quarters.table'),
}
