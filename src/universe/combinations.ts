/**
 * The universe combinations table (owner 2026-12-07: "we need to establish table of combinations supported. and build
 * vocabulary"; vocabulary in `docs/UNIVERSE-TIMINGS.md` §10). A combination = grade (bodies) × distance calibration × calendar.
 * Each one is checked by the same guards (`src/calibration/comboGuards.ts`); `status` is the owner's offer, not the guards' verdict.
 *
 * Owner 2026-12-07 ("T2 (Recommended)", "T2 + T3 (Recommended)"): Toy plays T2 by default and offers T3; Pseudo-real
 * plays P1 (factual). Settings → Time & scale offers a grade's `default` and `offered` rows (`combosFor`).
 */
import { PSEUDO_REAL, TOY, type ScaleGrade, type ScaleProfile } from './profiles'
import { PS_MODIFIERS, REAL_VIEW_SCALE, realScaleProfile, type PseudoRealModifiers } from './realScaleProfile'
import { TRAVEL_TIER_S, withMoonTier, withUniverse, type Calendar, type DistanceCalibration, type TravelTier } from './distance'

export type ComboStatus = 'default' | 'offered' | 'candidate' | 'refused'

export interface Combination {
  id: string
  label: string
  /** Button text in Settings (offered rows). */
  short: string
  grade: ScaleGrade
  distance: DistanceCalibration
  calendar: Calendar
  /** Pseudo-real rows: the modifiers its bodies, gravity and time are built with (`realScaleProfile`); unset = the grade's. */
  modifiers?: PseudoRealModifiers
  status: ComboStatus
  /** Basis for the status (the owner's words where he gave them). */
  note: string
}

/** Toy planet-a's day today (15.49 station laps, owner 2026-12-05 "ISS-like LEO"). */
const TOY_DAY_S = TOY.planets[0].rotationPeriodS!
/** The per-orbit factors that put toy bodies on pseudo-real's star orbits. */
const PSEUDO_ORBITS: Record<string, number> = Object.fromEntries(
  TOY.planets.map((p, i) => [p.id, PSEUDO_REAL.planets[i].orbit.semiMajorAxis / p.orbit.semiMajorAxis]),
)

export const COMBINATIONS: readonly Combination[] = [
  { id: 'T1', label: 'Toy before 2026-12-07 (D 1, year 90 s, day 2 h)', short: 'Old toy', grade: 'toy', distance: { factor: 1 }, calendar: { year: { kind: 'grade' } }, status: 'refused', note: 'replaced by T2 (owner 2026-12-07, "T2 (Recommended)"): its 90 s year is shorter than the 2 h day, so the sun runs backwards' },
  { id: 'T2', label: 'Toy D 5, year 365 days, day 2 h', short: 'Day 2 h', grade: 'toy', distance: { factor: 5 }, calendar: { dayS: TOY_DAY_S, year: { kind: 'days', days: 365 }, stationDay: 'planet-day' }, status: 'default', note: 'owner 2026-12-07: "D 5 (Recommended)", then "T2 (Recommended)" as the Toy default; owner 2026-12-08, "ok, all approved" (TS): the station clock day is the planet day' },
  { id: 'T3', label: 'Toy D 5, year 365 days, day 1 h', short: 'Day 1 h', grade: 'toy', distance: { factor: 5 }, calendar: { dayS: 3600, year: { kind: 'days', days: 365 }, stationDay: 'planet-day' }, status: 'offered', note: 'owner 2026-12-07: "say we make it 1 hr. it already feels so slow"; offered with T2 ("T2 + T3 (Recommended)"); owner 2026-12-08, "ok, all approved" (TS): the station clock day is the planet day' },
  { id: 'M1', label: 'Toy bodies, pseudo-real distances, year 365 days, day 2 h', short: 'Pseudo distances', grade: 'toy', distance: { factor: 1, perOrbit: PSEUDO_ORBITS }, calendar: { dayS: TOY_DAY_S, year: { kind: 'days', days: 365 } }, status: 'refused', note: 'owner: "pseudo in distance but opted in toy time?"; since pseudo-real became real × 1/100 (owner 2026-12-07) its distances put planet-a 1.57 million km from the star; since 2026-12-08 the reaches follow the profile and it passes every guard, refused on the owner\'s words alone' },
  { id: 'PS', label: 'Pseudo-real synced: lengths × 1/100, real gravity, time × 1/10', short: 'Day 2.4 h', grade: 'pseudo-real', distance: { factor: 1 }, calendar: { year: { kind: 'grade' } }, modifiers: PS_MODIFIERS, status: 'default', note: 'owner 2026-12-08: "ok, all approved" (PS + TS, asked "Which set do I build: PS + TS (Recommended), or PS-c + TS?"): actual distances and sky, one real gravity, every clock × 1/10' },
  { id: 'P1', label: 'Pseudo-real on real time (real × 1/100, ship gravity × 1/100)', short: 'Day 24 h', grade: 'pseudo-real', distance: { factor: 1 }, calendar: { year: { kind: 'grade' } }, status: 'offered', note: 'owner 2026-12-07: "default pseudoreal supports factual data"; offered beside PS since 2026-12-08 (owner: "test in browser switching between modes")' },
  { id: 'R1', label: 'Toy D 5, grade years (90 s / 4 min)', short: '', grade: 'toy', distance: { factor: 5 }, calendar: { year: { kind: 'grade' } }, status: 'refused', note: 'planet-a laps the star at 35 km/s, past the ship cap; the sun runs backwards' },
  { id: 'R2', label: 'Toy D 0.5', short: '', grade: 'toy', distance: { factor: 0.5 }, calendar: { year: { kind: 'grade' } }, status: 'refused', note: 'SOIs overlap below D 0.587' },
  { id: 'R3', label: 'Pseudo-real D 5', short: '', grade: 'pseudo-real', distance: { factor: 5 }, calendar: { year: { kind: 'grade' } }, status: 'refused', note: 'pseudo-real stays factual; special configurations are assessed separately (owner 2026-12-07)' },
]

