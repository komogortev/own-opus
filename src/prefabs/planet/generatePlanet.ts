import { createNoise3, fbm3 } from '../noise'
import { createRng, normalizeSeed } from '../random'
import { ICE_RGB, PALETTE_PRESETS, bandColor, paletteFromPreset, presetNamed } from './palettes'
import type { HeightmapInput, PlanetDescriptor, PlanetParams, TerrainParams, Vec3Like } from './types'

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

function assertPositive(name: string, v: number): void {
  if (!(Number.isFinite(v) && v > 0)) throw new Error(`${name} must be a positive finite number, got ${v}`)
}

/**
 * Which way a planet's north points along its body Y (outside-world, 2026-12-05): −1. Every orbit and every spin in the
 * system runs +X → +Z (`orbitPosition`; prograde spins, Q102), clockwise seen from +Y, so by the right-hand rule a
 * planet's spin axis, its geographic north, points to −Y. A map laid with north at +Y and east toward +Z is a mirror
 * image seen from outside (it was: Arabia and India west of Africa); with north at −Y the globe is the right way round
 * and still turns eastward, so the sun rises in the east and each ground-track lap starts further west.
 */
export const PLANET_NORTH_Y = -1

/** Geographic latitude, degrees, of a body-frame direction (any length; north = `PLANET_NORTH_Y`). */
export function geoLatDeg(d: Vec3Like): number {
  const len = Math.hypot(d.x, d.y, d.z)
  return (Math.asin(Math.max(-1, Math.min(1, (PLANET_NORTH_Y * d.y) / len))) * 180) / Math.PI
}

/** Geographic longitude, degrees east, of a body-frame direction (east = the way the planet turns, +X → +Z). */
export function geoLonDeg(d: Vec3Like): number {
  return (Math.atan2(d.z, d.x) * 180) / Math.PI
}

/** Bilinear sample of an equirectangular heightmap along a unit direction. Returns [0, 1]. */
function sampleHeightmap(map: HeightmapInput, x: number, y: number, z: number): number {
  const max = map.maxValue ?? 255
  const u = 0.5 + Math.atan2(z, x) / (2 * Math.PI)
  const v = 0.5 - Math.asin(Math.max(-1, Math.min(1, PLANET_NORTH_Y * y))) / Math.PI
  const fx = u * map.width - 0.5
  const fy = Math.max(0, Math.min(map.height - 1, v * map.height - 0.5))
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const tx = fx - x0
  const ty = fy - y0
  const y1 = Math.min(map.height - 1, y0 + 1)
  const wrap = (i: number) => ((i % map.width) + map.width) % map.width
  const at = (ix: number, iy: number) => map.data[iy * map.width + wrap(ix)] / max
  const top = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx
  const bottom = at(x0, y1) * (1 - tx) + at(x0 + 1, y1) * tx
  return clamp01(top * (1 - ty) + bottom * ty)
}

/**
 * Pure and deterministic: the same (seed, params) always gives the same planet, and nothing
 * here touches `Math.random`, the DOM or three.js. Build the mesh separately with `buildMesh`.
 */
