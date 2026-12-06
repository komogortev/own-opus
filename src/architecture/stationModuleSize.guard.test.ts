/**
 * M4 size gate (owner 2026-12-03: "Yes, ratcheting"): `StationModule.ts` is the composition root and must not grow
 * back into the place every system lives. Each M4 slice lowers `CEILING` to the file's measured length; a later change
 * that adds lines to the scene fails here and has to put them in the owning system (`src/ui/`, `src/game/`,
 * `src/control/`, `src/dev/`). Target ≤ 300 after E2/E4 (plan `docs/plans/m4-station-module-split.md` §6, §R).
 * Known positive: with the ceiling set to 1,000 this failed on main 3f6daaf (1,278 lines).
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/** Lines in `StationModule.ts`, measured at the last M4 slice. Lower it; raising it needs the owner. */
// Trial narrative N3+N2+N1 (2026-12-03): +6 wiring lines (mode field, resolveConcert / clock / onMotif options).
// Raising needs the owner: this rides on the merge question for trial/narrative-n3-n2-n1.
// Zoo scene pass (2026-12-04): its hooks moved to `game/zooDay.ts` (`zooStageHooks`); the file is 3 lines shorter.
// Reception scene pass (2026-12-04): the nav-dressing sync moved to `station/navDressings.ts`; the Reception's wiring
// added 7 lines; the file is 11 lines shorter.
// Opening long stay (2026-12-04): the personnel-change handler moved to `EpisodeFlow.personnelChanged`; 3 lines shorter.
const CEILING = 726

const lines = readFileSync(fileURLToPath(new URL('../modules/StationModule.ts', import.meta.url)), 'utf8').replace(/\n$/, '').split('\n').length

describe('StationModule size (M4 ratchet)', () => {
  it(`stays at or under ${CEILING} lines`, () => {
    expect(lines).toBeLessThanOrEqual(CEILING)
  })
})