const baseFor = (g: ScaleGrade): ScaleProfile => {
  if (g === 'toy') return TOY
  if (g === 'pseudo-real') return PSEUDO_REAL
  throw new Error(`no profile for grade "${g}"`)
}

export function combination(id: string): Combination {
  const c = COMBINATIONS.find((x) => x.id === id)
  if (!c) throw new Error(`no combination "${id}"`)
  return c
}

const isIdentity = (c: Combination) => !c.modifiers && c.distance.factor === 1 && !c.distance.perOrbit && c.calendar.year.kind === 'grade' && c.calendar.dayS === undefined
const built = new Map<string, ScaleProfile>()

/**
 * The profile a combination builds: its grade's bodies with its distances and calendar, stamped with `comboId`. Built
 * once per id; an identity row (P1) is its grade's profile itself.
 */
export function comboProfile(c: Combination): ScaleProfile {
  const have = built.get(c.id)
  if (have) return have
  const base = c.modifiers ? realScaleProfile(REAL_VIEW_SCALE, c.modifiers) : baseFor(c.grade)
  const p = isIdentity(c) ? base : { ...withUniverse(base, c.distance, c.calendar), comboId: c.id }
  built.set(c.id, p)
  return p
}

/** The rows Settings offers for a grade: its default first, then the offered ones. */
export const combosFor = (g: ScaleGrade): Combination[] =>
  [...COMBINATIONS.filter((c) => c.grade === g && c.status === 'default'), ...COMBINATIONS.filter((c) => c.grade === g && c.status === 'offered')]

/** The grade's default row (undefined for a grade without one: real). */
export const defaultComboFor = (g: ScaleGrade): Combination | undefined => COMBINATIONS.find((c) => c.grade === g && c.status === 'default')

/** Whether the player may pick combination `id` for grade `g`. */
export const comboSelectable = (g: ScaleGrade, id: unknown): boolean => typeof id === 'string' && combosFor(g).some((c) => c.id === id)

/**
 * The profile the game plays for a combination and a travel tier: the Moon carries the tier on toy rows (owner
 * 2026-12-07, "Distance (Recommended)"); pseudo-real keeps its own Moon until its own session (actual distances, owner
 * "Own session (Recommended)"). Built once per combination and tier.
 */
export function playedProfile(c: Combination, tier: TravelTier): ScaleProfile {
  const base = comboProfile(c)
  if (c.grade !== 'toy') return base
  const key = `${c.id}/${tier}`
  const have = built.get(key)
  if (have) return have
  const p = withMoonTier(base, TRAVEL_TIER_S[tier])
  built.set(key, p)
  return p
}

/** The cache key of a profile: its combination and Moon tier, else its grade. */
export const profileKey = (p: ScaleProfile): string => (p.comboId ?? p.grade) + (p.moonTierS ? `/${p.moonTierS}s` : '')

