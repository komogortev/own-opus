import { beforeAll, describe, expect, it } from 'vitest'
import { generatePlanet } from './generatePlanet'
import { paletteFromPreset, presetNamed } from './palettes'
import type { PlanetDescriptor } from './types'
import { loadHeightmaps } from '@/universe/heightmaps'
import { PSEUDO_REAL, TOY, pseudoReal, type ScaleProfile } from '@/universe/profiles'
import { PS_MODIFIERS, REAL_VIEW_SCALE, realScaleProfile } from '@/universe/realScaleProfile'
import { planetParams } from '@/universe/scale'

// Owner 2026-12-14: "mars shares earth palette and should have own". Before this, pseudo-real Mars named no palette and
// its seed (4) drew 'temperate', the toy Earth's green and blue bands.

const planetFor = (p: ScaleProfile, standsFor: string): PlanetDescriptor => {
  const spec = p.planets.find((x) => p.standsFor[x.id] === standsFor)
  if (!spec) throw new Error(`${p.label}: no planet stands for ${standsFor}`)
  return generatePlanet(spec.seed, planetParams(spec, 1))
}

/** Land colours at 41 heights from the shore to the highest peak, as [r, g, b] linear. */
const landColours = (d: PlanetDescriptor) => {
  const sea = d.terrain.seaLevel
  return Array.from({ length: 41 }, (_, i) => d.colorAtElevation(sea + ((1 - sea) * i) / 40))
}

/** Not a red-brown: green or blue at or above red, or blue above green. */
const off = ([r, g, b]: readonly number[]) => g >= r || b >= r || b > g
/** Heights (of 41) whose land colour is not a red-brown. */
const notRust = (d: PlanetDescriptor) => landColours(d).filter(off).length

const MARS_PROFILES: [string, () => ScaleProfile][] = [
  ['pseudo-real', () => pseudoReal()],
  ['pseudo-real P1', () => PSEUDO_REAL],
  ['pseudo-real PS', () => realScaleProfile(REAL_VIEW_SCALE, PS_MODIFIERS)],
]

describe('Mars has its own colours', () => {
  beforeAll(async () => void (await loadHeightmaps()))

  it('known positive: pseudo-real Mars without a named palette draws temperate, with green land', () => {
    const spec = pseudoReal().planets.find((x) => x.id === 'planet-b')!
    const unnamed = generatePlanet(spec.seed, planetParams({ ...spec, palette: undefined }, 1))
    expect(unnamed.paletteName).toBe('temperate')
    expect(notRust(unnamed)).toBeGreaterThan(10)
  })

  it('the toy keeps its seeded draw (fork B4: toy unchanged)', () => {
    expect(generatePlanet(TOY.planets[1]!.seed, planetParams(TOY.planets[1]!, 1)).paletteName).toBe('temperate')
  })

  it('known positive: the band check rejects green, blue, and blue over green', () => {
    expect(paletteFromPreset(presetNamed('temperate'), 0.5).filter(({ color }) => off(color)).length).toBeGreaterThan(3)
    expect([[0.5, 0.2, 0.3]].filter(off)).toHaveLength(1) // red first, but blue over green: a purple, not a rust
  })

  it.each(MARS_PROFILES)('%s Mars is drawn in its own preset, red-brown from its lowest basin to its highest peak', (_, make) => {
    const mars = planetFor(make(), 'mars')
    expect(mars.paletteName).toBe('mars')
    expect(notRust(mars)).toBe(0)
  })

  it("the 'mars' preset has no water bands, and none of its bands is green or blue", () => {
    const mars = presetNamed('mars')
    expect(mars.water).toEqual([])
    const stops = paletteFromPreset(mars, 0)
    expect(stops.length).toBeGreaterThanOrEqual(4)
    expect(stops.filter(({ color }) => off(color))).toEqual([])
  })

  it.each(MARS_PROFILES)('%s Earth keeps its own colours', (_, make) => {
    expect(planetFor(make(), 'earth').paletteName).toBe('earth')
  })
})
