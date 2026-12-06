/**
 * E1 (inventory M1, ART-PROFILE P1): colours come from `render/palette.ts`. This counts hex colour literals
 * (`0xRRGGBB`, `'#rgb'` / `'#rrggbb'` / `'#rrggbbaa'`) in every non-test `.ts` file under `src/` outside `src/render/`.
 * A file not in `ALLOWED` must hold none; a listed file must hold exactly its count (so a move that removes literals
 * has to lower the entry, and the list only shrinks). Each entry names the step that empties it.
 * A second check: the toon ramp texture is made only in `render/` (the two copies E1 removed may not come back).
 *
 * Known positive: before the E1 move this failed on the four source files (venueDressings 30, cassetteDevice 14,
 * zooDrops 5, dayCycle 1: 50 of 219 literals in 23 files; 169 in 19 files remain, listed below) and on the ramp
 * copies in `layers/surface/tileMaterial.ts` and `prefabs/planet/buildMesh.ts`.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * `M1b` `[proposal]`: the rest of the look moves into slots (station shell, pavilions, characters, planets, lights,
 * canvas and DOM colours); scope and order are the owner's call. `P2`: the amber talk marker becomes the `accent`
 * slot once the owner settles P2's reserved hue. `E2`: entities paint from the palette (the instance-colour base white).
 */
type Step = 'M1b' | 'P2' | 'E2'
/** Paths relative to `src/`, posix. */
const ALLOWED: Readonly<Record<string, readonly [count: number, until: Step]>> = {
  'station/StationLayer.ts': [23, 'M1b'], // S3 (2026-12-05): the backdrop's own star, lights and starfield went to the world's system layer
  'prefabs/planet/palettes.ts': [29, 'M1b'],
  'station/pavilions.ts': [14, 'M1b'],
  'characters/outfit.ts': [33, 'M1b'],
  'layers/surface/SurfaceLayer.ts': [6, 'M1b'], // R3 fix 7: the orange capsule's literal went with it
  'station/pavilionMesh.ts': [8, 'M1b'],
  'station/venueScene.ts': [4, 'M1b'],
  'modules/PlanetPreviewModule.ts': [5, 'M1b'],
  'layers/system/SystemLayer.ts': [4, 'M1b'],
  'universe/scale.ts': [3, 'M1b'],
  'scenes/registry.ts': [3, 'M1b'],
  'characters/generate.ts': [15, 'M1b'],
  'vehicles/Ship.ts': [3, 'M1b'],
  'station/npc/CrowdView.ts': [2, 'M1b'], // figures v2: the bodies' white base went with the batch
  'episodes/melodyKeyboardView.ts': [6, 'M1b'],
  'characters/NameTags.ts': [1, 'M1b'],
  'ui/talkMarkers.ts': [2, 'P2'],
  'entities/world.ts': [1, 'E2'],
}

const LITERAL = /0x[0-9a-fA-F]{6}\b|['"`]#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g
const RAMP = /new DataTexture\(/

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..')

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return e.name === 'render' && dir === SRC ? [] : sources(p)
    return e.name.endsWith('.ts') && !e.name.endsWith('.test.ts') && !e.name.endsWith('.d.ts') ? [p] : []
  })
}

const files = sources(SRC).map((p) => [relative(SRC, p).split('\\').join('/'), readFileSync(p, 'utf8')] as const)

describe('colour literals live in render/palette (E1)', () => {
  it('scans the tree (the walk finds the files it guards)', () => {
    expect(files.length).toBeGreaterThan(100)
    expect(files.some(([f]) => f === 'station/venueDressings.ts')).toBe(true)
    expect(files.some(([f]) => f.startsWith('render/'))).toBe(false)
  })

  it('no file holds a colour literal beyond its allow-list entry, and every entry is exact', () => {
    const found: Record<string, number> = {}
    for (const [f, text] of files) {
      const n = text.match(LITERAL)?.length ?? 0
      if (n > 0) found[f] = n
    }
    const expected = Object.fromEntries(Object.entries(ALLOWED).map(([f, [n]]) => [f, n]))
    expect(found).toEqual(expected)
  })

  it('the toon ramp texture is made only in render/', () => {
    expect(files.filter(([, text]) => RAMP.test(text)).map(([f]) => f)).toEqual([])
  })
})
