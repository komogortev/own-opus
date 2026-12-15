/**
 * Toy distances read as their real equivalents at the helm (owner 2026-12-14: "I would love to see equivalent of real
 * distances with real measurements while performing an our calculated kilometers equivalent underneath the hood";
 * offered per-target rescaling: "Per target, real distances"). The physics keeps toy units; the bracket labels, the
 * lock's distance and the aim distance scale per target, since the toy squashes unevenly (Earth's radius ×3,186, the
 * station's height ×100, the orbits by the grade and D):
 *
 *  - the station's planet, she in its SOI: her height on an anchored curve (`heightCurve`); another body she is in the
 *    SOI of: its ground by its real radius / toy radius;
 *  - another body: by its orbit's real / toy size (the Moon by the real Earth–Moon distance, a planet by its real
 *    semi-major axis; from a moon's SOI its own planet by that moon's orbit); the Sun by her planet's (1 AU from Earth);
 *  - the station and its docks: toy metres within `NEAR_STATION_M` of it (docking: a real equivalent means nothing
 *    there), else by its real height (`REAL_STATION_ALT_M`) / toy height.
 *
 * Speeds and times stay toy (game time is real time: a converted distance over a toy time would read as a huge speed).
 * Pseudo-real is not converted (its bodies already carry real proportions, × 1/100).
 */
import { SOLAR } from '@/universe/solarData'
import { stationOrbit, type StationSpec, type UniverseFrames } from '@/universe/station'
import type { PlanetSpec } from '@/universe/scale'
import type { StationLayer } from '@/station/StationLayer'
import type { Target } from './bracketTargets'

/** Within this of the station (toy m), its and its docks' distances stay toy metres [proposal]. */
export const NEAR_STATION_M = 5_000
/** The real station's height, m (the ISS's ~400 km, as `realScaleProfile`). */
export const REAL_STATION_ALT_M = 400_000

/** The toy bodies' real counterparts (the pseudo-real profile builds planet-a from Earth, planet-b from Mars). */
const REAL_OF: Readonly<Record<string, 'earth' | 'mars' | 'moon'>> = { 'planet-a': 'earth', 'planet-b': 'mars', moon: 'moon' }

/** A toy distance to a target as its real equivalent, m; `herBody` the body she is in the SOI of (or null). */
export type RealScale = (t: Pick<Target, 'id' | 'cls'>, distanceM: number, herBody: string | null) => number

export function realScale(frames: UniverseFrames, station: StationSpec): RealScale {
  const specs = new Map<string, PlanetSpec>(frames.bodies.map((b) => [b.id, b]))
  const parentOf = (id: string) => frames.planets.find((p) => p.moon?.id === id)?.id ?? id
  const radiusRatio = (id: string) => {
    const r = REAL_OF[id], s = specs.get(id)
    return r && s ? ((SOLAR[r].diameterKm / 2) * 1000) / s.radiusM : 1
  }
  const orbitRatio = (id: string) => {
    const r = REAL_OF[id], s = specs.get(id)
    return r && s ? (SOLAR[r].distanceMkm * 1e9) / s.orbit.semiMajorAxis : 1
  }
  const stationRatio = REAL_STATION_ALT_M / (stationOrbit(station).semiMajorAxis - station.parent.radiusM)
  const home = heightCurve(frames, station)
  return (t, d, herBody) => {
    if (t.cls === 'Station' || t.cls === 'Dock') return d < NEAR_STATION_M ? d : d * stationRatio
    if (t.cls === 'Star') return d * orbitRatio(herBody ? parentOf(herBody) : 'planet-a')
    if (t.id === herBody) return t.id === home.planet ? home.at(d) : d * radiusRatio(t.id)
    // a moon and its own planet, either way round: the moon's orbit (review: Earth from the Moon's SOI read 3 million km)
    if (herBody && parentOf(herBody) !== herBody && parentOf(herBody) === t.id) return d * orbitRatio(herBody)
    return d * orbitRatio(t.id)
  }
}

/**
 * Height above the station's planet on an anchored curve (owner 2026-12-15: "Anchored curve"): the toy squashes unevenly
 * (its station 2 radii up, the real one 0.06), so no one factor reads both the ground and the station true. Pinned at
 * 0 → 0, the station's height → `REAL_STATION_ALT_M`, the Moon's centre's height → the real one (384,400 km less Earth's
 * radius): straight from the ground to the station (× 100), on a log scale past it (a power law through the anchors), past
 * the Moon the last stretch's: only ever rising.
 */
export function heightCurve(frames: UniverseFrames, station: StationSpec): { planet: string; at: (h: number) => number } {
  const e = station.parent
  const real = REAL_OF[e.id]
  const pts: [number, number][] = [[0, 0], [stationOrbit(station).semiMajorAxis - e.radiusM, REAL_STATION_ALT_M]]
  const m = frames.bodies.find((b) => b.id === e.moon?.id)
  if (m && real) pts.push([m.orbit.semiMajorAxis - e.radiusM, SOLAR.moon.distanceMkm * 1e9 - (SOLAR[real].diameterKm / 2) * 1000])
  return {
    planet: e.id,
    at: (h) => {
      let i = 1
      while (i < pts.length - 1 && h > pts[i]![0]) i++
      const [x0, y0] = pts[i - 1]!, [x1, y1] = pts[i]!
      if (x0 <= 0 || h <= 0) return y0 + ((h - x0) * (y1 - y0)) / (x1 - x0) // from the ground: straight (× 100)
      // past the station, on a log scale: straight, 10 % over it read 25,575 km on the toy tier (review); so ~816 km
      return y0 * Math.pow(h / x0, Math.log(y1 / y0) / Math.log(x1 / x0))
    },
  }
}

/**
 * The scale for this station scene's labels: on the toy (its planet's ground is noise, no height map: only the toy and
 * pseudo-real grades are played, and pseudo-real always carries height maps), else null (labels as they are).
 */
export function realLabels(layer: Pick<StationLayer, 'spec' | 'system'>): RealScale | null {
  if (!layer.system || !layer.spec?.parent || layer.spec.parent.heightmap) return null // a bench without a system or planet: as is
  return realScale(layer.system.frames, layer.spec)
}

/**
 * The aim distance (R3) as shown: a hit on her body's ground by the scale at her height (the ray is no height: fed to the
 * curve, a horizon look read 104,677 km, review), so a slant reads in proportion; the station's hull (any mesh hit) as
 * the station. `herHeight` m above her ground (`Ship.altitude`; Infinity without a body).
 */
export function aimReal(hit: { d: number; ground: boolean }, real: RealScale | null, herBody: string | null, herHeight: number): number {
  if (!real || !Number.isFinite(hit.d)) return hit.d
  if (!hit.ground) return real({ id: 'station', cls: 'Station' }, hit.d, herBody)
  if (!herBody) return hit.d
  const at = Math.max(1, Number.isFinite(herHeight) ? herHeight : hit.d) // on the ground: its first metre's scale; unknown: as if straight down
  return (hit.d * real({ id: herBody, cls: 'Planet' }, at, herBody)) / at
}

/** `realLabels`, built once per system (its frames are fixed for the scene's life). */
export function realLabelsCached(): (layer: Pick<StationLayer, 'spec' | 'system'>) => RealScale | null {
  let key: unknown = undefined
  let made: RealScale | null = null
  return (layer) => {
    if (layer.system !== key) (key = layer.system), (made = realLabels(layer))
    return made
  }
}
