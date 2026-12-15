/**
 * The one scale source (S3c, owner decision 2026-11-30, PLAN §5 "Scale"): every body is defined
 * ONCE, in metres and seconds, with real surface gravity. A layer never invents its own numbers: it
 * converts these with its `unitsPerMetre`.
 *
 *  - lengths   × u           (radius, terrain relief, orbit semi-major axis, SOI)
 *  - gravity   × u           (g in layer units/s² = 9.81 · u; so μ = g·R² scales by u³)
 *  - speeds    × u, times unchanged
 *
 * Layout: the S3a system shrunk by a uniform 1/4000 (planet-a 8,000 km → 2 km, orbit 400,000 km →
 * 100 km). Orbit periods stay at 90 s / 240 s of game time: the planets are kinematic (analytic
 * orbits, the star does not pull), so no physical law ties period to distance here, and the S3a
 * flight timing was tuned against those periods.
 */
import { generatePlanet } from '@/prefabs/planet/generatePlanet'
import type { PlanetDescriptor, PlanetParams, PolarIce, TerrainParams, Vec3Like } from '@/prefabs/planet/types'
import type { QuadtreeParams } from '@/prefabs/planet/tiles/quadtree'
import type { KeplerOrbit } from '@/layers/system/orbit'
import { heightmapFor, heightmapRange, type HeightmapId } from './heightmaps'
import { circularPeriod } from './frames'
import { SOLAR } from './solarData'

/** Real surface gravity for every planet class so far, m/s². */
export const EARTH_G = 9.81

/** Character height (eye ≈ 1.7 m); the haze is tuned against this eye height. */
export const CHARACTER_HEIGHT_M = 1.8

/**
 * System layer: 1 unit = 250 m. With it the S3a layout keeps its layer-unit numbers (planet-a is 8
 * units, its orbit 400 units), so the camera clip range, starfield shell, free-fly speeds and
 * screen-fraction detail bands carry over unchanged. Only gravity changes: it is now physical
 * (9.81 m/s² = 0.03924 units/s²) instead of 9.81 units/s².
 */
export const SYSTEM_UNITS_PER_METRE = 1 / 250

export interface StarSpec {
  id: string
  radiusM: number
  colour: number
}

export interface PlanetSpec {
  id: string
  seed: number
  /** Sea-level radius, m. */
  radiusM: number
  /** Surface gravity at sea level, m/s²: the planet's μ = g·R² (orbits, the system layer). */
  surfaceGravity: number
  /**
   * Gravity on the ground, m/s² (the surface layer: walking, dropped objects); unset = `surfaceGravity`. Pseudo-real
   * scales `surfaceGravity` × 1/100 to keep orbits real-time and walks at the real value (owner 2026-12-08: "Yes, walk
   * at 9.81"), as the station keeps its own `artificialG`.
   */
  walkGravity?: number
  /** Highest terrain above sea level as a fraction of the radius (taller than true scale on purpose). */
  relief: number
  /** Shape parameters of the terrain (unit-free); `maxHeight` comes from `relief`. */
  terrain?: Partial<Omit<TerrainParams, 'maxHeight'>>
  /**
   * A moon's planet's μ = g·R², m³/s² (`moon.ts`, H4.6b, owner 2026-12-14: "Laplace radius"): set, the SOI is the
   * Laplace radius round that planet, a·(μ / μ_planet)^0.4 (a = `orbit.semiMajorAxis`), and `soiFactor` is unused.
   */
  parentMu?: number
  /**
   * No air and no sea (H4.6b: the Moon): no haze over its ground, and no ground counts as water (its flat lowland plains
   * sit at the base radius, where a planet's sea is). Unset = air and sea as the terrain makes them.
   */
  airless?: boolean
  /** SOI = radius × soiFactor (no Laplace SOI round the star: it has no mass in this spike yet; a moon's, `parentMu`). */
  soiFactor: number
  colour: number
  /** semiMajorAxis in METRES. */
  orbit: KeplerOrbit
  /** Spin period in universe seconds (toy default `TOY_SPIN_PERIOD_S`); the system layer turns the planet by it. */
  rotationPeriodS?: number
  /** Axial tilt to the orbit, degrees (data only so far: no layer tilts a planet yet). */
  obliquityDeg?: number
  /**
   * Real elevation in place of noise (pseudo-real, owner 2026-12-03): the map's sea byte value and below is sea level
   * (height 0); its top value reaches `relief × radius`, linearly.
   */
  heightmap?: { id: HeightmapId; seaValue: number }
  /** Colour preset by name (`prefabs/planet/palettes.ts`); default: one drawn by the seed. */
  palette?: string
  /** Ice caps by latitude (outside-world 2026-12-05: "I don't see the Antarctics in proper color"). */
  polarIce?: PolarIce
  /** Its moon (Q100, `moon.ts`): orbits this planet; the profiles set it. */
  moon?: PlanetSpec
}