export function generatePlanet(seed: number | string, params: PlanetParams): PlanetDescriptor {
  const s = normalizeSeed(seed)
  const radius = params.radius
  assertPositive('radius', radius)
  const G = params.G ?? 1
  assertPositive('G', G)

  if (params.mass !== undefined && params.surfaceGravity !== undefined) {
    throw new Error('give mass or surfaceGravity, not both: one is derived from the other')
  }
  let mass: number
  if (params.mass !== undefined) {
    assertPositive('mass', params.mass)
    mass = params.mass
  } else {
    const g = params.surfaceGravity ?? 9.81
    assertPositive('surfaceGravity', g)
    mass = (g * radius * radius) / G
  }
  // Always recomputed from mass so the descriptor is self-consistent by construction.
  const surfaceGravity = (G * mass) / (radius * radius)

  const terrain: TerrainParams = {
    maxHeight: radius * 0.05,
    seaLevel: 0.5,
    frequency: 1.6,
    octaves: 5,
    lacunarity: 2,
    gain: 0.5,
    contrast: 1.6,
    exponent: 1.4,
    ...params.terrain,
  }
  if (!(terrain.maxHeight >= 0)) throw new Error(`terrain.maxHeight must be ≥ 0, got ${terrain.maxHeight}`)
  if (!(terrain.seaLevel >= 0 && terrain.seaLevel < 1)) throw new Error(`terrain.seaLevel must be in [0, 1), got ${terrain.seaLevel}`)
  const maxHeight = terrain.maxHeight

  let soiRadius: number
  if (params.parent) {
    assertPositive('parent.mass', params.parent.mass)
    assertPositive('parent.orbitRadius', params.parent.orbitRadius)
    soiRadius = params.parent.orbitRadius * Math.pow(mass / params.parent.mass, 0.4)
  } else {
    const f = params.soiFactor ?? 8
    assertPositive('soiFactor', f)
    soiRadius = radius * f
  }
  // The SOI must at least enclose the tallest mountain, or a player standing on it would leave the planet.
  soiRadius = Math.max(soiRadius, (radius + maxHeight) * 1.1)

  // All variation is drawn from this one stream, in a fixed order.
  const rng = createRng(s)
  const noise = createNoise3(Math.floor(rng() * 0xffffffff))
  const offX = (rng() - 0.5) * 200
  const offY = (rng() - 0.5) * 200
  const offZ = (rng() - 0.5) * 200
  const presetIndex = Math.floor(rng() * PALETTE_PRESETS.length)
  const preset = params.preset ? presetNamed(params.preset) : PALETTE_PRESETS[presetIndex]
  const palette = params.palette
    ? [...params.palette].sort((a, b) => a.at - b.at)
    : paletteFromPreset(preset, terrain.seaLevel)
  const paletteName = params.palette ? 'custom' : preset.name
  const heightmap = params.heightmap
  if (heightmap && heightmap.data.length < heightmap.width * heightmap.height) {
    throw new Error('heightmap.data is shorter than width * height')
  }
  const fbmOpts = {
    octaves: terrain.octaves,
    frequency: terrain.frequency,
    lacunarity: terrain.lacunarity,
    gain: terrain.gain,
  }

  const elevationAt = (d: Vec3Like): number => {
    const len = Math.hypot(d.x, d.y, d.z)
    if (!(len > 0)) throw new Error('direction must be non-zero')
    const x = d.x / len
    const y = d.y / len
    const z = d.z / len
    if (heightmap) return sampleHeightmap(heightmap, x, y, z)
    const n = fbm3(noise, x + offX, y + offY, z + offZ, fbmOpts)
    return clamp01(0.5 + n * terrain.contrast)
  }

  const heightFromElevation = (e: number): number => {
    const sea = terrain.seaLevel
    if (e <= sea) return 0
    return Math.pow((e - sea) / (1 - sea), terrain.exponent) * maxHeight
  }

  const heightAt = (d: Vec3Like) => heightFromElevation(elevationAt(d))

  const ice = params.polarIce
  const colorAt = (d: Vec3Like, e: number) => {
    if (ice) {
      const lat = geoLatDeg(d)
      const isIce = e > terrain.seaLevel ? lat <= -ice.landDeg[0] || lat >= ice.landDeg[1] : Math.abs(lat) >= ice.seaDeg
      if (isIce) return ICE_RGB
    }
    return bandColor(palette, e)
  }

  return Object.freeze({
    kind: 'planet' as const,
    seed: s,
    paletteName,
    G,
    mass,
    radius,
    surfaceGravity,
    soiRadius,
    maxHeight,
    terrain: Object.freeze({ ...terrain }),
    palette: Object.freeze(palette),
    heightAt,
    surfaceRadiusAt: (d: Vec3Like) => radius + heightAt(d),
    elevationAt,
    colorAtElevation: (e: number) => bandColor(palette, e),
    colorAt,
    gravityAt: (r: number) => (G * mass) / (r * r),
  })
}
