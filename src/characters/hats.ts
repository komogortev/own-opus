/**
 * Hats as data (figures v2): a crown, optionally a brim ring and a band round the crown, or a peak at the front. A role
 * that wears one says so in its outfit (the guard's peaked cap, `Outfit.cap`); the visiting public draws a sun hat from
 * the seed (the reference's straw hat with a coloured band). Colours come from the outfit or the palette.
 */
import { paint } from '@/render/palette'
import type { Outfit } from './outfit'
import { VISITOR_COLORS } from './outfit'

export interface Hat {
  crown: number
  /** The crown's height above the hat's seat on the skull, metres. */
  height: number
  /** Crown radius as a share of the skull's (≥ 1 sits over the hair). */
  fit: number
  brim?: number
  band?: number
  /** A cap's peak (a flat box at the front), in this colour. */
  peak?: number
}

/** The hat a role's outfit carries, if any. */
export function roleHat(outfit: Outfit): Hat | undefined {
  return outfit.cap === undefined ? undefined : { crown: outfit.cap, height: 0.08, fit: 1.08, peak: outfit.cap }
}

/** A sun hat: straw crown and brim, the band in a street colour or the palette's default `[proposal]`. */
export function sunHat(r: number): Hat {
  const band = r < 0.5 ? paint('figure.hatBand') : VISITOR_COLORS[Math.floor(r * VISITOR_COLORS.length)]
  return { crown: paint('figure.straw'), height: 0.1, fit: 1.12, brim: paint('figure.straw'), band }
}
