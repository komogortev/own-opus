/** Prints the speed calibration table for docs/UNIVERSE-TIMINGS.md §9 (figures ship as code). Run: pnpm exec vitest run scripts/speedTable.test.ts */
import { it } from 'vitest'
import { stationOrbitSpeedMs, currentTimeS, derivedCap, planetGapsM, speedLegs } from '../src/calibration/speedLegs'
import { TOY } from '../src/universe/profiles'
import { stationOrbit } from '../src/universe/station'

const n = (v: number) => v.toLocaleString('en', { maximumFractionDigits: v < 10 ? 3 : v < 1000 ? 1 : 0 })
const t = (s: number) => (s < 120 ? `${s.toFixed(1)} s` : `${(s / 60).toFixed(1)} min`)

it('prints the table', () => {
  const out = ['| Leg | Mover | Distance | Target time | Derived | Today | Time today | Δ |', '|---|---|---|---|---|---|---|---|']
  for (const l of speedLegs()) {
    const d = derivedCap(l)
    const unit = l.model === 'flat' ? 'm/s' : '/s'
    const dist = l.model === 'flat' ? `${n(l.distanceM)} m` : `${n(l.distanceM)} → ${n(l.toM!)} m`
    const delta = l.current > 0 ? `${(((d - l.current) / l.current) * 100).toFixed(0)} %` : 'new'
    out.push(`| ${l.label} | ${l.mover} | ${dist} | ${t(l.targetS)} | ${n(d)} ${unit} | ${l.current > 0 ? `${n(l.current)} ${unit}` : '—'} | ${t(currentTimeS(l))} | ${delta} |`)
  }
  const g = planetGapsM()
  out.push('', `station orbit speed ${n(stationOrbitSpeedMs())} m/s; planet gap near ${n(g.near)} m, far ${n(g.far)} m`)
  // Moon options (toy)
  const p = TOY.planets[0]
  const m = p.moon!
  const st = stationOrbit(TOY.station)
  out.push(`moon today: a ${n(m.orbit.semiMajorAxis)} m e ${m.orbit.eccentricity} R ${n(m.radiusM)} period ${t(m.orbit.period)}; station r ${n(st.semiMajorAxis)} period ${t(st.period)}; SOI ${n(p.radiusM * p.soiFactor)}`)
  console.log(out.join('\n'))
})
