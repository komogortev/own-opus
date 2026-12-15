/**
 * Every scaling modifier, reconciled (owner 2026-12-07: "Let's reconcile all the scaling modifiers"). For each quantity:
 * the real value, then each grade's value, its factor (game / real) and the rule that sets it. Figures ship as code.
 * Run: pnpm exec vitest run scripts/scaleModifiers.test.ts
 */
import { it } from 'vitest'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '../src/universe/profiles'
import { HIGHEST_POINT_M, SOLAR, SUN } from '../src/universe/solarData'
import { stationOrbit } from '../src/universe/station'
import { STATION_BODY_M } from '../src/universe/stationShape'
import { SPEED_CAP_M } from '../src/vehicles/shipPhysics'
import { ternRaceTopSpeedMs } from '../src/calibration/moonRace'

const H = 3600, D = 86_400
const km = (d: number) => (SOLAR as any)[d]
const R = (b: string) => (km(b).diameterKm / 2) * 1000
type Kind = 'length' | 'time' | 'speed' | 'accel'
interface Row { group: string; what: string; kind: Kind; real: number; realTag?: string; get: (p: ScaleProfile) => number; rule: { toy: string; pseudo: string } }
const lap = (p: ScaleProfile) => stationOrbit(p.station).period
const st = (p: ScaleProfile) => stationOrbit(p.station).semiMajorAxis
const e = (p: ScaleProfile) => p.planets[0]
const moon = (p: ScaleProfile) => p.planets[0].moon!
const ROWS: Row[] = [
  { group: 'size', what: 'Earth radius', kind: 'length', real: R('earth'), get: (p) => e(p).radiusM, rule: { toy: 'hand-set 2 km (owner 11-30)', pseudo: '× size 1/100' } },
  { group: 'size', what: 'Mars radius (planet-b)', kind: 'length', real: R('mars'), get: (p) => p.planets[1].radiusM, rule: { toy: 'hand-set 3.5 km', pseudo: '× size 1/100' } },
  { group: 'size', what: 'Moon radius', kind: 'length', real: R('moon'), get: (p) => moon(p).radiusM, rule: { toy: 'real Moon/Earth ratio × Earth', pseudo: 'real Moon/Earth ratio × Earth' } },
  { group: 'size', what: 'Sun radius', kind: 'length', real: SUN.radiusKm * 1000, get: (p) => p.star.radiusM, rule: { toy: 'hand-set 12.5 km', pseudo: '× distance 1/100,000 × 10' } },
  { group: 'size', what: 'Highest relief (Earth)', kind: 'length', real: HIGHEST_POINT_M.earth, get: (p) => e(p).radiusM * e(p).relief, rule: { toy: '3 % of R', pseudo: 'real ÷ R (owner "Real ÷100")' } },
  { group: 'size', what: 'Station body (ISS ≈ 109 m)', kind: 'length', real: 109, realTag: 'inferred', get: () => STATION_BODY_M, rule: { toy: 'built for walking', pseudo: 'built for walking' } },
  { group: 'distance', what: 'Earth → Sun', kind: 'length', real: km('earth').distanceMkm * 1e9, get: (p) => e(p).orbit.semiMajorAxis, rule: { toy: 'S3a layout ÷ 4,000', pseudo: '× distance 1/100,000' } },
  { group: 'distance', what: 'Mars → Sun', kind: 'length', real: km('mars').distanceMkm * 1e9, get: (p) => p.planets[1].orbit.semiMajorAxis, rule: { toy: 'S3a layout ÷ 4,000', pseudo: '× distance 1/100,000' } },
  { group: 'distance', what: 'Earth → Moon (centres)', kind: 'length', real: km('moon').distanceMkm * 1e9, get: (p) => moon(p).orbit.semiMajorAxis, rule: { toy: 'rule: 2 × station orbit', pseudo: 'rule: 10° of sky' } },
  { group: 'distance', what: 'Station height', kind: 'length', real: 400_000, realTag: 'inferred', get: (p) => p.station.altitudeM, rule: { toy: 'hand-set 4 km', pseudo: '× size 1/100' } },
  { group: 'distance', what: 'Earth SOI (Laplace ≈ 924,000 km)', kind: 'length', real: 9.24e8, realTag: 'inferred', get: (p) => e(p).radiusM * e(p).soiFactor, rule: { toy: '8 R', pseudo: '4 R' } },
  { group: 'time', what: 'Earth day (spin)', kind: 'time', real: km('earth').rotationH * H, get: (p) => e(p).rotationPeriodS!, rule: { toy: '15.49 station laps (ISS-like)', pseudo: 'calendar 1 s = 1 min' } },
  { group: 'time', what: 'Earth year', kind: 'time', real: km('earth').periodD * D, get: (p) => e(p).orbit.period, rule: { toy: 'hand-set 90 s', pseudo: 'calendar 1 s = 1 min' } },
  { group: 'time', what: 'Moon month', kind: 'time', real: km('moon').periodD * D, get: (p) => moon(p).orbit.period, rule: { toy: 'physical (μ = gR²)', pseudo: 'physical (μ = gR²)' } },
  { group: 'time', what: 'Station lap (ISS 92.7 min)', kind: 'time', real: 92.7 * 60, get: lap, rule: { toy: 'physical (μ = gR²)', pseudo: 'physical (μ = gR²)' } },
  { group: 'time', what: 'Station day (clock)', kind: 'time', real: D, get: () => 1440, rule: { toy: 'clock 1 s = 1 min', pseudo: 'clock 1 s = 1 min' } },
  { group: 'speed', what: 'Station speed (ISS 7.66 km/s)', kind: 'speed', real: 7660, get: (p) => (2 * Math.PI * st(p)) / lap(p), rule: { toy: 'physical', pseudo: 'physical' } },
  { group: 'speed', what: 'First cosmic √(gR)', kind: 'speed', real: Math.sqrt(9.8 * R('earth')), get: (p) => Math.sqrt(e(p).surfaceGravity * e(p).radiusM), rule: { toy: 'physical', pseudo: 'physical' } },
  { group: 'speed', what: 'Moon orbital speed', kind: 'speed', real: (2 * Math.PI * km('moon').distanceMkm * 1e9) / (km('moon').periodD * D), get: (p) => (2 * Math.PI * moon(p).orbit.semiMajorAxis) / moon(p).orbit.period, rule: { toy: 'physical', pseudo: 'physical' } },
  { group: 'speed', what: 'Ship ceiling (Apollo TLI ≈ 10.8 km/s)', kind: 'speed', real: 10_800, realTag: 'inferred', get: () => SPEED_CAP_M.max, rule: { toy: 'hand-set 24 km/s (S3a trip)', pseudo: 'same 24 km/s' } },
  { group: 'speed', what: 'Tern top (race, derived)', kind: 'speed', real: 10_800, realTag: 'inferred', get: (p) => ternRaceTopSpeedMs(p).topMs, rule: { toy: 'course / 5 min', pseudo: 'course / 5 min' } },
  { group: 'accel', what: 'Surface gravity', kind: 'accel', real: 9.8, get: (p) => e(p).surfaceGravity, rule: { toy: 'real (owner 11-30)', pseudo: 'real' } },
]

