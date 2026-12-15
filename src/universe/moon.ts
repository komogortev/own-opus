/**
 * The Moon (Q100, owner 2026-12-05: "Q100 as recommended"; asked for with "the Earth needs a moon. We already have it in
 * Solar Hitchhiker. Let's borrow from there"). At the profiles' factors the true distance (384,400 km × 1/100 = 3,844 km
 * pseudo-real) lies beyond Earth's distance from the star, so the Moon is pulled in to fit Earth's reach: one body,
 * nothing else rescales.
 *
 *  - size: the real Moon/Earth diameter ratio (0.272) on the planet that stands for Earth;
 *  - distance: where it fills `MOON_SKY_DEG` of sky, held between twice the station's orbit radius (it must never cross
 *    the station's orbit; at toy size the 10° distance would) and 0.8 × the planet's SOI (the planet's reach);
 *  - lap: physical round the planet (μ = g·R², as the station's), real eccentricity and inclination; tidally locked;
 *  - look: grey highlands, dark maria below its "sea level" (the `moon` colour preset); real surface gravity.
 * Re-entry for the true distance (Q100): a trip between planets becomes play.
 * H4.6b (owner 2026-12-14: "Laplace radius", "Yes, inside its SOI"): its SOI is the Laplace radius round its planet
 * (`parentMu`), and the Tern's flight frame (`stationInSystem`) takes it as an attractor: she locks to it and feels it
 * inside its SOI. The system layer's own `attractors()` still leaves it out (the Playbox ship, the calibration rigs).
 */
import type { PlanetSpec } from './scale'
import { circularPeriod } from './frames'
import { SOLAR } from './solarData'

export const MOON_SKY_DEG = 10
/** The Moon's seed: its own craters, apart from the planets' (1, 4). */
export const MOON_SEED = 7

const DEG = Math.PI / 180

/** The Moon of `parent` (the planet that stands for Earth), with a station on a circular orbit of radius `stationOrbitM`. */
export function moonFor(parent: PlanetSpec, stationOrbitM: number): PlanetSpec {
  const radiusM = parent.radiusM * (SOLAR.moon.diameterKm / SOLAR.earth.diameterKm)
  const skyM = radiusM / Math.tan((MOON_SKY_DEG / 2) * DEG)
  const soiM = parent.radiusM * parent.soiFactor
  const a = Math.min(Math.max(skyM, 2 * stationOrbitM), 0.8 * soiM)
  const period = circularPeriod(parent.surfaceGravity, parent.radiusM, a)
  return {
    id: 'moon',
    seed: MOON_SEED,
    radiusM,
    surfaceGravity: parent.surfaceGravity * (SOLAR.moon.gravity / SOLAR.earth.gravity),
    relief: parent.relief,
    soiFactor: 1, // unused: `parentMu` makes its SOI the Laplace radius (H4.6b)
    parentMu: parent.surfaceGravity * parent.radiusM * parent.radiusM,
    airless: true, // no haze over its ground; its dark lowland plains (the maria) are ground, not sea (H4.6b)
    colour: parent.colour,
    palette: 'moon',
    orbit: { semiMajorAxis: a, eccentricity: SOLAR.moon.eccentricity, period, phase: 2.4, inclination: SOLAR.moon.inclinationDeg * DEG },
    rotationPeriodS: period,
    obliquityDeg: SOLAR.moon.obliquityDeg,
  }
}

/** Angular diameter, degrees, of a body of radius r seen from distance d. */
export const skyDeg = (r: number, d: number): number => (2 * Math.atan(r / d)) / DEG
