/**
 * Toy modes schema (owner 2026-12-07: "expand on the issue per modes shema. lets focus on 3 toy scale sizes distances and
 * time vs their combined impact to the world"). Prints docs/UNIVERSE-TIMINGS.md §11.
 *
 * The three toy modes are the travel tiers the owner set in the speed session: Earth→Moon one-way in 1 min (arcade), 5 min
 * (realistic adult), 10 min (dedicated). The floor speed is planet-a's first cosmic speed √(gR): a ship slower than that
 * near the planet cannot hold an orbit. Today (T2) the leg is 10 km at 140 m/s = 71 s of play: the tier asks a stretch
 * k = tier / 71 s. One axis can take all of it, or the three can share it:
 *  - distance: the Moon's leg × k (Moon farther out, planet-a's SOI grows to hold it);
 *  - size: the whole planet-local system × k² (planet, Moon, station altitude, SOI); time to the Moon ∝ √size;
 *  - time: the planet-local dynamics run k× slower for the player: ship speeds ÷ k, the gravity the ship feels ÷ k², the
 *    station lap, the Moon's month and the day × k in real time. Not the Settings pace: the pace only advances the
 *    universe clock (orbits, sun, station clock); the ship and the walker move in real time (`time.ts`, `SystemLayer`),
 *    so a slower pace does not lengthen a flight. The walker keeps its real speed and gravity;
 *  - combined: each axis takes k^(1/3).
 * Star orbits (D 5) are not touched by any of them. Run: pnpm exec vitest run scripts/toyModes.test.ts
 */
import { expect, it } from 'vitest'
import { comboProfile, combination } from '../src/universe/combinations'
import { circularPeriod } from '../src/universe/frames'
import { stationOrbit } from '../src/universe/station'
import { f32Ulp } from '../src/universe/distance'
import { surfaceTree } from '../src/universe/scale'

const T2 = comboProfile(combination('T2'))
const home = T2.station.parent
const moon = home.moon!
const g = home.surfaceGravity
const R0 = home.radiusM
const moonA0 = moon.orbit.semiMajorAxis
const stationR0 = stationOrbit(T2.station).semiMajorAxis
const v1 = (R: number) => Math.sqrt(g * R)
const LEG0 = moonA0 - R0
const T0 = LEG0 / v1(R0)

export interface ToyWorld {
  /** planet-local size factor, distance factor on the Moon leg, time dilation of planet-local dynamics (1 = none) */
  size: number
  moonLeg: number
  pace: number
}

/** The world one choice of axes gives. */
function world(w: ToyWorld) {
  const R = R0 * w.size
  const moonR = moon.radiusM * w.size
  const leg = LEG0 * w.size * w.moonLeg
  const a = R + leg
  const stationR = stationR0 * w.size
  const soi = Math.max(home.soiFactor * R, a / 0.8)
  return {
    R,
    legM: leg,
    legRealS: leg / v1(R) / w.pace,
    firstCosmic: v1(R),
    walkRealS: (2 * Math.PI * R) / 5,
    shipGravity: g * w.pace * w.pace,
    planetFromStationDeg: (2 * Math.asin(R / stationR) * 180) / Math.PI,
    moonDiscDeg: (2 * Math.asin(moonR / (a - R)) * 180) / Math.PI,
    soiFactor: soi / R,
    lapRealS: circularPeriod(g, R, stationR) / w.pace,
    monthRealS: circularPeriod(g, R, a) / w.pace,
    dayRealS: home.rotationPeriodS! / w.pace,
    tileLevels: surfaceTree({ ...home, radiusM: R }).maxLevel,
    ulpAtSoiMm: f32Ulp(soi) * 1000,
  }
}

const TIERS: [string, number][] = [['arcade 1 min', 60], ['realistic 5 min', 300], ['dedicated 10 min', 600]]
const AXES: [string, (k: number) => ToyWorld][] = [
  ['distance', (k) => ({ size: 1, moonLeg: k, pace: 1 })],
  ['size', (k) => ({ size: k * k, moonLeg: 1, pace: 1 })],
  ['time', (k) => ({ size: 1, moonLeg: 1, pace: 1 / k })],
  ['combined', (k) => ({ size: k ** (2 / 3), moonLeg: k ** (1 / 3), pace: k ** (-1 / 3) })],
]

const t = (s: number) => (s < 120 ? `${s.toFixed(0)} s` : s < 7200 ? `${(s / 60).toFixed(1)} min` : s < 172800 ? `${(s / 3600).toFixed(1)} h` : `${(s / 86400).toFixed(1)} d`)
const km = (m: number) => (m < 10_000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 1000).toLocaleString('en')} km`)

it('KNOWN POSITIVE: a stretch of 1 is today on every axis', () => {
  for (const [, f] of AXES) {
    const w = world(f(1))
    expect(w.legRealS).toBeCloseTo(T0, 6)
    expect(w.R).toBeCloseTo(R0, 6)
    expect(w.lapRealS).toBeCloseTo(circularPeriod(g, R0, stationR0), 6)
  }
  // planted: the tier is met on every axis (the check fails if an axis's exponent is wrong)
  for (const [, tier] of TIERS) for (const [, f] of AXES) expect(world(f(tier / T0)).legRealS).toBeCloseTo(tier, 3)
})

it('prints the schema', () => {
  console.log(`today (T2): leg ${km(LEG0)}, first cosmic ${v1(R0).toFixed(0)} m/s, ${T0.toFixed(1)} s at that speed`)
  const rows: [string, (w: ReturnType<typeof world>) => string][] = [
    ['planet-a radius', (w) => km(w.R)],
    ['first cosmic speed (felt by the ship)', (w) => `${(w.firstCosmic * Math.sqrt(w.shipGravity / g)).toFixed(0)} m/s`],
    ['gravity the ship feels', (w) => `${w.shipGravity.toFixed(2)} m/s²`],
    ['Earth→Moon leg', (w) => km(w.legM)],
    ['walk round planet-a at 5 m/s (real)', (w) => t(w.walkRealS)],
    ['planet-a from the station', (w) => `${w.planetFromStationDeg.toFixed(0)}°`],
    ['Moon disc from planet-a', (w) => `${w.moonDiscDeg.toFixed(1)}°`],
    ['SOI needed (× R, today 8)', (w) => w.soiFactor.toFixed(1)],
    ['station lap (real)', (w) => t(w.lapRealS)],
    ['Moon month (real)', (w) => t(w.monthRealS)],
    ['planet-a day (real)', (w) => t(w.dayRealS)],
    ['surface tile levels (today 8)', (w) => `${w.tileLevels}`],
    ['float32 at SOI edge, surface metres', (w) => `${w.ulpAtSoiMm.toFixed(1)} mm`],
  ]
  for (const [tier, s] of TIERS) {
    const k = s / T0
    console.log(`\n**${tier}** (stretch k = ${k.toFixed(2)})\n\n| | ${AXES.map((a) => a[0]).join(' | ')} |\n|---|${AXES.map(() => '---|').join('')}`)
    const ws = AXES.map(([, f]) => world(f(k)))
    console.log(`| axis setting | ${AXES.map(([, f]) => { const w = f(k); return `size ×${w.size.toFixed(2)}, leg ×${w.moonLeg.toFixed(2)}, time ×${(1 / w.pace).toFixed(2)}` }).join(' | ')} |`)
    for (const [label, f] of rows) console.log(`| ${label} | ${ws.map(f).join(' | ')} |`)
  }
})
