/**
 * Since Q130 (owner 2026-12-05, "A, all doors") every door is drawn as the slab door; the dress below still names the
 * space and picks the slab's light (station cyan + section plate, deco warm white + one brass line, glass cool white).
 *
 * Which dress each station door wears (door roll-out 2026-12-05; Q84, Q85, Q89 settled by the owner): the door picks it
 * by the space it opens into. The looks are `entities/defs/doorDress.ts`; the view is `doorMesh.ts`.
 *
 *  - `station` (the station template, the Doctor's timeline's technology): the lab and its rooms (an authored seam),
 *    life support, the server room, the guard lockers, the underdeck workshop. Each carries its section (Q85): MED the
 *    lab and medical, ATMOS life support and technical rooms, STORE the workshop, underdeck and stores.
 *  - `deco` (the 1920s dressing over the clone's territory, Q89): his quarters (room 201) and the lodgings, the archive
 *    and its offices, the library, the canteen and the minibar (the cafés), both bars, the roof garden (the garden
 *    hall), the observation room, the reception and its seating (the lobby), his music room, the washrooms of the
 *    residential decks, the locked office.
 *  - `glass`: the public hall's pavilions keep their glass leaves (Q84): the gift shop, the cinema, the observation
 *    lounges, the quiet room, the hall's washrooms.
 *
 * `[assumed]` rows (no owner word names them; one-line changes here): the server room and the guard lockers as
 * technical (station dress); the library, the observation room, the music room, the minibar, the locked office and the
 * deck 2–3 washrooms as territory (deco); the deck 1 washrooms with the public hall (glass).
 *
 * An inner door joins two rooms: it takes the more technical of the two (station over deco over glass), so the seam
 * into the Doctor's technology shows on the door itself (the music room into life support).
 */
import { CODES, type SectionCode } from '@/entities/defs/templateKit'
import type { DoorDress } from '@/entities/defs/doorDress'
import type { DoorSpec } from './doors'

export type Section = keyof typeof CODES

/** Per pavilion id (and the technical doors' ids): the dress, and the section for the station dress. */
export const DRESS_BY_SPACE: Readonly<Record<string, { dress: DoorDress; section?: Section }>> = {
  // the station template: the lab and the technical spaces
  lab: { dress: 'station', section: 'med' },
  app: { dress: 'station', section: 'med' },
  inf: { dress: 'station', section: 'med' },
  life: { dress: 'station', section: 'atmos' },
  srv: { dress: 'station', section: 'atmos' }, // [assumed]
  guard: { dress: 'station', section: 'store' }, // [assumed]
  underdeck: { dress: 'station', section: 'store' },
  // the passages (2026-12-07, `passages.ts`): the dock door and the transfer halls, cargo and transfer [assumed]
  dock: { dress: 'station', section: 'store' },
  cross: { dress: 'station', section: 'store' },
  'hall-1': { dress: 'station', section: 'store' },
  'hall-2': { dress: 'station', section: 'store' },
  'hall-3': { dress: 'station', section: 'store' },
  'hall-4': { dress: 'station', section: 'store' },
  'gate-1': { dress: 'station', section: 'store' },
  'gate-2': { dress: 'station', section: 'store' },
  'gate-3': { dress: 'station', section: 'store' },
  'gate-4': { dress: 'station', section: 'store' },
  ...Object.fromEntries(Array.from({ length: 32 }, (_, k) => [`ring-${k}`, { dress: 'station' as const, section: 'store' as const }])), // the ring's joint doors (2026-12-08)
  // the 1920s dressing: the territory
  his: { dress: 'deco' },
  hisw: { dress: 'deco' },
  lodnw: { dress: 'deco' },
  lodw1: { dress: 'deco' },
  lodw2: { dress: 'deco' },
  lodw3: { dress: 'deco' },
  lodsw1: { dress: 'deco' },
  lodsw2: { dress: 'deco' },
  lodsw3: { dress: 'deco' },
  arch: { dress: 'deco' },
  off: { dress: 'deco' },
  lib: { dress: 'deco' }, // [assumed]
  cafe: { dress: 'deco' },
  mini: { dress: 'deco' }, // [assumed]
  bar: { dress: 'deco' },
  bar3: { dress: 'deco' },
  gar3: { dress: 'deco' },
  obs3: { dress: 'deco' }, // [assumed]
  rec: { dress: 'deco' },
  seat: { dress: 'deco' },
  work: { dress: 'deco' }, // [assumed] his music room (O97)
  off3: { dress: 'deco' }, // [assumed]
  w1_2: { dress: 'deco' }, // [assumed]
  w2_2: { dress: 'deco' }, // [assumed]
  w1_3: { dress: 'deco' }, // [assumed]
  w2_3: { dress: 'deco' }, // [assumed]
  // the public hall's pavilions keep their glass leaves (Q84)
  gift: { dress: 'glass' },
  cine: { dress: 'glass' },
  obs: { dress: 'glass' },
  obsw: { dress: 'glass' },
  obse: { dress: 'glass' },
  quiet: { dress: 'glass' },
  w1_1: { dress: 'glass' }, // [assumed]
  w2_1: { dress: 'glass' }, // [assumed]
}

const RANK: Readonly<Record<DoorDress, number>> = { station: 2, deco: 1, glass: 0 }

export interface DoorLook {
  dress: DoorDress
  /** The station dress's section plate and foot band, its label the section letter and the deck ('B2'); else null. */
  code: SectionCode | null
}

/** A door's look: by the space it opens into (an inner door: the more technical of its two rooms). Unknown space → throws. */
export function doorLook(spec: DoorSpec, table: Readonly<Record<string, { dress: DoorDress; section?: Section }>> = DRESS_BY_SPACE): DoorLook {
  const spaces = spec.kind === 'technical' ? [spec.id] : spec.pavilions
  let pick: { dress: DoorDress; section?: Section } | undefined
  for (const id of spaces) {
    const row = table[id]
    if (!row) throw new Error(`door ${spec.id}: no dress for the space '${id}' (station/doorDress.ts)`)
    if (!pick || RANK[row.dress] > RANK[pick.dress]) pick = row
  }
  if (!pick) throw new Error(`door ${spec.id}: opens into no space`)
  if (pick.dress !== 'station') return { dress: pick.dress, code: null }
  const c = CODES[pick.section ?? 'store']
  return { dress: 'station', code: { ...c, label: `${c.label[0]}${spec.deck}` } }
}
