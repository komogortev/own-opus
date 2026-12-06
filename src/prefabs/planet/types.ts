/** Plain 3-vector. Kept three-free so the descriptor can be used by physics or a worker. */
export interface Vec3Like {
  x: number
  y: number
  z: number
}

/** RGB in linear 0..1. */
export type Rgb = readonly [number, number, number]

/** A colour band: every elevation at or above `at` (and below the next stop) gets `color`. */
export interface ColorStop {
  /** Elevation in [0, 1], where `seaLevel` is the shore. */
  at: number
  color: Rgb
}

/**
 * Optional heightmap input, equirectangular, row 0 = north pole, east to the right.
 * Mapping: u = 0.5 + atan2(z, x) / 2π, v = 0.5 − asin(−y) / π (north = −Y, `PLANET_NORTH_Y`). Values are divided by `maxValue`.
 */
export interface HeightmapInput {
  width: number
  height: number
  data: ArrayLike<number>
  /** Value that maps to elevation 1. Default 255. */
  maxValue?: number
  /** Stable name of the map: tile workers key their descriptor cache by it instead of serialising `data`. */
  key?: string
}

export interface TerrainParams {
  /** Highest point above sea level, in world units. Default `radius * 0.05`. */
  maxHeight: number
  /** Elevation in [0, 1] that is sea level; below it the surface is flat water. Default 0.5. */
  seaLevel: number
  /** Base noise frequency on the unit sphere. Default 1.6. */
  frequency: number
  octaves: number
  lacunarity: number
  gain: number
  /** Noise → elevation contrast. Higher = more extreme land and sea. Default 1.6. */
  contrast: number
  /** Shapes land height: (land01)^exponent. >1 gives flatter lowlands, sharper peaks. Default 1.4. */
  exponent: number
}

/** Input to `generatePlanet`. Everything except `radius` has a default. */
export interface PlanetParams {
  /** Sea-level radius in world units. */
  radius: number
  /** Game-scale gravitational constant. Default 1. */
  G?: number
  /**
   * Mass. If omitted it is derived from `surfaceGravity` (M = g·r²/G).
   * Giving both is an error: one of them must be the derived quantity.
   */
  mass?: number
  /** Surface gravity at sea level. Default 9.81 when `mass` is omitted. */
  surfaceGravity?: number
  /**
   * Parent body, for the Laplace sphere of influence a·(m/M)^(2/5).
   * Without it, soiRadius = radius · soiFactor.
   */
  parent?: { mass: number; orbitRadius: number }
  /** Used only without `parent`. Default 8. */
  soiFactor?: number
  terrain?: Partial<TerrainParams>
  /** Replaces the noise elevation with sampled heightmap values. */
  heightmap?: HeightmapInput
  /** Colour bands by elevation. Default: one of the presets, picked by seed. */
  palette?: ColorStop[]
  /** A preset by name in place of the seed's draw (the seed still draws, so its other values stay). */
  preset?: string
  /** Ice caps by geographic latitude (`colorAt`); none when unset. */
  polarIce?: PolarIce
}

/** Ice caps: land poleward of `landDeg` (south, north; degrees, both positive) and sea poleward of `seaDeg` is ice. */
export interface PolarIce {
  landDeg: readonly [number, number]
  seaDeg: number
}

/** The single source of truth for one planet: render, physics and gameplay all read this. */
export interface PlanetDescriptor {
  readonly kind: 'planet'
  /** Normalised 32-bit seed. */
  readonly seed: number
  /** Name of the palette preset, or 'custom'. */
  readonly paletteName: string

  // physical props (game scale)
  readonly G: number
  readonly mass: number
  /** Sea-level radius: the ball collider radius. */
  readonly radius: number
  /** G·mass / radius² */
  readonly surfaceGravity: number
  readonly soiRadius: number
  /** Upper bound of heightAt(). The tallest surface point is at most radius + maxHeight. */
  readonly maxHeight: number

  readonly terrain: Readonly<TerrainParams>
  readonly palette: readonly ColorStop[]

  /** Height above sea level (≥ 0) along `direction` (any length, not zero). */
  heightAt(direction: Vec3Like): number
  /** radius + heightAt(direction). */
  surfaceRadiusAt(direction: Vec3Like): number
  /** Raw elevation in [0, 1] along `direction` (below `terrain.seaLevel` = water). */
  elevationAt(direction: Vec3Like): number
  /** Toon band colour for an elevation. */
  colorAtElevation(elevation: number): Rgb
  /** The colour drawn at a direction with that elevation: the band, or ice where `polarIce` says (meshes use this). */
  colorAt(direction: Vec3Like, elevation: number): Rgb
  /** G·mass / r² at distance r from the centre. */
  gravityAt(distance: number): number
}

/** Subdivision presets; a number means segments per cube face edge. */
export type PlanetDetail = 'low' | 'mid' | 'high' | number
