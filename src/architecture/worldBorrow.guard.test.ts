/**
 * The scenes that are views over the session's world (docs/architecture/UNIVERSE-RUNTIME.md) build no renderer and no
 * clock of their own: they borrow the world's. A file moves into `VIEWS` when its slice lands; the list only grows.
 * Known positive: the check names a fixture that makes its own renderer and clock.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const VIEWS = ['scenes/StationOrbit.ts', 'modules/StationModule.ts', 'modules/SurfaceModule.ts', 'modules/PlayboxModule.ts'] as const

/** What a view may not make for itself. */
const OWN_BUILDS: readonly [RegExp, string][] = [
  [/new\s+WebGLRenderer\s*\(/, 'a renderer (borrow world.renderer / world.attach)'],
  [/new\s+UniverseTime\s*\(/, 'a clock (read world.clock)'],
  [/new\s+SystemLayer\s*\(/, 'the system layer (borrow systemPart)'],
  [/SurfaceLayer\.create\s*\(/, 'the surface (borrow surfacePart, S4)'],
]

function ownBuilds(source: string): string[] {
  return OWN_BUILDS.filter(([re]) => re.test(source)).map(([, what]) => what)
}

const read = (rel: string) => readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8')

describe('views borrow the world', () => {
  it('names a view that builds its own renderer, clock, system or surface (known positive)', () => {
    const fixture = `const r = new WebGLRenderer({ antialias: true })\nreadonly time = new UniverseTime(1)\nnew SystemLayer({})\nawait SurfaceLayer.create({ service })`
    expect(ownBuilds(fixture)).toHaveLength(4)
  })

  it.each(VIEWS)('%s builds no renderer or clock of its own', (rel) => {
    expect(ownBuilds(read(rel))).toEqual([])
  })
})
