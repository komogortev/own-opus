/**
 * Character generator v1 (STATION-PROGRAM §4, owner: every character is generated from a seed).
 * `generateCharacter` draws the contract's `CharacterParams` from the entry's seed, `entry.params` winning over the
 * draw; `lookOf` turns them into what today's primitive bodies show (size, colours, hair, role clothing).
 * No `Math.random` anywhere: same entry → same person. Palettes and proportions are `[proposal]`.
 */
import { rng } from '@/station/npc/archetypes'
import type { AgeBand, Build, CastEntry, CharacterParams, Sex } from './cast'
import { outfitOf, type Outfit } from './outfit'
import { roleHat, sunHat, type Hat } from './hats'
import { paint } from '@/render/palette'

export const SKIN_TONES = [0xf6d3b8, 0xf1c7a5, 0xe0ac84, 0xc68a62, 0x9c6644, 0x6f4530] as const

/** `CharacterParams.hair` is a hairstyle: an index into this list. */
export const HAIR_STYLES = ['bald', 'crop', 'short', 'full', 'long'] as const
export type HairStyle = (typeof HAIR_STYLES)[number]

const HAIR_COLORS = [0x17120f, 0x3b2416, 0x6b4423, 0xa9743f, 0xd9b26a, 0x8c2f1b] as const
const HAIR_GREY = [0x9ca3af, 0xd1d5db, 0xe5e7eb] as const

/** Clothing keys worn at work: nobody in them is a child. */
const WORK = new Set(['lab-coat', 'technician', 'office', 'guard', 'barista', 'receptionist', 'mechanic', 'clerk'])

const HEIGHT_BY_AGE: Record<AgeBand, number> = { child: 0.68, youth: 0.9, adult: 1, elder: 0.95 }
const WIDTH_BY_BUILD: Record<Build, number> = { lean: 0.84, athletic: 1.04, fat: 1.32 }

export interface CharacterLook {
  /** Scale of the 1.8 m body: height (y) and girth (x, z). */
  height: number
  width: number
  skin: number
  hairStyle: HairStyle
  hairColor: number
  outfit: Outfit
  /** Shoes (figures v2): a palette colour drawn from the seed. */
  shoe: number
  /** A cheek tint on the face (children always; some adults). */
  blush: boolean
  hat?: Hat
}

/** Shoes the seed picks from (palette slots), weighted toward the dark. */
const SHOES = [paint('figure.shoe.dark'), paint('figure.shoe.dark'), paint('figure.shoe.brown'), paint('figure.shoe.tan'), paint('figure.shoe.white')] as const

function weighted<T>(r: number, table: readonly (readonly [T, number])[]): T {
  let x = r * table.reduce((s, [, w]) => s + w, 0)
  for (const [v, w] of table) if ((x -= w) < 0) return v
  return table[table.length - 1][0]
}

const pickOf = <T>(r: number, list: readonly T[]): T => list[Math.floor(r * list.length)]

/**
 * The independent random numbers of one seed. All are taken every time, in this order, so overriding one field never
 * shifts another. The seed is scrambled first: cast seeds are consecutive (1001, 1002, …).
 */
function draws(seed: number) {
  const next = rng(Math.imul(seed ^ 0x5bf03635, 0x9e3779b1))
  // figures v2 appends its draws after the first nine, so every earlier one keeps its value
  return {
    age: next(), sex: next(), build: next(), hair: next(), skin: next(), height: next(), width: next(), hairColor: next(), outfit: next(),
    cut: next(), shoe: next(), hat: next(), hatBand: next(), blush: next(),
  }
}

export function generateCharacter(entry: CastEntry): CharacterParams {
  const d = draws(entry.seed)
  const fixed = entry.params ?? {}
  const clothing = fixed.clothing ?? 'visitor'
  const age =
    fixed.age ??
    weighted<AgeBand>(d.age, WORK.has(clothing) ? [['youth', 2], ['adult', 6], ['elder', 2]] : [['child', 15], ['youth', 20], ['adult', 48], ['elder', 17]])
  const sex = fixed.sex ?? weighted<Sex>(d.sex, [['male', 1], ['female', 1]])
  const build = fixed.build ?? weighted<Build>(d.build, [['lean', 4], ['athletic', 3.5], ['fat', 2.5]])
  const bald = age === 'child' ? 0 : sex === 'male' ? (age === 'elder' ? 4 : 1) : 0
  const long = sex === 'female' ? 5 : 0.5
  const hair = fixed.hair ?? weighted<number>(d.hair, [[0, bald], [1, sex === 'male' ? 4 : 1], [2, 3], [3, 2], [4, long]])
  const skin = fixed.skin ?? Math.floor(d.skin * SKIN_TONES.length)
  return { age, sex, build, hair, skin, clothing }
}

export function lookOf(entry: CastEntry): CharacterLook {
  const p = generateCharacter(entry)
  const d = draws(entry.seed)
  const jitter = (r: number, by: number) => 1 + (r * 2 - 1) * by
  return {
    height: HEIGHT_BY_AGE[p.age] * (p.sex === 'female' ? 0.95 : 1.01) * jitter(d.height, 0.04),
    width: WIDTH_BY_BUILD[p.build] * (p.age === 'child' ? 0.8 : 1) * jitter(d.width, 0.05),
    skin: SKIN_TONES[p.skin % SKIN_TONES.length],
    hairStyle: HAIR_STYLES[p.hair % HAIR_STYLES.length],
    hairColor: p.age === 'elder' ? pickOf(d.hairColor, HAIR_GREY) : pickOf(d.hairColor, HAIR_COLORS),
    outfit: outfitOf(p.clothing, d.outfit, d.cut, p.age === 'child' ? 0.7 : 0.25),
    shoe: pickOf(d.shoe, SHOES),
    blush: p.age === 'child' || d.blush < 0.3,
    hat: roleHatOf(p.clothing, d.hat, d.hatBand, p.age),
  }
}

/** A role's own hat; otherwise one visitor in six (one child in three) wears a sun hat. */
function roleHatOf(clothing: string, r: number, band: number, age: AgeBand): Hat | undefined {
  const outfit = outfitOf(clothing, 0)
  const own = roleHat(outfit)
  if (own || WORK.has(clothing)) return own
  return r < (age === 'child' ? 0.34 : 0.17) ? sunHat(band) : undefined
}
