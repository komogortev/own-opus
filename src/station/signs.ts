/**
 * What each pavilion's nameplate says (scene detail grade, slice 0; plan `docs/plans/scene-detail-grade.md` §8 Q2,
 * owner "Approved as recommended" 2026-12-04). The generator's labels (`N` in `pavilions.ts`) stay as the plan's data:
 * they carry prototype notes ("(bed bay)", "(room-se-a)", who sits where) that a guest should never read on a door.
 *
 * Rooms to sleep in carry a number: deck digit + two digits, along the west street from the north (his quarters 201,
 * the lodgings 202–208). `null` = no plate: a satellite that is part of its host's room (his shower, the lounge
 * wings, the seating corner) and the body-apparatus room, kept neutral until the freezer's story (O2).
 *
 * Every text is `[proposal]` until R6 (owner-facing text acceptance).
 */
export const SIGNS: Readonly<Record<string, string | null>> = {
  // Deck 3
  bar3: 'TERRACE BAR',
  obs3: 'OBSERVATION\nROOM',
  gar3: 'ROOF GARDEN',
  w1_3: 'WC',
  w2_3: 'WC',
  // Deck 2
  his: '201',
  hisw: null,
  lodnw: '202',
  lodw1: '203',
  lodw2: '204',
  lodw3: '205',
  lodsw1: '206',
  lodsw2: '207',
  lodsw3: '208',
  lab: 'MEDICAL LAB',
  app: null,
  inf: 'INFIRMARY',
  lib: 'LIBRARY',
  arch: 'ARCHIVE',
  off: 'OFFICES',
  srv: 'SERVER ROOM',
  off3: 'OFFICE 3',
  cafe: 'CANTEEN', // O82: the plaza café, now a deck 2 canteen
  w1_2: 'WC',
  w2_2: 'WC',
  // Deck 1
  rec: 'RECEPTION',
  seat: null,
  mini: 'MINIBAR',
  guard: 'SECURITY',
  gift: 'GIFT SHOP',
  cine: 'CINEMA',
  bar: 'BAR · LOUNGE',
  obs: 'OBSERVATION\nLOUNGE',
  obsw: null,
  obse: null,
  quiet: 'QUIET ROOM',
  work: 'MUSIC ROOM', // O97
  life: 'LIFE SUPPORT',
  w1_1: 'WC',
  w2_1: 'WC',
}

/** The plate text for a pavilion id; throws for an id the table does not list (a new pavilion needs its sign decided). */
export function signOf(id: string): string | null {
  if (!(id in SIGNS)) throw new Error(`sign: no entry for pavilion ${id}`)
  return SIGNS[id]
}

/** A sign text that still reads like a prototype note: an id, a parenthesis, a lower-case word or a role list. */
export function prototypeSignProblems(text: string): string[] {
  const out: string[] = []
  if (/[()]/.test(text)) out.push('parenthesis')
  if (/room-[a-z]{2}-[a-z]|_\d|\b[a-z]{3,}\d\b/.test(text)) out.push('id')
  if (/[a-z]/.test(text)) out.push('lower case (generator notes are lower case)')
  if (/·.*·/.test(text)) out.push('role list')
  return out
}
