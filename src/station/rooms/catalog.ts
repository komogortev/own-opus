/**
 * What the rooms hold at the base grade: the room specs by pavilion id and the defs they use (plan
 * `docs/plans/scene-detail-grade.md` §3, §7). Slice 0 ships the dresser with no room yet; each later slice adds its
 * archetype's defs (`src/entities/defs/<archetype>.ts`, checked in the Asset Gallery) and its rooms' specs here.
 */
import type { EntityDef, Placement } from '@/entities'
import { MED_BASE, MED_SKINS, MED_WARD } from '@/entities/defs/medical'
import { OFFICE_BASE } from '@/entities/defs/office'
import { DECK2_SPECS } from './deck2'
import { DECK1_SPECS } from './deck1'
import { AMENITY_BASE } from '@/entities/defs/amenity'
import { WASH_BASE } from '@/entities/defs/washroom'
import { GARDEN_BASE } from '@/entities/defs/garden'
import { MUSIC_BASE } from '@/entities/defs/music'
import { DECK3_SPECS } from './deck3'
import { WASHROOM_SPECS } from './washrooms'
import { cargoStack, viewingScope } from '@/entities/defs/stationProps'
import { LODGE_BASE, LODGE_SKINS, LODGING_BASE } from '@/entities/defs/lodging'
import { LODGING_SPECS } from './lodgings'
import { HIS_SKINS, HIS_SPEC, HISW_SPEC } from './his'
import { LAB_SKINS, LAB_SPEC } from './lab'
import type { Archetype, RoomSpec } from './types'

/** Pavilion id → archetype (plan §3). Every pavilion has one; a room with no spec yet stays at the prototype grade. */
export const ARCHETYPES: Readonly<Record<string, Archetype>> = {
  bar3: 'hospitality',
  obs3: 'lounge',
  gar3: 'garden',
  w1_3: 'washroom',
  w2_3: 'washroom',
  his: 'lodging',
  hisw: 'shower',
  lodnw: 'lodging',
  lodw1: 'lodging',
  lodw2: 'lodging',
  lodw3: 'lodging',
  lodsw1: 'lodging',
  lodsw2: 'lodging',
  lodsw3: 'lodging',
  lab: 'medical',
  app: 'freezer-reserved',
  inf: 'medical',
  lib: 'archive',
  arch: 'archive',
  off: 'office',
  srv: 'technical',
  off3: 'office',
  w1_2: 'washroom',
  w2_2: 'washroom',
  rec: 'reception',
  seat: 'lounge',
  mini: 'hospitality',
  guard: 'security',
  gift: 'retail',
  cine: 'auditorium',
  bar: 'hospitality',
  cafe: 'hospitality',
  obs: 'lounge',
  obsw: 'lounge',
  obse: 'lounge',
  quiet: 'lounge',
  work: 'music', // O97 (round 3): the workshop became the music room; the workshop is on deck 0 (`underdeck.ts`)
  life: 'technical',
  w1_1: 'washroom',
  w2_1: 'washroom',
}

/** The defs the room specs use (one EntityWorld for every room: a kind shared by rooms costs one draw call). */
export const ROOM_DEFS: readonly EntityDef[] = [...MED_BASE, ...LODGE_BASE, ...LODGING_BASE, ...MED_WARD, ...OFFICE_BASE, ...AMENITY_BASE, ...WASH_BASE, ...GARDEN_BASE, ...MUSIC_BASE, viewingScope(), cargoStack({ tier: 1 }), cargoStack({ tier: 2 })]

/** Skins: defs drawn over a worn dressing's boxes, which keep colliding (no collider of their own; outside the size rule). */
export const SKIN_DEFS: readonly EntityDef[] = [...MED_SKINS, ...LODGE_SKINS]

/** Base-grade specs by pavilion id (slice 1: the lab; slice 2: his quarters, room 201, and his shower; slice 3: the seven lodgings; slice 4: the rest of deck 2; deck 1 slice: every deck 1 room; O44: the six washroom risers; O84: deck 3). */
export const ROOM_SPECS: Readonly<Record<string, RoomSpec>> = { lab: LAB_SPEC, his: HIS_SPEC, hisw: HISW_SPEC, ...LODGING_SPECS, ...DECK2_SPECS, ...DECK1_SPECS, ...DECK3_SPECS, ...WASHROOM_SPECS }

/** Skin placements by pavilion id (world positions; base grade only). */
export const ROOM_SKINS: Readonly<Record<string, readonly Placement[]>> = { lab: LAB_SKINS, his: HIS_SKINS }
