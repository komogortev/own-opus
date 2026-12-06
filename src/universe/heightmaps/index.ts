/**
 * Real elevation for the pseudo-real planets (owner 2026-12-03, "Heights only"): Earth and Mars height maps baked from
 * public-domain NASA data (alpha A2, 2026-12-06: Blue Marble topography from GEBCO; MOLA MEGDR), shaded by the planet's
 * toon colour bands (no photo textures). Sources: `CREDITS.md`, `docs/UNIVERSE-TIMINGS.md` "Pseudo-real terrain".
 *
 * The data (≈ 175 KB base64 each) loads on demand: a scene running a profile with height maps awaits
 * `loadHeightmaps()` before it builds its layers, so toy players never download them. `META` is checked against the
 * data by a test.
 */
import type { HeightmapInput } from '@/prefabs/planet/types'

export type HeightmapId = 'earth' | 'mars'

export const META: Readonly<Record<HeightmapId, { width: number; height: number; min: number; max: number }>> = {
  earth: { width: 512, height: 256, min: 0, max: 226 },
  mars: { width: 512, height: 256, min: 0, max: 255 },
}

const loaded = new Map<HeightmapId, HeightmapInput>()

/** The map's lowest and highest byte values (sea / top); available before the data loads. */
export const heightmapRange = (id: HeightmapId) => ({ min: META[id].min, max: META[id].max })

function decode(id: HeightmapId, s: { width: number; height: number; max: number; base64: string }): HeightmapInput {
  const bin = atob(s.base64)
  const data = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i)
  if (data.length !== s.width * s.height) throw new Error(`heightmap ${id}: ${data.length} bytes, expected ${s.width * s.height}`)
  return { width: s.width, height: s.height, data, maxValue: s.max, key: id }
}

/** Loads and decodes the maps (idempotent). */
export async function loadHeightmaps(): Promise<void> {
  if (loaded.size === 2) return
  const [{ EARTH_HEIGHT }, { MARS_HEIGHT }] = await Promise.all([import('./earthHeight'), import('./marsHeight')])
  loaded.set('earth', decode('earth', EARTH_HEIGHT))
  loaded.set('mars', decode('mars', MARS_HEIGHT))
}

/** A loaded map; throws if `loadHeightmaps()` has not finished (a scene must await it first). */
export function heightmapFor(id: HeightmapId): HeightmapInput {
  const m = loaded.get(id)
  if (!m) throw new Error(`heightmap "${id}" is not loaded: await loadHeightmaps() before building this profile's planets`)
  return m
}
