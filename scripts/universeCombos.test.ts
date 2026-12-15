/**
 * Prints the universe combinations tables for docs/UNIVERSE-TIMINGS.md §10 (INBOX 01c2b984; figures ship as code): the
 * guards per combination, then what the player perceives under each (sun cycles measured by stepping the frame tree).
 * Run: pnpm exec vitest run scripts/universeCombos.test.ts
 */
import { it } from 'vitest'
import { COMBINATIONS, comboProfile } from '../src/universe/combinations'
import { comboGuards } from '../src/calibration/comboGuards'
import { stationMinPerUniverseS, stationPeriodS, type ScaleProfile } from '../src/universe/profiles'
import { closestGapM, farthestGapM } from '../src/universe/distance'
import { surfaceSunCycle, stationSunCycle } from '../src/universe/skyCycles'
import { stationOrbit } from '../src/universe/station'
import { SPEED_CAP_M } from '../src/vehicles/shipPhysics'
import { TERN_RACE } from '../src/calibration/moonRace'

const t = (s: number) => (!Number.isFinite(s) ? '∞' : s < 120 ? `${s.toFixed(0)} s` : s < 7200 ? `${(s / 60).toFixed(1)} min` : s < 172800 ? `${(s / 3600).toFixed(1)} h` : `${(s / 86400).toFixed(1)} d`)
const deg = (r: number, d: number) => `${((2 * Math.asin(Math.min(1, r / d)) * 180) / Math.PI).toFixed(2)}°` // a sphere's angular diameter
const km = (m: number) => `${(m / 1000).toLocaleString('en', { maximumFractionDigits: 0 })} km`
const [r0, r1] = TERN_RACE.windowS
const span = (per: number) => `${Math.round((r0 / per) * 360)}–${Math.round((r1 / per) * 360)}°`

const rows: [string, (p: ScaleProfile) => string][] = [
  ['planet-a radius / walk round at 5 m/s', (p) => `${km(p.planets[0].radiusM)} / ${t((2 * Math.PI * p.planets[0].radiusM) / 5)}`],
  ['planet-a seen from the station', (p) => deg(p.planets[0].radiusM, stationOrbit(p.station).semiMajorAxis)],
  ['station lap', (p) => t(stationPeriodS(p))],
  ['window cycle (sun through the station windows)', (p) => `every ${t(stationSunCycle(p).periodS)}`],
  ['planet-a day (sidereal)', (p) => t(p.planets[0].rotationPeriodS!)],
  ['solar day on planet-a', (p) => { const c = surfaceSunCycle(p); return `${t(c.periodS)}, ${c.sense > 0 ? 'rises east' : '**rises west**'}` }],
  ['planet-a year (play time at ×1)', (p) => t(p.planets[0].orbit.period)],
  ['station clock day (24 station h)', (p) => t((24 * 60) / stationMinPerUniverseS(p))],
  ['Moon month', (p) => t(p.planets[0].moon!.orbit.period)],
  [`during a ${r0 / 60}–${r1 / 60} min race: Moon moves`, (p) => span(p.planets[0].moon!.orbit.period)],
  [`during a ${r0 / 60}–${r1 / 60} min race: sun crosses (surface)`, (p) => span(surfaceSunCycle(p).periodS)],
  ['sun disc from planet-a (real Sun 0.53°)', (p) => deg(p.star.radiusM, p.planets[0].orbit.semiMajorAxis)],
  ['planet-b disc from planet-a at closest', (p) => deg(p.planets[1].radiusM, closestGapM(p.planets[0], p.planets[1]))],
  ['leg a–b closest / farthest', (p) => `${km(closestGapM(p.planets[0], p.planets[1]))} / ${km(farthestGapM(p.planets[0], p.planets[1]))}`],
  [`… at today's ${SPEED_CAP_M.max / 1000} km/s ship cap`, (p) => `${t(closestGapM(p.planets[0], p.planets[1]) / SPEED_CAP_M.max)} / ${t(farthestGapM(p.planets[0], p.planets[1]) / SPEED_CAP_M.max)}`],
]

it('prints the tables', () => {
  console.log('| id | combination | status | soi | sun-east | catchable | precision | moon-fit | note |\n|---|---|---|---|---|---|---|---|---|')
  for (const c of COMBINATIONS) {
    const g = comboGuards(comboProfile(c))
    console.log(`| ${c.id} | ${c.label} | ${c.status} | ${g.map((x) => (x.ok ? 'ok' : `**fail** (${x.detail})`)).join(' | ')} | ${c.note} |`)
  }
  const shown = COMBINATIONS.filter((c) => c.status !== 'refused')
  console.log('\n| | ' + shown.map((c) => c.id).join(' | ') + ' |\n|---|' + shown.map(() => '---|').join(''))
  const ps = shown.map(comboProfile)
  for (const [label, f] of rows) console.log(`| ${label} | ${ps.map(f).join(' | ')} |`)
})
