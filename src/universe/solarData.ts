/**
 * Real solar-system data, as printed on NASA's fact sheets (fetched 2026-12-03):
 *  - Planetary Fact Sheet (metric), https://nssdc.gsfc.nasa.gov/planetary/factsheet/ — last updated 13 November 2026;
 *  - Sun Fact Sheet, .../sunfact.html — last updated 9 May 2024 (rotation printed in hours: 609.12 h);
 *  - Moon Fact Sheet, .../moonfact.html — last updated 11 January 2024.
 * Units as on the sheet. Negative rotation = retrograde. Nothing here is scaled: profiles (`profiles.ts`) derive from it.
 */
export interface RealBody {
  diameterKm: number
  gravity: number
  rotationH: number
  dayH: number
  /** From the Sun, 10⁶ km (the Moon: from Earth). */
  distanceMkm: number
  /** Orbital period, days (the Moon: round Earth, sidereal). */
  periodD: number
  eccentricity: number
  inclinationDeg: number
  obliquityDeg: number
}

/**
 * Highest point above the reference level, m. NOT on the NASA fact sheets: well-known survey values `[inferred]`, to
 * confirm against a source before they carry more than terrain height — Earth: Mount Everest 8,849 m above sea level;
 * Mars: Olympus Mons ≈ 21,900 m above the datum.
 */
export const HIGHEST_POINT_M = { earth: 8849, mars: 21_900 } as const

export const SUN = { radiusKm: 695_700, gravity: 274.0, rotationH: 609.12 } as const

export const SOLAR: Readonly<Record<string, RealBody>> = {
  mercury: { diameterKm: 4879, gravity: 3.7, rotationH: 1407.6, dayH: 4222.6, distanceMkm: 57.9, periodD: 88.0, eccentricity: 0.206, inclinationDeg: 7.0, obliquityDeg: 0.034 },
  venus: { diameterKm: 12_104, gravity: 8.9, rotationH: -5832.5, dayH: 2802.0, distanceMkm: 108.2, periodD: 224.7, eccentricity: 0.007, inclinationDeg: 3.4, obliquityDeg: 177.4 },
  earth: { diameterKm: 12_756, gravity: 9.8, rotationH: 23.9, dayH: 24.0, distanceMkm: 149.6, periodD: 365.2, eccentricity: 0.017, inclinationDeg: 0.0, obliquityDeg: 23.4 },
  moon: { diameterKm: 3475, gravity: 1.6, rotationH: 655.7, dayH: 708.7, distanceMkm: 0.3844, periodD: 27.3217, eccentricity: 0.055, inclinationDeg: 5.1, obliquityDeg: 6.7 },
  mars: { diameterKm: 6792, gravity: 3.7, rotationH: 24.6, dayH: 24.7, distanceMkm: 228.0, periodD: 687.0, eccentricity: 0.094, inclinationDeg: 1.8, obliquityDeg: 25.2 },
  jupiter: { diameterKm: 142_984, gravity: 23.1, rotationH: 9.9, dayH: 9.9, distanceMkm: 778.5, periodD: 4331, eccentricity: 0.049, inclinationDeg: 1.3, obliquityDeg: 3.1 },
  saturn: { diameterKm: 120_536, gravity: 9.0, rotationH: 10.7, dayH: 10.7, distanceMkm: 1432.0, periodD: 10_747, eccentricity: 0.052, inclinationDeg: 2.5, obliquityDeg: 26.7 },
  uranus: { diameterKm: 51_118, gravity: 8.7, rotationH: -17.2, dayH: 17.2, distanceMkm: 2867.0, periodD: 30_589, eccentricity: 0.047, inclinationDeg: 0.8, obliquityDeg: 97.8 },
  neptune: { diameterKm: 49_528, gravity: 11.0, rotationH: 16.1, dayH: 16.1, distanceMkm: 4515.0, periodD: 59_800, eccentricity: 0.010, inclinationDeg: 1.8, obliquityDeg: 28.3 },
}
