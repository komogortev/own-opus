/**
 * NPC archetypes and staging zones (station slice 2). Every look, speed and schedule here is a
 * [proposal 2026-12-02], a reversible default for the owner's eye. Who a body looks like comes
 * from its cast entry (`src/characters`), not from the archetype.
 */
import { SECTOR } from '../sectorLayout'
import { SECTOR_VOLUMES, type Rect } from '../venues'
import { PUBLIC_ROUTE } from './routes'

export type ArchetypeId = 'visitor' | 'resident' | 'guard' | 'staff'
export type ZoneKind = 'floor' | 'gallery'

export interface Archetype {
  id: ArchetypeId
  /** Walking speed range, m/s (the player jogs at 5). */
  speed: [number, number]
  /** Volumes it may stand in. */
  access: readonly string[]
  /** Walks through closed venue gates: the station's own people, never the public. */
  keys: boolean
}

const PREMISES = SECTOR_VOLUMES.filter((v) => v.premises && !v.opensBy).map((v) => v.id)

export const ARCHETYPES: Record<ArchetypeId, Archetype> = {
  visitor: { id: 'visitor', speed: [1.2, 1.6], access: PUBLIC_ROUTE, keys: false },
  resident: { id: 'resident', speed: [1.0, 1.3], access: [...new Set([...PUBLIC_ROUTE, ...PREMISES])], keys: true },
  guard: { id: 'guard', speed: [1.3, 1.4], access: PUBLIC_ROUTE, keys: true },
  staff: { id: 'staff', speed: [1.1, 1.3], access: [...new Set([...PUBLIC_ROUTE, ...PREMISES])], keys: true },
}

export interface StagingZone {
  id: string
  volume: string
  kind: ZoneKind
  deck: number
  rect: Rect
}

const a = SECTOR.atriumHalf
const ring = (deck: number, inner: number, outer: number, volume: string, id: string): StagingZone[] => [
  { id: `${id}-n`, volume, kind: 'gallery', deck, rect: { x0: -outer, x1: outer, z0: inner, z1: outer } },
  { id: `${id}-s`, volume, kind: 'gallery', deck, rect: { x0: -outer, x1: outer, z0: -outer, z1: -inner } },
  { id: `${id}-e`, volume, kind: 'gallery', deck, rect: { x0: inner, x1: outer, z0: -inner, z1: inner } },
  { id: `${id}-w`, volume, kind: 'gallery', deck, rect: { x0: -outer, x1: -inner, z0: -inner, z1: inner } },
]

/**
 * Where bodies stand per volume. `gallery` = the edge a crowd looks over (the balcony at the atrium,
 * the top floor's screen); `floor` = the open floor. A volume with no explicit floor zone uses its
 * outline. Points are sampled on the nav grid, so walls, props and other volumes drop out.
 */
export const STAGING_ZONES: readonly StagingZone[] = [
  { id: 'hall-floor', volume: 'atrium-hall', kind: 'floor', deck: 1, rect: { x0: -18, x1: 18, z0: -18, z1: 18 } },
  ...ring(2, a + 0.6, a + 2.6, 'street-d2', 'balcony'),
  ...ring(3, a + 0.6, a + 2.6, 'obs-deck', 'screen'),
]

/** Zones of `volume` of `kinds` (falling back to the volume's outline as `floor`). */
export function zonesOf(volume: string, kinds: readonly ZoneKind[] = ['floor', 'gallery']): StagingZone[] {
  const out = STAGING_ZONES.filter((z) => z.volume === volume && kinds.includes(z.kind))
  if (out.length === 0 && kinds.includes('floor')) {
    const v = SECTOR_VOLUMES.find((w) => w.id === volume)
    if (v) v.zones.forEach((r, i) => out.push({ id: `${volume}-floor-${i}`, volume, kind: 'floor', deck: v.deck, rect: r }))
  }
  return out
}

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
