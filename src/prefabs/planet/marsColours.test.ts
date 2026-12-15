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

  // Owner 2026-12-14, flying the toy: "Why is Mars still colored in Earth's palette?" (fork B4 had kept the toy unchanged)
  it("known positive: toy planet-b as main had it (no palette, the seed's sea) draws temperate, green and blue", () => {
    const spec = TOY.planets[1]!
    const before = generatePlanet(spec.seed, planetParams({ ...spec, palette: undefined, terrain: undefined }, 1))
    expect(before.paletteName).toBe('temperate')
    expect(before.terrain.seaLevel).toBe(0.5)
    expect(notRust(before)).toBeGreaterThan(10)
  })

  it("toy planet-b is Mars: its own cut of the 'mars' colours ('mars-toy'), red-brown everywhere, no sea", () => {
    const spec = TOY.planets[1]!
    const mars = generatePlanet(spec.seed, planetParams(spec, 1))
    expect(mars.paletteName).toBe('mars-toy')
    expect(mars.terrain.seaLevel).toBe(0)
    expect(notRust(mars)).toBe(0)
    expect(presetNamed('mars-toy').water).toEqual([])
    // the same six colours as pseudo-real Mars, in the same order
    expect(presetNamed('mars-toy').land.map(([, c]) => c)).toEqual(presetNamed('mars').land.map(([, c]) => c))
  })

  it("toy planet-b's bands cover its ground in Mars's shares (the 'mars' preset's comment), within a few points", () => {
    const spec = TOY.planets[1]!
    const mars = generatePlanet(spec.seed, planetParams(spec, 1))
    const stops = paletteFromPreset(presetNamed('mars-toy'), 0).map((x) => x.at)
    const count = new Array(stops.length).fill(0)
    const N = 20_000
    for (let i = 0; i < N; i++) {
      const y = 1 - (2 * (i + 0.5)) / N
      const r = Math.sqrt(1 - y * y)
      const t = i * 2.399963 // golden angle: even samples over the sphere
      const e = mars.elevationAt({ x: r * Math.cos(t), y, z: r * Math.sin(t) })
      let k = 0
      while (k + 1 < stops.length && e >= stops[k + 1]!) k++
      count[k]++
    }
    const share = count.map((c) => (100 * c) / N)
    console.info(`[toy mars] band shares basin / plains / rust / highland / plateau / summit: ${share.map((x) => x.toFixed(1)).join(' / ')} %`)
    // Mars (MOLA): ≈ 1 / 34 / 22 / 36 / 7 / 1 %; the toy's noise clamps ≈ 2.5 % of its ground at the floor, ≈ 3.3 % at the top
    const MARS = [1, 34, 22, 36, 7, 1]
    share.forEach((x, k) => expect(Math.abs(x - MARS[k]!)).toBeLessThan(4))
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
