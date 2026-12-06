/** Prints the toy vs pseudo-real table for docs/UNIVERSE-TIMINGS.md §8 (figures ship as code). Run: pnpm exec vitest run scripts/profileTable.test.ts */
import { it } from 'vitest'
import { PSEUDO_REAL, TOY, stationPeriodS } from '../src/universe/profiles'
import { stationOrbit } from '../src/universe/station'

const km = (m: number) => `${(m / 1000).toLocaleString('en', { maximumFractionDigits: 2 })} km`
const t = (s: number) => (s < 120 ? `${s.toFixed(1)} s` : s < 7200 ? `${(s / 60).toFixed(1)} min` : `${(s / 3600).toFixed(1)} h`)
const rows: [string, (p: typeof TOY) => string][] = [
  ['Star radius', (p) => km(p.star.radiusM)],
  ['planet-a radius / g', (p) => `${km(p.planets[0].radiusM)} / ${p.planets[0].surfaceGravity}`],
  ['planet-b radius / g', (p) => `${km(p.planets[1].radiusM)} / ${p.planets[1].surfaceGravity}`],
  ['planet-a orbit (a, e)', (p) => `${km(p.planets[0].orbit.semiMajorAxis)}, ${p.planets[0].orbit.eccentricity}`],
  ['planet-b orbit (a, e)', (p) => `${km(p.planets[1].orbit.semiMajorAxis)}, ${p.planets[1].orbit.eccentricity}`],
  ['planet-a year (universe s → play at ×1)', (p) => t(p.planets[0].orbit.period)],
  ['planet-b year', (p) => t(p.planets[1].orbit.period)],
  ['planet-a spin', (p) => t(p.planets[0].rotationPeriodS!)],
  ['planet-b spin', (p) => t(p.planets[1].rotationPeriodS!)],
  ['obliquity a / b (°)', (p) => `${p.planets[0].obliquityDeg} / ${p.planets[1].obliquityDeg}`],
  ['SOI planet-a', (p) => km(p.planets[0].radiusM * p.planets[0].soiFactor)],
  ['Station altitude', (p) => km(p.station.altitudeM)],
  ['Station speed', (p) => { const o = stationOrbit(p.station); return `${((2 * Math.PI * o.semiMajorAxis) / o.period).toFixed(1)} m/s` }],
  ['Station lap', (p) => t(stationPeriodS(p))],
  ['Walk round planet-a at 5 m/s', (p) => t((2 * Math.PI * p.planets[0].radiusM) / 5)],
  ['Closest a–b gap / ship at 24 km/s cap', (p) => { const g = p.planets[1].orbit.semiMajorAxis * (1 - p.planets[1].orbit.eccentricity) - p.planets[0].orbit.semiMajorAxis * (1 + p.planets[0].orbit.eccentricity); return `${km(g)} / ${t(g / 24_000)}` }],
]
it('prints the table', () => {
console.log('| | Toy | Pseudo-real draft |\n|---|---|---|')
for (const [label, f] of rows) console.log(`| ${label} | ${f(TOY)} | ${f(PSEUDO_REAL)} |`)
})
