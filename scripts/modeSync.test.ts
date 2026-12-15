/**
 * World synchronization per mode (owner 2026-12-08: "it seems one number is not good enough, propose realistic modifiers
 * for comfortable world synchronization for pseudoreal and toy modes"). Figures for docs/UNIVERSE-TIMINGS.md §12.
 *
 * A mode = modifiers on real values: body (radii), local (station height, Moon distance), star (star orbits and the Sun's
 * radius), gravity (what ship and walker feel), and a calendar (day, year, station clock). Planet-local periods are
 * physical (μ = g·R²). With gravity real and body = local = k, every planet-local time is × √k (Froude similarity), so a
 * day × √k keeps every ratio real: laps per day, days per month, sky discs.
 * Run: pnpm exec vitest run scripts/modeSync.test.ts
 */
import { it } from 'vitest'
import { SOLAR, SUN } from '../src/universe/solarData'
import { circularPeriod } from '../src/universe/frames'
import { SPEED_CAP_M } from '../src/vehicles/shipPhysics'

interface Mode {
  id: string
  /** planet and Moon radii × */
  body: number
  /** station height above ground and the Moon's distance, m (absolute: toy's are its own) */
  stationAltM: number
  moonDistM: number
  /** star orbits × (and the Sun's radius, unless sunRadiusM) */
  star: number
  sunRadiusM?: number
  /** gravity the ship feels, m/s² */
  g: number
  /** gravity on foot, m/s² */
  walkG: number
  /** planet-a day, year in days, station day (24 station h), s */
  dayS: number
  yearDays: number
  stationDayS: number
}

const H = 3600
const E = SOLAR.earth
const realR = (E.diameterKm / 2) * 1000
const realDayS = 23.934 * H
const realLapAltM = 400_000
const realMoonM = SOLAR.moon.distanceMkm * 1e9
const froude = (k: number): Mode => ({
  id: '', body: k, stationAltM: realLapAltM * k, moonDistM: realMoonM * k, star: k, g: E.gravity, walkG: E.gravity,
  dayS: realDayS * Math.sqrt(k), yearDays: 365.25, stationDayS: realDayS * Math.sqrt(k),
})

const MODES: Mode[] = [
  // today, as built (T2 at the 5 min tier; P1)
  { id: 'T2 today', body: 2000 / realR, stationAltM: 4000, moonDistM: 44_021, star: 500_000 / (E.distanceMkm * 1e9), sunRadiusM: 12_500, g: 9.81, walkG: 9.81, dayS: 7221, yearDays: 365, stationDayS: 24 * 60 },
  { id: 'P1 today', body: 1 / 100, stationAltM: 4000, moonDistM: realMoonM / 100, star: 1 / 100, g: E.gravity / 100, walkG: E.gravity, dayS: realDayS, yearDays: 365.25, stationDayS: 24 * H },
  // proposals
  { id: 'TS toy synced', body: 2000 / realR, stationAltM: 4000, moonDistM: 44_021, star: 500_000 / (E.distanceMkm * 1e9), sunRadiusM: 12_500, g: 9.81, walkG: 9.81, dayS: 7221, yearDays: 365, stationDayS: 7221 },
  { ...froude(1 / 100), id: 'PS pseudo synced' },
  { ...froude(1 / 1000), star: 1 / 100, id: 'PS-c compact planets' },
]

const t = (x: number) => (x < 120 ? `${x.toFixed(0)} s` : x < 7200 ? `${(x / 60).toFixed(1)} min` : x < 172800 ? `${(x / 3600).toFixed(1)} h` : `${(x / 86400).toFixed(1)} d`)
const deg = (r: number, d: number) => `${((2 * Math.asin(Math.min(1, r / d)) * 180) / Math.PI).toFixed(2)}°`
const km = (m: number) => (m < 10_000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 1000).toLocaleString('en')} km`)
const x = (v: number) => (v >= 1 ? `× ${v.toPrecision(3)}` : `× 1/${Math.round(1 / v).toLocaleString('en')}`)

const R = (m: Mode) => realR * m.body
const lap = (m: Mode) => circularPeriod(m.g, R(m), R(m) + m.stationAltM)
const month = (m: Mode) => circularPeriod(m.g, R(m), m.moonDistM)
const orbitA = (m: Mode) => E.distanceMkm * 1e9 * m.star
const sunR = (m: Mode) => m.sunRadiusM ?? SUN.radiusKm * 1000 * m.star
const v1 = (m: Mode) => Math.sqrt(m.g * R(m))

const rows: [string, (m: Mode) => string][] = [
  ['modifier: body size', (m) => x(m.body)],
  ['modifier: planet-local distances (station height, Moon)', (m) => `${x(m.stationAltM / realLapAltM)}, ${x(m.moonDistM / realMoonM)}`],
  ['modifier: star distances', (m) => x(m.star)],
  ['modifier: gravity ship / walk', (m) => `${x(m.g / E.gravity)} / ${x(m.walkG / E.gravity)}`],
  ['modifier: day', (m) => x(m.dayS / realDayS)],
  ['planet-a radius / walk round at 5 m/s', (m) => `${km(R(m))} / ${t((2 * Math.PI * R(m)) / 5)}`],
  ['station lap', (m) => t(lap(m))],
  ['planet-a day / station clock day', (m) => `${t(m.dayS)} / ${t(m.stationDayS)}`],
  ['laps per day (real 15.5)', (m) => (m.dayS / lap(m)).toFixed(1)],
  ['Moon month / days per month (real 27.3)', (m) => `${t(month(m))} / ${(month(m) / m.dayS).toFixed(2)}`],
  ['year (365 days) at pace ×1', (m) => t(m.yearDays * m.dayS)],
  ['Moon / Sun disc (real 0.52° / 0.53°)', (m) => `${deg(R(m) * (SOLAR.moon.diameterKm / E.diameterKm), m.moonDistM)} / ${deg(sunR(m), orbitA(m))}`],
  ['planet-a from the station (real 140°)', (m) => deg(R(m), R(m) + m.stationAltM)],
  ['first cosmic / Earth → Moon at it', (m) => `${v1(m).toFixed(0)} m/s / ${t(m.moonDistM / v1(m))}`],
  [`Earth → Moon at the ${SPEED_CAP_M.max / 1000} km/s cap`, (m) => t(m.moonDistM / SPEED_CAP_M.max)],
]

it('prints the mode modifiers', () => {
  console.log('| | ' + MODES.map((m) => m.id).join(' | ') + ' |\n|---|' + MODES.map(() => '---|').join(''))
  for (const [label, f] of rows) console.log(`| ${label} | ${MODES.map(f).join(' | ')} |`)
})
