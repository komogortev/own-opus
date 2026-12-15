import type { ColorStop, Rgb } from './types'
import { PALETTE } from '@/render/palette'

// Presets are authored as sRGB hex; vertex colours are linear (three's colour management).
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
const hex = (h: number): Rgb => [
  toLinear(((h >> 16) & 255) / 255),
  toLinear(((h >> 8) & 255) / 255),
  toLinear((h & 255) / 255),
]

/** The ice caps' colour (`PlanetParams.polarIce`): the temperate preset's snow. */
export const ICE_RGB: Rgb = hex(PALETTE['planet.ice'])

/**
 * A preset lists water bands by fraction of sea level (0 = deepest, 1 = shore)
 * and land bands by fraction of land height (0 = shore, 1 = highest peak).
 */
interface Preset {
  name: string
  water: [number, number][]
  land: [number, number][]
}

export const PALETTE_PRESETS: readonly Preset[] = [
  {
    name: 'temperate',
    water: [[0, 0x1d3b8a], [0.55, 0x2f63c4], [0.85, 0x4fa3e0]],
    land: [[0, 0xe8d58a], [0.06, 0x5cb85c], [0.35, 0x3d8b3d], [0.6, 0x8a7356], [0.82, 0xf4f4f8]],
  },
  {
    name: 'desert',
    water: [[0, 0x2a5b6e], [0.7, 0x3f8f9e]],
    land: [[0, 0xf2dc9b], [0.15, 0xe3b766], [0.45, 0xc98a45], [0.75, 0x9c5b35]],
  },
  {
    name: 'ice',
    water: [[0, 0x1f3f66], [0.6, 0x3e78a8], [0.9, 0x9fd0ea]],
    land: [[0, 0xdbeef7], [0.3, 0xb7d6ea], [0.6, 0x8fa9bf], [0.85, 0xffffff]],
  },
  {
    name: 'alien',
    water: [[0, 0x3a1452], [0.6, 0x6a2c8c], [0.9, 0xa35ac2]],
    land: [[0, 0xf6c445], [0.1, 0xd84f8a], [0.4, 0x9b2f6f], [0.7, 0x5b2a86], [0.9, 0xffe6f2]],
  },
]

/**
 * Presets only named, never drawn by a seed (the draw is `rng × PALETTE_PRESETS.length`: one more there would recolour
 * every seeded planet). The Moon (Q100): dark maria in the basins, grey to pale highlands; palette slots, no literals.
 */
const NAMED_PRESETS: readonly Preset[] = [
  {
    // Earth on its real heights (pseudo-real, outside-world 2026-12-05): no sand band (on real heights it painted every
    // lowland, the Amazon and Siberia, as beach); green lowlands, browns from ≈ 2 km, snow from ≈ 6 km; the ice caps
    // come from `polarIce`. Light shelf water so the coastlines read from orbit.
    name: 'earth',
    water: [[0, PALETTE['planet.earth.deep']], [0.6, PALETTE['planet.earth.sea']], [0.93, PALETTE['planet.earth.shelf']]],
    land: [
      [0, PALETTE['planet.earth.low']],
      [0.1, PALETTE['planet.earth.green']],
      [0.24, PALETTE['planet.earth.upland']],
      [0.36, PALETTE['planet.earth.mountain']],
      [0.55, PALETTE['planet.earth.high']],
      [0.72, PALETTE['planet.ice']],
    ],
  },
  {
    // Mars on its real heights (owner 2026-12-14): land fractions over MOLA's −8,068 .. +21,134 m, cut on the drawn
    // surface's own spread (2026-12-14, 20,000 even samples): 0.06 ≈ −6.3 km (Hellas, Argyre: ≈ 1 %), 0.19 ≈ −2.5 km
    // (the northern plains below: ≈ 34 %), 0.28 ≈ +0.1 km (the datum: ≈ 22 %), 0.36 ≈ +2.4 km (the southern highlands
    // below: ≈ 36 %), 0.5 ≈ +6.5 km (Tharsis and Elysium below: ≈ 7 %; the volcanoes above: ≈ 1 %). No sea, so no
    // water bands: its sea level is its lowest point.
    name: 'mars',
    water: [],
    land: [
      [0, PALETTE['planet.mars.basin']],
      [0.06, PALETTE['planet.mars.plains']],
      [0.19, PALETTE['planet.mars.rust']],
      [0.28, PALETTE['planet.mars.highland']],
      [0.36, PALETTE['planet.mars.plateau']],
      [0.5, PALETTE['planet.mars.summit']],
    ],
  },
  {
    // Toy Mars (planet-b; owner 2026-12-14, flying the toy: "Why is Mars still colored in Earth's palette?"): the 'mars'
    // colours re-cut on the toy's noise elevation (seed 4, no sea: `seaLevel` 0), whose spread is not MOLA's: centred
    // near 0.5 and clamped at both ends (≈ 2.5 % of its ground at 0, ≈ 3.3 % at 1; 40,000 even samples). Stops at the
    // toy's quantiles for Mars's band shares (≈ 1 / 34 / 22 / 36 / 7 / 1 %): 0.01 the floor's flats only, 0.39 ≈ 35 %,
    // 0.54 ≈ 57 %, 0.9 ≈ 93 %, 0.99 the clamped tops.
    name: 'mars-toy',
    water: [],
    land: [
      [0, PALETTE['planet.mars.basin']],
      [0.01, PALETTE['planet.mars.plains']],
      [0.39, PALETTE['planet.mars.rust']],
      [0.54, PALETTE['planet.mars.highland']],
      [0.9, PALETTE['planet.mars.plateau']],
      [0.99, PALETTE['planet.mars.summit']],
    ],
  },
  {
    name: 'moon',
    water: [[0, PALETTE['tmpl.ext.module']], [0.6, PALETTE['tmpl.panelB']]],
    land: [[0, PALETTE['street.stone']], [0.4, PALETTE['tmpl.deco.stone']], [0.8, PALETTE['tmpl.panel']]],
  },
]

/** A preset by name; throws on an unknown one (a typo must not fall back to the seed's draw silently). */
export function presetNamed(name: string): Preset {
  const p = [...PALETTE_PRESETS, ...NAMED_PRESETS].find((x) => x.name === name)
  if (!p) throw new Error(`no planet colour preset "${name}"`)
  return p
}

/** Resolve a preset into absolute elevation stops for a given sea level. Sorted ascending. */
export function paletteFromPreset(preset: Preset, seaLevel: number): ColorStop[] {
  const stops: ColorStop[] = []
  for (const [f, c] of preset.water) stops.push({ at: f * seaLevel, color: hex(c) })
  for (const [f, c] of preset.land) stops.push({ at: seaLevel + f * (1 - seaLevel), color: hex(c) })
  return stops
}

/** Stepped (toon) lookup: the colour of the highest stop at or below `elevation`. */
export function bandColor(stops: readonly ColorStop[], elevation: number): Rgb {
  let c = stops[0].color
  for (const s of stops) {
    if (elevation >= s.at) c = s.color
    else break
  }
  return c
}
