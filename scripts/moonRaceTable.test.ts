/** Prints the Moon race options (top speed per spins × race time). Run: pnpm exec vitest run scripts/moonRaceTable.test.ts */
import { it } from 'vitest'
import { moonRaceCourse, raceTopSpeed } from '../src/calibration/moonRace'
it('prints', () => {
  const times = [5, 8, 10, 15]
  const out = [`| Spins | Course | ${times.map((m) => `${m} min`).join(' | ')} |`, `|---|---|${times.map(() => '---|').join('')}`]
  for (const n of [1, 2, 3, 5]) {
    const c = moonRaceCourse(n)
    out.push(`| ${n} | ${(c.totalM / 1000).toFixed(1)} km (spins ${(c.spinsM / 1000).toFixed(1)}) | ${times.map((m) => { const v = raceTopSpeed(c, m * 60); return `${v.toFixed(0)} m/s, Moon ${(c.aroundMoonM / v).toFixed(1)} s` }).join(' | ')} |`)
  }
  console.log(out.join('\n'))
})
