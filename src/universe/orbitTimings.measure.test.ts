/**
 * Step 0 of the outside-world calibration (owner 2026-12-05: "I have a feeling that the station does not have sinusoid
 * like the NASA satellites are shown on the maps ... the moon seemed to be quite slow"). Measures, for both grades at
 * the default time pace, the ratios that decide what the orbit view shows, against the real ISS / Earth / Moon, and
 * prints them as one table. Figures as code: the table this prints is the source; `docs/CALIBRATION.md` copies it.
 *
 * Run alone: `npx vitest run src/universe/orbitTimings.measure.test.ts`
 */
import { describe, expect, it } from 'vitest'
import { PSEUDO_REAL_HITCHHIKER, TOY, type ScaleProfile } from './profiles'
import { measureOrbitTimings, REAL, type OrbitTimings } from './orbitTimings'
import { ISS_LAPS_PER_DAY, TOY_SPIN_PERIOD_S } from './scale'

const realRow = {
  lapsPerDay: REAL.siderealDayS / REAL.stationPeriodS,
  driftPerLapDeg: (REAL.stationPeriodS / REAL.siderealDayS) * 360,
  moonPerStation: REAL.moonPeriodS / REAL.stationPeriodS,
  moonDays: REAL.moonPeriodS / REAL.siderealDayS,
}

const f = (v: number, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : 'n/a')
const clock = (s: number) => (s < 120 ? `${s.toFixed(1)} s` : s < 7200 ? `${(s / 60).toFixed(1)} min` : `${(s / 3600).toFixed(2)} h`)

export function timingsTable(rows: OrbitTimings[]): string {
  const head = ['metric', ...rows.map((r) => r.grade), 'real (ISS/Earth/Moon)']
  const line = (name: string, vals: string[], real: string) => [name, ...vals, real]
  const body = [
    line('station lap (universe s)', rows.map((r) => f(r.stationPeriodS, 1)), `${f(REAL.stationPeriodS, 0)} s (92.7 min)`),
    line('planet spin (universe s)', rows.map((r) => f(r.spinPeriodS, 1)), `${f(REAL.siderealDayS, 0)} s (23.93 h)`),
    line('laps per planet day', rows.map((r) => f(r.lapsPerDay, 3)), f(realRow.lapsPerDay, 2)),
    line('ground turned per lap (deg)', rows.map((r) => f(r.driftPerLapDeg, 1)), f(realRow.driftPerLapDeg, 1)),
    line('next lap on a map (deg W)', rows.map((r) => f(r.driftWrappedDeg, 1)), f(realRow.driftPerLapDeg, 1)),
    line('max |latitude| (deg)', rows.map((r) => f(r.maxLatDeg, 1)), '51.6'),
    line('Moon lap (universe s)', rows.map((r) => f(r.moonPeriodS, 0)), `${f(REAL.moonPeriodS, 0)} s (27.32 d)`),
    line('Moon lap / station lap', rows.map((r) => f(r.moonPerStation, 2)), f(realRow.moonPerStation, 0)),
    line('Moon lap in planet days', rows.map((r) => f(r.moonDays, 2)), f(realRow.moonDays, 2)),
    line('real time @pace: station lap', rows.map((r) => clock(r.realS.station)), '-'),
    line('real time @pace: planet day', rows.map((r) => clock(r.realS.day)), '-'),
    line('real time @pace: Moon lap', rows.map((r) => clock(r.realS.moon)), '-'),
    line('Moon deg per real min', rows.map((r) => f((360 / r.realS.moon) * 60, 1)), '-'),
    line('station deg per real min', rows.map((r) => f((360 / r.realS.station) * 60, 1)), '-'),
    line('planet deg per real min', rows.map((r) => f((360 / r.realS.day) * 60, 1)), '-'),
  ]
  const all = [head, ...body]
  const w = head.map((_, i) => Math.max(...all.map((r) => r[i].length)))
  return all.map((r) => r.map((c, i) => c.padEnd(w[i])).join(' | ')).join('\n')
}

describe('orbit timings: measured against the ISS, Earth and the Moon (step 0)', () => {
  const toy = measureOrbitTimings(TOY)
  const pseudo = measureOrbitTimings(PSEUDO_REAL_HITCHHIKER)

  it('KNOWN POSITIVE: a profile whose lap and spin are the real ones reads back ISS ratios', () => {
    const iss: ScaleProfile = {
      ...PSEUDO_REAL_HITCHHIKER,
      station: { ...PSEUDO_REAL_HITCHHIKER.station, parent: { ...PSEUDO_REAL_HITCHHIKER.station.parent, rotationPeriodS: REAL.siderealDayS } },
    }
    const m = measureOrbitTimings(iss, 1, REAL.stationPeriodS)
    expect(m.lapsPerDay).toBeCloseTo(15.49, 1)
    expect(m.driftPerLapDeg).toBeCloseTo(23.2, 0)
    expect(m.driftWrappedDeg).toBeCloseTo(23.2, 0)
    expect(m.maxLatDeg).toBeCloseTo(51.6, 5)
  })

  it('prints the table (both grades, pace x1)', () => {
    // eslint-disable-next-line no-console
    console.log(`\n${timingsTable([toy, pseudo])}\n`)
    expect(toy.stationPeriodS).toBeGreaterThan(0)
  })

  it('inclination reaches 51.6 deg in both grades (the wave is there; its period against the spin is what hides it)', () => {
    expect(toy.maxLatDeg).toBeCloseTo(51.6, 5)
    expect(pseudo.maxLatDeg).toBeCloseTo(51.6, 5)
  })

  it('ISS_LAPS_PER_DAY is the real ratio (92.7 min against the sidereal day)', () => {
    expect(ISS_LAPS_PER_DAY).toBeCloseTo(REAL.siderealDayS / REAL.stationPeriodS, 2)
  })

  it('KNOWN NEGATIVE: the old toy spin (20.9 s) turns the ground 22 times per lap, the check below would fail on it', () => {
    const old = measureOrbitTimings({ ...TOY, station: { ...TOY.station, parent: { ...TOY.station.parent, rotationPeriodS: TOY_SPIN_PERIOD_S } } })
    expect(old.lapsPerDay).toBeLessThan(0.1)
    expect(Math.abs(old.lapsPerDay - ISS_LAPS_PER_DAY)).toBeGreaterThan(1)
  })

  it('toy (owner 2026-12-05, "ISS-like LEO"): 15.49 laps per planet day, the next lap 23 deg further west', () => {
    expect(toy.lapsPerDay).toBeCloseTo(ISS_LAPS_PER_DAY, 6)
    expect(toy.driftPerLapDeg).toBeCloseTo(23.2, 0)
  })

  it('pseudo-real keeps its physical lap (owner 2026-12-03): 2.58 laps per day, 139 deg per lap', () => {
    expect(pseudo.lapsPerDay).toBeCloseTo(2.58, 1)
    expect(pseudo.driftPerLapDeg).toBeCloseTo(139.4, 0)
  })

  it('Moon: faster than real against the station in both grades (a few station laps per Moon lap, not 424)', () => {
    expect(toy.moonPerStation).toBeLessThan(10)
    expect(pseudo.moonPerStation).toBeLessThan(10)
  })
})
