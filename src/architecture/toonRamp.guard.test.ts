/**
 * E2 / ART-PROFILE P1 (R3 fix 8): every `MeshToonMaterial` takes its `gradientMap` from the shared ramp. The inventory
 * (`docs/architecture/SYSTEMS-INVENTORY.md` §2.4) named four station objects without one (three's default 2-tone):
 * the bed and the Zoo drops in `StationModule`, the cassette player and the quarters table (`cassetteDevice.ts`, whose
 * `gradient` was optional and not passed). A source scan: each `new MeshToonMaterial({...})` names `gradientMap`, and
 * none falls back to `?? null` in the station's own props. Known positive: on main `0d0877c` this found 2 + 2 sites.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..')

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return n === 'vendor' ? [] : files(p)
    return /\.(ts|vue)$/.test(n) && !/\.test\.ts$/.test(n) ? [p] : []
  })
}

/** The argument text of every `new MeshToonMaterial(` call (balanced parentheses). */
function calls(text: string): string[] {
  const out: string[] = []
  for (let i = text.indexOf('new MeshToonMaterial('); i >= 0; i = text.indexOf('new MeshToonMaterial(', i + 1)) {
    let depth = 0
    let j = i + 'new MeshToonMaterial'.length
    for (; j < text.length; j++) {
      if (text[j] === '(') depth++
      else if (text[j] === ')' && --depth === 0) break
    }
    out.push(text.slice(i, j + 1))
  }
  return out
}

/**
 * Outside E2's four: the ship (universe base, parked 2026-12-04) has two unramped hull materials. Expiry: ramp them when
 * the universe base resumes (S4), and delete this entry.
 */
const UNRAMPED_PARKED = ['vehicles/Ship.ts']

/** Unramped by design: `def.ramp === 'none'` entities (EntityWorld), and the pavilion glass's optional ramp. */
const ALLOWED_NULL = ['entities/world.ts', 'station/pavilionMesh.ts']

describe('the shared toon ramp (ART-PROFILE P1, E2)', () => {
  const sites = files(SRC).flatMap((f) => {
    const rel = relative(SRC, f).split(sep).join('/')
    return calls(readFileSync(f, 'utf8')).map((c) => ({ rel, c }))
  })

  it('finds the toon materials it guards', () => {
    expect(sites.length).toBeGreaterThan(10)
  })

  it('every MeshToonMaterial names a gradientMap', () => {
    expect(sites.filter((s) => !/gradientMap/.test(s.c) && !UNRAMPED_PARKED.includes(s.rel)).map((s) => `${s.rel}: ${s.c}`)).toEqual([])
  })

  it('no station prop falls back to no ramp', () => {
    expect(sites.filter((s) => /\?\?\s*null/.test(s.c) && !ALLOWED_NULL.includes(s.rel)).map((s) => `${s.rel}: ${s.c}`)).toEqual([])
  })
})