const fmt = (k: Kind, v: number) => {
  if (k === 'length') return v >= 1e6 ? `${(v / 1e3).toLocaleString('en', { maximumFractionDigits: 0 })} km` : v >= 1e3 ? `${(v / 1e3).toFixed(1)} km` : `${v.toFixed(0)} m`
  if (k === 'time') return v >= 2 * D ? `${(v / D).toFixed(1)} d` : v >= 2 * H ? `${(v / H).toFixed(1)} h` : v >= 120 ? `${(v / 60).toFixed(1)} min` : `${v.toFixed(0)} s`
  if (k === 'speed') return v >= 1000 ? `${(v / 1000).toFixed(2)} km/s` : `${v.toFixed(0)} m/s`
  return `${v.toFixed(2)} m/s²`
}
const factor = (g: number, r: number) => { const f = g / r; return f >= 1 ? `×${f.toPrecision(3)}` : `1/${(1 / f).toPrecision(4).replace(/\.?0+$/, '')}` }

it('prints the reconciliation table', () => {
  const out = ['| Group | Quantity | Real | Toy | Toy factor | Toy rule | Pseudo-real | PR factor | PR rule |', '|---|---|---|---|---|---|---|---|---|']
  for (const r of ROWS) {
    const t = r.get(TOY), p = r.get(PSEUDO_REAL)
    out.push(`| ${r.group} | ${r.what} | ${fmt(r.kind, r.real)}${r.realTag ? ` \`[${r.realTag}]\`` : ''} | ${fmt(r.kind, t)} | ${factor(t, r.real)} | ${r.rule.toy} | ${fmt(r.kind, p)} | ${factor(p, r.real)} | ${r.rule.pseudo} |`)
  }
  console.log(out.join('\n'))
})
