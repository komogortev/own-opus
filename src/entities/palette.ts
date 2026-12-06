/**
 * The palette port (Spec B §3.1). `render/palette` (slice E1 = inventory M1) fills it with named slots for today's
 * colours and the one shared toon ramp; until then a scene or a test builds one with `createPalette`.
 * P1: descriptors name slots, never hex values. P2: the `accent` slot is reserved for allow-listed defs.
 */
import type { Texture } from 'three'

export const ACCENT_SLOT = 'accent'

export interface Palette {
  /** Throws on an unknown slot. */
  color(slot: string): number
  has(slot: string): boolean
  /** The shared toon ramp, or null (three's default 2-tone). */
  ramp(): Texture | null
  /** Whether a def may use the reserved accent slot (P2). */
  accentAllowed(def: string): boolean
}

export function createPalette(o: { slots: Readonly<Record<string, number>>; ramp?: Texture | null; accentDefs?: readonly string[] }): Palette {
  const slots = new Map(Object.entries(o.slots))
  const accent = new Set(o.accentDefs ?? [])
  return {
    color(slot) {
      const c = slots.get(slot)
      if (c === undefined) throw new Error(`unknown palette slot '${slot}' (known: ${[...slots.keys()].join(', ')})`)
      return c
    },
    has: (slot) => slots.has(slot),
    ramp: () => o.ramp ?? null,
    accentAllowed: (def) => accent.has(def),
  }
}
