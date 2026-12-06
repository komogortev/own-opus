/**
 * Pseudo-real terrain from real elevation (owner 2026-12-03, "Heights only"). The orientation test is the one that can
 * fail silently: a mirrored or shifted map still looks like terrain. Known positive first: the toy noise planet does not
 * put its land on Earth's continents, and a planted east–west mirror of the Earth map fails the landmark checks.
 */
import { PLANET_NORTH_Y } from '@/prefabs/planet/generatePlanet'
import { beforeAll, describe, expect, it } from 'vitest'
import { generatePlanet } from '@/prefabs/planet/generatePlanet'
import type { HeightmapInput, PlanetDescriptor } from '@/prefabs/planet/types'
import { descriptorKey } from '@/prefabs/planet/tiles/tileBuffers'
import { META, heightmapFor, loadHeightmaps } from './index'
import { EARTH_HEIGHT } from './earthHeight'
import { MARS_HEIGHT } from './marsHeight'
import { PSEUDO_REAL, TOY } from '../profiles'
import { planetDescriptor, planetParams } from '../scale'

const DEG = Math.PI / 180
/** Unit direction for latitude / east longitude, in the generator's mapping (u = 0.5 + atan2(z, x) / 2π). */
// north = −Y (PLANET_NORTH_Y, outside-world 2026-12-05: the old +Y layout drew a mirror-image Earth)
const dir = (lat: number, lon: number) => ({ x: Math.cos(lat * DEG) * Math.cos(lon * DEG), y: PLANET_NORTH_Y * Math.sin(lat * DEG), z: Math.cos(lat * DEG) * Math.sin(lon * DEG) })

const EARTH = {
  sea: [[0, -150], [-30, -20], [-20, 80]] as const, // mid Pacific, South Atlantic, Indian Ocean
  land: [[22, 15], [-25, 135], [45, 100]] as const, // Sahara, inner Australia, Mongolia
  high: [28, 87] as const, // Himalaya
}
const MARS = { olympus: [18.65, 226.2] as const, hellas: [-42.4, 70.5] as const }

function earthChecks(d: PlanetDescriptor): string[] {
  const bad: string[] = []
  for (const [la, lo] of EARTH.sea) if (d.heightAt(dir(la, lo)) !== 0) bad.push(`sea ${la},${lo}`)
  for (const [la, lo] of EARTH.land) if (!(d.heightAt(dir(la, lo)) > 0)) bad.push(`land ${la},${lo}`)
  if (!(d.heightAt(dir(...EARTH.high)) > 0.4 * d.maxHeight)) bad.push('himalaya')
  return bad
}

const earth = () => planetDescriptor(PSEUDO_REAL.planets[0], 1)

describe('loading on demand', () => {
  // Runs before beforeAll below loads them: a pseudo-real planet cannot be built from unloaded maps.
  it('heightmapFor throws a clear error before loadHeightmaps()', () => {
    expect(() => heightmapFor('earth')).toThrow(/not loaded/)
  })
  it('META matches the data files', () => {
    for (const [id, s] of [['earth', EARTH_HEIGHT], ['mars', MARS_HEIGHT]] as const)
      expect(META[id]).toEqual({ width: s.width, height: s.height, min: s.min, max: s.max })
  })
})

describe('with the maps loaded', () => {
  beforeAll(loadHeightmaps)

describe('Earth height map orientation', () => {
  it('detector: the toy noise planet fails the landmark checks', () => {
    expect(earthChecks(planetDescriptor(TOY.planets[0], 1)).length).toBeGreaterThan(0)
  })

  it('detector: a mirrored Earth map fails them', () => {
    const m = heightmapFor('earth')
    const flipped = new Uint8Array(m.width * m.height)
    for (let r = 0; r < m.height; r++) for (let c = 0; c < m.width; c++) flipped[r * m.width + c] = m.data[r * m.width + (m.width - 1 - c)]
    const params = planetParams(PSEUDO_REAL.planets[0], 1)
    const mirrored: HeightmapInput = { ...m, data: flipped, key: 'earth-mirrored' }
    expect(earthChecks(generatePlanet(PSEUDO_REAL.planets[0].seed, { ...params, heightmap: mirrored })).length).toBeGreaterThan(0)
  })

  it('pseudo-real planet-a: oceans at 0, continents above, the Himalaya near the top of its 88 m', () => {
    expect(earthChecks(earth())).toEqual([])
    expect(earth().maxHeight).toBeCloseTo(88.49, 2)
  })
})

describe('Mars height map', () => {
  it('Olympus Mons near the top of the 219 m relief, Hellas near the bottom', () => {
    const d = planetDescriptor(PSEUDO_REAL.planets[1], 1)
    expect(d.heightAt(dir(...MARS.olympus))).toBeGreaterThan(0.75 * d.maxHeight)
    expect(d.heightAt(dir(...MARS.hellas))).toBeLessThan(0.25 * d.maxHeight)
  })
})

describe('tile worker cache key', () => {
  it('names the map by its key, not its 131,072 bytes', () => {
    const params = planetParams(PSEUDO_REAL.planets[0], 1)
    const k = descriptorKey(PSEUDO_REAL.planets[0].seed, params)
    expect(k.length).toBeLessThan(2000)
    expect(k).toContain('earth')
    expect(descriptorKey(1, planetParams(TOY.planets[0], 1))).not.toContain('heightmap')
  })
})

describe('provenance (alpha A2: a published build ships only public-domain height data)', () => {
  // The generated header is the record: it names the source and its public-domain basis. Known positive: the
  // SolarHitchHiker-era files (licence "NOT confirmed") failed this check before the re-bake.
  const files = import.meta.glob('./*Height.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  it('both maps present, each naming a public-domain source and no unlicensed one', () => {
    expect(Object.keys(files).sort()).toEqual(['./earthHeight.ts', './marsHeight.ts'])
    for (const [f, text] of Object.entries(files)) {
      const head = text.slice(0, text.indexOf('export const'))
      expect(head, f).toMatch(/public domain/i)
      expect(head, f).not.toMatch(/SolarHitchHiker|NOT confirmed/i)
    }
  })
})

describe('toy stays procedural', () => {
  it('no toy planet has a height map', () => {
    for (const p of TOY.planets) expect(planetParams(p, 1).heightmap).toBeUndefined()
  })
})
})
