/**
 * Cast contract (2026-12-02): the one list both work paths share.
 *  - Narrative (path N) refers to a character only by its `CastId`; lines never name a body.
 *  - Quality (path Q) turns `seed` + `params` into what the body looks like (`generateCharacter`, path Q's job).
 * Named cast = fixed seeds (owner, STATION-PROGRAM §4): the personnel, him, and the recurring visitors. Generic people
 * (guards, baristas, visitors) get a seed derived from their role and index, so the same shift shows the same faces.
 * Personnel names `[proposal]` (SCENARIO §4c pairs, D5-A): the sex the seed draws picks one of the pair. Their `title`
 * is the rank and surname ("Doctor Brandt"), their `name` the full name. The third assistant has no entry.
 */
import type { CrewId, PersonnelId } from '@/episodes/personnel'

export type AgeBand = 'child' | 'youth' | 'adult' | 'elder'
export type Sex = 'male' | 'female'
export type Build = 'lean' | 'athletic' | 'fat'

/** What the seed decides (STATION-PROGRAM §4). A field set here overrides the seeded draw. */
export interface CharacterParams {
  age: AgeBand
  sex: Sex
  build: Build
  hair: number
  skin: number
  /** Role clothing key, e.g. 'lab-coat', 'guard', 'barista', 'visitor'. */
  clothing: string
}

/** The visitors who recur (SCENARIO §4, G10). Bodies are bound to them later (N4); today they give a title and a seed. */
export const RECURRING_IDS = ['critic', 'patron', 'journalist', 'musician', 'child', 'pilot'] as const
export type RecurringId = (typeof RECURRING_IDS)[number]

export type NamedId = PersonnelId | CrewId | 'subject' | RecurringId
export type CastId = NamedId | `guard.${number}` | `barista.${number}` | `visitor.${number}`

export interface CastEntry {
  id: CastId
  seed: number
  /** Shown as the dialog speaker (named personnel: rank and surname). */
  title: string
  /** Full name, shown on the name tag; absent where nobody has one. */
  name?: string
  /** The proposed pair the name came from, as [female, male]. */
  names?: NamePair
  /** Fixed parts; the rest comes from the seed. */
  params?: Partial<CharacterParams>
}

export type NamePair = readonly [female: string, male: string]

/**
 * `sex` is what the seed draws, written down so the name follows the body without this file loading the generator (which
 * would pull the station into the startup chunk); `castNames.test.ts` holds each value to the draw.
 */
function staffEntry(id: PersonnelId, seed: number, sex: Sex, rank: string, clothing: string, names: NamePair): CastEntry {
  const name = names[sex === 'female' ? 0 : 1]
  return { id, seed, title: `${rank} ${name.slice(name.lastIndexOf(' ') + 1)}`, name, names, params: { sex, clothing } }
}

/**
 * The crew (O73 O76 O78, ledger Q39 `[assumed]`): a post, not a rank. The dialog shows the job; the name tag the full name
 * from the pair, picked by the sex the seed draws (as for the personnel; `castNames.test.ts`). Names `[proposal]`.
 */
function crewEntry(id: CrewId, seed: number, sex: Sex, job: string, clothing: string, names: NamePair): CastEntry {
  return { id, seed, title: job, name: names[sex === 'female' ? 0 : 1], names, params: { sex, clothing } }
}

function recurring(id: RecurringId, seed: number, title: string, params: Partial<CharacterParams> = {}): CastEntry {
  return { id, seed, title, params: { clothing: 'visitor', ...params } }
}

export const NAMED_CAST: Readonly<Record<NamedId, CastEntry>> = {
  subject: { id: 'subject', seed: 1756, title: 'He', params: { sex: 'male', age: 'adult' } },
  director: staffEntry('director', 1001, 'female', 'Doctor', 'lab-coat', ['Ilse Brandt', 'Anton Weil']),
  technician: staffEntry('technician', 1002, 'female', 'First assistant', 'technician', ['Mira Okafor', 'Oskar Lenz']),
  historian: staffEntry('historian', 1003, 'male', 'Second assistant', 'lab-coat', ['Margit Haas', 'Jonas Feld']),
  pr: staffEntry('pr', 1004, 'male', 'Fourth assistant', 'office', ['Nadia Vos', 'Theo Marsh']),
  // 1104: the first seed from 1101 that draws female (owner O73 says "she").
  receptionist: crewEntry('receptionist', 1104, 'female', 'Receptionist', 'receptionist', ['Clara Ruiz', 'Felix Moreau']),
  mechanic: crewEntry('mechanic', 1106, 'male', 'Mechanic', 'mechanic', ['Dana Kowal', 'Emil Strand']),
  clerk: crewEntry('clerk', 1103, 'female', 'Shop clerk', 'clerk', ['Rosa Linde', 'Leon Abt']),
  critic: recurring('critic', 2001, 'Critic'),
  // Q91 (owner 2026-12-05): pinned elder; the seed alone draws a child. The other fields keep their draws.
  patron: recurring('patron', 2002, 'Patron', { age: 'elder' }),
  journalist: recurring('journalist', 2003, 'Journalist'),
  musician: recurring('musician', 2004, 'Young musician', { age: 'youth' }),
  child: recurring('child', 2005, 'Child', { age: 'child' }),
  pilot: recurring('pilot', 2006, 'Pilot', { age: 'adult' }),
}

/**
 * Q90 (owner 2026-12-05): a body cast as a recurring visitor wears that visitor's own entry, so one face goes
 * Zoo → Reception → Concert. The entry for `id` when it names a recurring visitor; null for anyone else.
 */
export function recurringEntry(id: string): CastEntry | null {
  return (RECURRING_IDS as readonly string[]).includes(id) ? NAMED_CAST[id as RecurringId] : null
}

const ROLE_BASE = { guard: 20_000, barista: 30_000, visitor: 40_000 } as const
export type GenericRole = keyof typeof ROLE_BASE

/** A generic person's entry: same role + index → same seed, always. */
export function genericCast(role: GenericRole, index: number): CastEntry {
  const title = role === 'guard' ? 'Guard' : role === 'barista' ? 'Barista' : 'Visitor'
  return { id: `${role}.${index}` as CastId, seed: ROLE_BASE[role] + index, title, params: { clothing: role } }
}

const GENERIC = /^(guard|barista|visitor)\.(0|[1-9]\d*)$/

/** The entry for `id`; throws, naming it, when the contract has no such member (SCENARIO §4c). */
export function castEntry(id: CastId): CastEntry {
  if (Object.prototype.hasOwnProperty.call(NAMED_CAST, id)) return NAMED_CAST[id as NamedId]
  const m = GENERIC.exec(id)
  if (!m) throw new Error(`"${id}" is not a CastId`)
  return genericCast(m[1] as GenericRole, Number(m[2]))
}
