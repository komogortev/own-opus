/**
 * Guard for the frame-rate bug found 2026-12-03 (`docs/UNIVERSE-TIMINGS.md` §1): inside the station's fixed-step loop,
 * the clock, the Zoo walls and the Concert agitation each added a whole frame's time per 1/60 s step, so they ran at
 * 60/fps speed (0.4× on a 144 Hz screen, 2× at 30 fps). The loop body now receives the step's dt; no time inside it
 * may come from `dtFrame`. Known positive: this test failed on main 9d73779 (three sites).
 *
 * M4 (2026-12-03) moves the loop body out of the scene into `src/game/`, so the guard scans the scene **and** every
 * file under `src/game/`. Known positive for the widened scan: a planted `x += dtFrame` in a new `src/game/` file
 * turned it red before the first move. Since M4.6e the scene calls `stepStation(FIXED_DT, …)`; the third case fails
 * if it passes anything else (known positive: `stepStation(dtFrame, …)` planted in the scene turned it red).
 */
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..')

/** The scene and every `.ts` under `src/game/` (none before M4.6), as [path relative to src, source]. */
function scanned(): [string, string][] {
  const files: [string, string][] = [['modules/StationModule.ts', readFileSync(join(SRC, 'modules/StationModule.ts'), 'utf8')]]
  const walk = (rel: string): void => {
    let entries
    try {
      entries = readdirSync(join(SRC, rel), { withFileTypes: true })
    } catch {
      return // no src/game/ yet
    }
    for (const e of entries) {
      const path = `${rel}/${e.name}`
      if (e.isDirectory()) walk(path)
      else if (e.name.endsWith('.ts')) files.push([path, readFileSync(join(SRC, path), 'utf8')])
    }
  }
  walk('game')
  return files
}

describe('station fixed-step loop', () => {
  it('advances no timer by the frame time', () => {
    const offenders = scanned().flatMap(([file, src]) =>
      src.split('\n').map((l, i) => [`${file}:${i + 1}`, l.trim()] as const)
        .filter(([, l]) => /(\+=\s*dtFrame\b|\.tick\(\s*dtFrame\s*\))/.test(l) && !l.startsWith('//'))
        .filter(([, l]) => !/reachAcc/.test(l)), // per-frame UI throttle, outside the loop
    )
    expect(offenders).toEqual([])
  })

  it('the scene steps the loop body with the fixed dt, never the frame time (M4.6e: the body is stepStation)', () => {
    const scene = scanned()[0]![1]
    const calls = [...scene.matchAll(/stepStation\(\s*([^,)]+)/g)].map((m) => m[1]!.trim())
    expect(calls.length).toBeGreaterThan(0)
    expect(calls.every((arg) => arg === 'FIXED_DT')).toBe(true)
  })

  it('scans the scene module (the file it guards exists and is read)', () => {
    expect(scanned()[0]![1]).toContain('class StationModule')
  })
})
