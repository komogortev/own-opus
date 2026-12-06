/**
 * The washroom risers at the base grade (owner O44, playthrough 2026-12-05: "the washrooms are empty: fill them"): the
 * six round risers (`w1_*`, `w2_*`, the same x, z on decks 1–3) wear one spec. Three WC stalls on the far wall from
 * the street door, the basin counter on one side, a bin beside it, a wet-floor sign by the door on the other side.
 * Every position is `[proposal]`.
 */
import type { RoomSpec } from './types'

export const WASHROOM_SPEC: RoomSpec = {
  archetype: 'washroom',
  items: [
    { key: 'stalls', def: 'wash.stalls', at: 'wall', t: 0.5 },
    { key: 'basins', def: 'wash.basins', at: 'wall', t: 0.25 },
    { key: 'bin', def: 'wash.bin', at: 'wall', t: 0.13 },
    { key: 'sign', def: 'wash.wet-sign', at: 'wall', t: -0.16, gap: 0.4, optional: 0.5 },
  ],
}

/** The six risers. */
export const WASHROOMS = ['w1_1', 'w2_1', 'w1_2', 'w2_2', 'w1_3', 'w2_3'] as const

export const WASHROOM_SPECS: Readonly<Record<string, RoomSpec>> = Object.fromEntries(WASHROOMS.map((id) => [id, WASHROOM_SPEC]))