/** The toy spin every planet had before profiles: 0.3 rad/s (≈ 20.9 s) `[proposal]`. Planet-a and planet-b turn slower (below: H4.6 gave planet-b a day of its own). */
export const TOY_SPIN_PERIOD_S = (2 * Math.PI) / 0.3

/** Planet-a's toy radius and the toy station's height above it (`station.ts` reads the height). */
export const PLANET_A_RADIUS_M = 2_000
export const TOY_STATION_ALTITUDE_M = 4_000

/**
 * The ISS's laps per sidereal day (92.7 min against 23.934 h; `orbitTimings.ts` measures it from `REAL`): the ratio that
 * draws the wave of the NASA ground-track maps, each lap starting ≈ 23° further west.
 */
export const ISS_LAPS_PER_DAY = 15.49

/**
 * Planet-a's toy day (owner 2026-12-05, "ISS-like LEO"): ISS_LAPS_PER_DAY laps of the toy station (≈ 466 s each, physical),
 * ≈ 7,222 s, ≈ 2 h real at pace ×1. At the old 20.9 s the planet turned 22 times per lap and the track was a spiral.
 */
export const TOY_EARTH_SPIN_PERIOD_S = ISS_LAPS_PER_DAY * circularPeriod(EARTH_G, PLANET_A_RADIUS_M, PLANET_A_RADIUS_M + TOY_STATION_ALTITUDE_M)

export const STAR_SPEC: StarSpec = { id: 'star', radiusM: 12_500, colour: 0xffd27a }

export const PLANET_A: PlanetSpec = {
  id: 'planet-a',
  seed: 1,
  radiusM: PLANET_A_RADIUS_M,
  surfaceGravity: EARTH_G,
  relief: 0.03, // 60 m
  soiFactor: 8,
  colour: 0x4fa3ff,
  palette: 'temperate', // it stands for Earth (owner 2026-12-05: "swap the planet to Earth"); its seed drew 'alien'
  // Antarctica and Greenland white, the Arctic sea frozen `[assumed]` (land south of 60° S / north of 66° N, sea past 78°)
  polarIce: { landDeg: [60, 66], seaDeg: 78 },
  orbit: { semiMajorAxis: 100_000, eccentricity: 0.05, period: 90, phase: 0, inclination: 0.03 },
  rotationPeriodS: TOY_EARTH_SPIN_PERIOD_S, // ISS-like: 15.49 station laps per day (owner 2026-12-05)
  obliquityDeg: 0,
}

export const PLANET_B: PlanetSpec = {
  id: 'planet-b',
  seed: 4, // seeds 1–3 draw the same palette preset (S2 note); 4 differs
  radiusM: 3_500,
  surfaceGravity: EARTH_G,
  relief: 0.03, // 105 m
  soiFactor: 8,
  colour: 0xe0734f,
  // Mars's colours on the toy (owner 2026-12-14: "Why is Mars still colored in Earth's palette?"): its seed drew
  // 'temperate'; no sea (its lowest ground is the base radius), the 'mars' colours cut on its own spread
  palette: 'mars-toy',
  terrain: { seaLevel: 0 },
  orbit: { semiMajorAxis: 225_000, eccentricity: 0.2, period: 240, phase: 2.1, inclination: -0.08 },
  // planet-a's day at Mars's day / Earth's (owner 2026-12-13: "Planet-a's day ×1.03"): at 0.3 rad/s (`TOY_SPIN_PERIOD_S`)
  // its ground ran at 1,050 m/s, faster than orbit, so nothing could land or stand on it (PLAN S4 H4.6)
  rotationPeriodS: TOY_EARTH_SPIN_PERIOD_S * (SOLAR.mars.rotationH / SOLAR.earth.rotationH),
  obliquityDeg: 0,
}

export const PLANET_SPECS: readonly PlanetSpec[] = [PLANET_A, PLANET_B]

export function planetSpec(id: string): PlanetSpec {
  const s = PLANET_SPECS.find((p) => p.id === id)
  if (!s) throw new Error(`no planet "${id}"`)
  return s
}

/**
 * A body's SOI over its radius: `soiFactor`, or for a moon (`parentMu` set) the Laplace radius round its planet,
 * a·(μ / μ_planet)^0.4 with μ = g·R² (H4.6b). Unit-free, so a layer's scale and `walkGravity` cannot move it (the
 * generator's own `params.parent` would need the planet's mass in each layer's units and gravity convention).
 */
