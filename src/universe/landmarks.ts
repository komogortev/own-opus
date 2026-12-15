/**
 * Memorable places on the real bodies (owner 2026-12-14: "we could add the labels for memorable places, like Mars' famous
 * moon. What's the name for Zeus Palace?" — Olympus Mons; "Yes, pseudo-real"): a few per body, drawn at the helm as a
 * target while she is in that body's SOI (`bracketTargets`), pseudo-real only (the toy's ground is noise).
 *
 * Coordinates are planetocentric degrees, latitude north-positive and longitude EAST-positive in −180..180 (the game's
 * convention: `geoLonDeg` = atan2(z, x), the heightmaps' column 256 = 0°; a source's 0–360 °E longitude L is L − 360
 * past 180, a west longitude W is −W). The test checks the convention against the MOLA and GEBCO maps.
 *
 * The pseudo-real Moon has no heightmap (only Earth and Mars do): its places sit at their real coordinates on generated
 * ground, and which face the Moon turns to Earth is not modelled [known limit].
 */
import type { PlanetSpec } from './scale'

export interface Landmark {
  name: string
  latDeg: number
  /** East-positive, −180..180. */
  lonDeg: number
  /** A public reference for the coordinates. */
  source: string
}

export type LandmarkBody = 'earth' | 'mars' | 'moon'

export const LANDMARKS: Readonly<Record<LandmarkBody, readonly Landmark[]>> = {
  mars: [
    // 226.2 °E
    { name: 'Olympus Mons', latDeg: 18.65, lonDeg: 226.2 - 360, source: 'USGS Gazetteer of Planetary Nomenclature, Olympus Mons (18.65 N, 226.2 E)' },
    // 59.2 °W (the Gazetteer entry itself not reached; this is the commonly cited centre)
    { name: 'Valles Marineris', latDeg: -13.9, lonDeg: -59.2, source: 'Wikipedia, Valles Marineris (13.9 S, 59.2 W), commonly cited centre' },
    { name: 'Hellas Planitia', latDeg: -42.4, lonDeg: 70.5, source: 'Wikipedia / USGS Gazetteer, Hellas Planitia (42.4 S, 70.5 E)' },
  ],
  earth: [
    { name: 'Everest', latDeg: 27.9881, lonDeg: 86.925, source: 'Survey of Nepal / Wikipedia, Mount Everest (27.9881 N, 86.9250 E)' },
    { name: 'Mariana Trench', latDeg: 11.3733, lonDeg: 142.5917, source: 'Wikipedia, Challenger Deep (11.3733 N, 142.5917 E)' },
    { name: 'Dead Sea', latDeg: 31.5, lonDeg: 35.5, source: 'Wikipedia, Dead Sea (31.5 N, 35.5 E)' },
  ],
  moon: [
    // 11.36 °W
    { name: 'Tycho', latDeg: -43.31, lonDeg: -11.36, source: 'Wikipedia / the-moon.us, Tycho (43.31 S, 11.36 W)' },
    { name: 'Tranquility Base', latDeg: 0.6741, lonDeg: 23.473, source: 'NASA, Apollo 11 landing site (0.6741 N, 23.4730 E)' },
  ],
}

/** The landmark set of a body: by its heightmap (Earth, Mars) or as the Moon; none for a body with neither. */
export function landmarksFor(spec: Pick<PlanetSpec, 'id' | 'heightmap'>): readonly Landmark[] {
  const key: LandmarkBody | null = spec.heightmap?.id ?? (spec.id === 'moon' ? 'moon' : null)
  return key ? LANDMARKS[key] : []
}
