/**
 * Role clothing on the profiled body (figures v2), made to be told apart across a hall: a torso colour, a leg colour,
 * the cut (sleeves, shorts or trousers, how far the garment hangs), a few flat patches (apron, stripe, band) sitting
 * on the torso's front face, and for guards a peaked cap (a hat as data, `hats.ts`). Coordinates are metres on the
 * 1.8 m body, from the feet; the body faces −Z. All colours `[proposal]`.
 */
import { paint } from '@/render/palette'
import { torsoFrontZ, torsoRadius, TORSO_DEPTH } from './shapes'

export interface Patch {
  at: readonly [number, number, number]
  size: readonly [number, number, number]
  color: number
}

export interface Outfit {
  torso: number
  legs: number
  /** The garment reaches this far down (the lab coat hangs to the knees). */
  hem: number
  cap?: number
  /** Short sleeves end above the elbow in a flared cuff; long ones run to the wrist. */
  sleeve: 'short' | 'long'
  /** Shorts end above the knee in a flared hem over bare legs; trousers run to the shoe. */
  legCut: 'shorts' | 'trousers'
  patches: readonly Patch[]
}

/** Visitors: saturated street colours, none of them a work colour (white, navy, cream). */
export const VISITOR_COLORS = [0xf97316, 0xf43f5e, 0xeab308, 0x14b8a6, 0x8b5cf6, 0x0ea5e9, 0xec4899, 0x22c55e] as const
const VISITOR_LEGS = [0x334155, 0x57534e, 0x1d4ed8, 0x78350f] as const

/** A patch on the chest or belly, flat on the torso's front face (half its 2 cm depth in front of it). */
const front = (y: number, w: number, h: number, color: number, x = 0, depth = 0.02): Patch => ({ at: [x, y, torsoFrontZ(y) - depth / 2 + 0.004], size: [w, h, depth], color })
/** A band round the whole torso, a little proud of its widest point at that height. */
const band = (y: number, h: number, color: number): Patch => {
  const r = torsoRadius(y) * 2 + 0.02
  return { at: [0, y, 0], size: [r, h, r * TORSO_DEPTH], color }
}

const ROLE: Record<string, Outfit> = {
  // Long white coat, open down the front over a teal shirt.
  'lab-coat': { torso: 0xf8fafc, legs: 0x334155, hem: 0.45, sleeve: 'long', legCut: 'trousers', patches: [front(1.2, 0.1, 0.42, 0x0f766e), front(1.0, 0.025, 0.3, 0x94a3b8)] },
  // Orange coverall with a dark tool belt and a reflective stripe.
  technician: { torso: 0xc2410c, legs: 0xc2410c, hem: 0.65, sleeve: 'long', legCut: 'trousers', patches: [band(0.9, 0.07, 0x1c1917), front(1.28, 0.24, 0.05, 0xe7e5e4)] },
  // Dark suit, white shirt front, red tie.
  office: { torso: 0x3f3f46, legs: 0x27272a, hem: 0.65, sleeve: 'long', legCut: 'trousers', patches: [front(1.3, 0.11, 0.3, 0xfafafa), front(1.28, 0.035, 0.26, 0xdc2626, 0, 0.03)] },
  // Navy, yellow high-visibility band, black belt and peaked cap.
  guard: { torso: 0x1e3a8a, legs: 0x172554, hem: 0.65, cap: 0x0b1020, sleeve: 'long', legCut: 'trousers', patches: [band(1.2, 0.07, 0xfacc15), band(0.88, 0.05, 0x0b0b0f)] },
  // Cream shirt under a big brown apron with a neck strap.
  barista: { torso: 0xfde8c4, legs: 0x292524, hem: 0.65, sleeve: 'short', legCut: 'trousers', patches: [{ at: [0, 0.8, torsoFrontZ(0.98) - 0.012], size: [0.3, 0.42, 0.02], color: 0x6b3f1d }, front(1.2, 0.2, 0.32, 0x6b3f1d)] },
  // The crew (O73 O76 O78) `[proposal]`: told apart from the personnel and from each other across a hall.
  // Receptionist: burgundy blazer over a white blouse, a gold name badge.
  receptionist: { torso: paint('figure.receptionist.blazer'), legs: paint('figure.receptionist.legs'), hem: 0.65, sleeve: 'long', legCut: 'trousers', patches: [front(1.3, 0.12, 0.28, paint('figure.crew.shirt')), front(1.22, 0.07, 0.03, paint('figure.receptionist.badge'), 0.1, 0.03)] },
  // Mechanic: olive coverall (the technician's is orange), a grey tool belt and a rag in the chest pocket.
  mechanic: { torso: paint('figure.mechanic.coverall'), legs: paint('figure.mechanic.coverall'), hem: 0.65, sleeve: 'short', legCut: 'trousers', patches: [band(0.9, 0.07, paint('figure.mechanic.belt')), front(1.25, 0.1, 0.09, paint('figure.mechanic.rag'), -0.1)] },
  // Shop clerk: green polo, khaki trousers, a white name tag.
  clerk: { torso: paint('figure.clerk.polo'), legs: paint('figure.clerk.legs'), hem: 0.65, sleeve: 'short', legCut: 'trousers', patches: [front(1.25, 0.09, 0.04, paint('figure.crew.shirt'), 0.1, 0.03)] },
}

/**
 * `key` = `CharacterParams.clothing`; anything unknown dresses as a visitor, coloured by `r` ∈ [0, 1) and cut by
 * `cut` ∈ [0, 1): short sleeves for the lower 60 %, shorts for the lower `shorts` share (children wear them more).
 */
export function outfitOf(key: string, r: number, cut = 0.99, shorts = 0.3): Outfit {
  const fixed = ROLE[key]
  if (fixed) return fixed
  const n = Math.floor(r * VISITOR_COLORS.length * VISITOR_LEGS.length)
  return {
    torso: VISITOR_COLORS[n % VISITOR_COLORS.length],
    legs: VISITOR_LEGS[Math.floor(n / VISITOR_COLORS.length)],
    hem: 0.65,
    sleeve: cut < 0.6 ? 'short' : 'long',
    // the second half of the draw, independent of the sleeve's split
    legCut: (cut * 7) % 1 < shorts ? 'shorts' : 'trousers',
    patches: [],
  }
}