export function soiFactorOf(spec: PlanetSpec): number {
  if (spec.parentMu === undefined) return spec.soiFactor
  const mu = spec.surfaceGravity * spec.radiusM * spec.radiusM
  return (spec.orbit.semiMajorAxis * Math.pow(mu / spec.parentMu, 0.4)) / spec.radiusM
}

/** Generator params for a planet in a layer with `unitsPerMetre` (1 = metres: the surface). */
export function planetParams(spec: PlanetSpec, unitsPerMetre: number): PlanetParams {
  const u = unitsPerMetre
  const maxHeight = spec.radiusM * spec.relief * u
  if (spec.heightmap) {
    const { max } = heightmapRange(spec.heightmap.id)
    return {
      radius: spec.radiusM * u,
      surfaceGravity: spec.surfaceGravity * u,
      soiFactor: soiFactorOf(spec),
      terrain: { ...spec.terrain, maxHeight, seaLevel: spec.heightmap.seaValue / max, exponent: 1 },
      heightmap: heightmapFor(spec.heightmap.id),
      preset: spec.palette,
      polarIce: spec.polarIce,
    }
  }
  return {
    radius: spec.radiusM * u,
    surfaceGravity: spec.surfaceGravity * u,
    soiFactor: soiFactorOf(spec),
    terrain: { ...spec.terrain, maxHeight },
    preset: spec.palette,
    polarIce: spec.polarIce,
  }
}

/** Generator params for the surface layer (metres): gravity on the ground is `walkGravity` when set. */
export function surfaceParams(spec: PlanetSpec): PlanetParams {
  return { ...planetParams(spec, 1), surfaceGravity: spec.walkGravity ?? spec.surfaceGravity }
}

/** The planet's descriptor in that layer's units. Every layer builds its planets through here. */
export function planetDescriptor(spec: PlanetSpec, unitsPerMetre: number): PlanetDescriptor {
  return generatePlanet(spec.seed, planetParams(spec, unitsPerMetre))
}

/** √(2Rh + h²): distance to the horizon of a sphere of radius R from height h above it. */
export function horizonDistance(radius: number, height: number): number {
  const h = Math.max(0, height)
  return Math.sqrt(2 * radius * h + h * h)
}

/**
 * Tile quadtree for walking a planet: deep enough that the leaf grid spacing is ≈ `leafSpacingM`
 * (S3b's 0.78 m). For R 2 km, 16 segments: 8 levels.
 */
export function surfaceTree(spec: PlanetSpec, leafSpacingM = 0.78, segments = 16): QuadtreeParams {
  const maxHeight = spec.radiusM * spec.relief
  const arc = ((spec.radiusM + maxHeight) * Math.PI) / 2 // a cube face edge's arc at the top of the relief
  return {
    radius: spec.radiusM,
    maxHeight,
    maxLevel: Math.max(0, Math.round(Math.log2(arc / segments / leafSpacingM))),
    segments,
  }
}

/** Evenly spread unit directions (Fibonacci sphere), deterministic. */
export function sampleDirections(n: number): Vec3Like[] {
  const out: Vec3Like[] = []
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n
    const r = Math.sqrt(1 - y * y)
    const a = i * Math.PI * (3 - Math.sqrt(5))
    out.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r })
  }
  return out
}

export interface DescriptorFingerprint {
  /** FNV-1a over the rounded values below. */
  hash: string
  /** [radius, g, μ, soi, maxHeight] in m, m/s², m³/s², m, m; then heightAt (m) per sample; then colours. */
  values: number[]
}

/**
 * What a layer's descriptor says about the planet, converted back to metres and rounded to the
 * micrometre: two layers hold the same planet iff the fingerprints match. Colour bands are compared
 * too (they are what the player sees).
 */
export function descriptorFingerprint(desc: PlanetDescriptor, unitsPerMetre: number, samples = 512): DescriptorFingerprint {
  const u = unitsPerMetre
  const um = (v: number) => Math.round(v * 1e6) / 1e6
  const sig = (v: number) => Number(v.toPrecision(9)) // relative rounding for values that span orders
  const values: number[] = [
    um(desc.radius / u),
    sig(desc.surfaceGravity / u),
    sig((desc.G * desc.mass) / (u * u * u)),
    um(desc.soiRadius / u),
    um(desc.maxHeight / u),
  ]
  for (const d of sampleDirections(samples)) {
    values.push(um(desc.heightAt(d) / u))
    const c = desc.colorAtElevation(desc.elevationAt(d))
    values.push(um(c[0]), um(c[1]), um(c[2]))
  }
  let h = 0x811c9dc5
  const s = values.join(',')
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return { hash: (h >>> 0).toString(16).padStart(8, '0'), values }
}
