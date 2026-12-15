/**
 * Migration step M0 (docs/architecture/SYSTEMS-INVENTORY.md §4): imports between top-level directories of `src/`
 * point one way, so later moves cannot add a new wrong-way edge or directory cycle unnoticed.
 *
 * Rule: a file may import another directory only if that directory has a LOWER rank in `RANKS`. Ranks are unique,
 * so the allowed edges cannot form a cycle. Today's wrong-way imports are listed one file pair at a time in
 * `ALLOWED`, each with the migration step that removes it. The list can only shrink: an entry that no longer
 * matches a wrong-way import fails the run.
 *
 * A new directory (render/, camera/, …) fails until it gets a rank here. Test files are scanned like any other.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/** Lowest first: [today's directory, target directory in inventory §4]. Order inside a layer is [inferred] from today's majority direction. */
const ORDER: readonly (readonly [dir: string, target: string])[] = [
  // core
  ['vendor', 'physics/ + shell/ (vendored copies)'],
  ['universe', 'core/'],
  ['inventory', 'core/ (inventory I1 2026-12-08: items and their holders; imports nothing, the save and the game read it)'],
  ['render', 'render/ (E1: palette slots and the one toon ramp; imports three only)'],
  // world model
  ['prefabs', 'world/planet + core/ (random, noise)'],
  ['layers', 'world/layers'],
  // systems
  ['entities', 'entities/'],
  ['input', 'control/'],
  ['characters', 'actors/ + ui/'],
  ['narrative', 'narrative/'],
  ['vehicles', 'control/'],
  ['player', 'control/ + camera/'],
  ['station', 'world/station + actors/ (npc)'], // above player: StationLayer wires pawns and walkers
  ['control', 'control/ (M4: the station scene keyboard and pointer look)'],
  // game flow
  ['episodes', 'game/ + ui/'],
  ['game', 'game/ (M4: the station scene systems; above episodes, which it drives)'],
  ['ui', 'ui/ (M4: HUD, hint, markers; renders snapshots, above game so game cannot import it)'],
  ['calibration', 'dev/'], // measures the systems; compositions mount it
  ['dev', 'dev/ (M4: frame stats, debug handle)'],
  ['forge', 'dev/ (Forge F0 2026-12-06: the asset bench; reads entities, render and dev; only the dev route mounts it)'],
  // the one universe runtime (2026-12-05, docs/architecture/UNIVERSE-RUNTIME.md): clock, bodies, renderers and the
  // built parts every scene shares; below the compositions that borrow it
  ['world', 'world/ (the session-scoped universe runtime)'],
  // the world hub's experiences (H1 step 2, 2026-12-07, docs/plans/experience-contract.md): the contract, the host and
  // each experience's lazy chunk (`experiences/<id>/`); above everything an experience mounts (game, station, vehicles,
  // world), below the compositions that own a host
  ['experiences', 'experiences/ (the hub contract, host and experience chunks)'],
  // compositions
  ['modules', 'scenes/'],
  ['scenes', 'scenes/'],
  // shell
  ['platform', 'shell/'],
  ['stores', 'shell/'],
  ['composables', 'shell/'],
  ['alpha', 'shell/ (alpha A4: tester-facing title, controls card rows, build id; reads input/ only)'],
  ['watch', 'shell/ (mobile M0 2026-12-07: watch mode, the showcase run director; drives the scene store through a control)'],
  ['components', 'shell/'],
  ['views', 'shell/'],
  ['router', 'shell/'],
  ['(root)', 'shell/ (main.ts, App.vue)'],
  ['architecture', 'this check'],
]

const RANKS: ReadonlyMap<string, number> = new Map(ORDER.map(([dir], rank) => [dir, rank]))

type Step = 'M1' | 'M2' | 'M3' | 'M4' | 'M5'
/** Paths are relative to `src/`. */
type Allowed = readonly [from: string, to: string, until: Step]

const ALLOWED: readonly Allowed[] = [
  // universe ↔ prefabs (§2.5): the scale source must depend on data, not builders; both move to core/ + world/planet
  ['universe/scale.ts', 'prefabs/planet/generatePlanet.ts', 'M5'],
  ['universe/scale.ts', 'prefabs/planet/types.ts', 'M5'],
  ['universe/scale.ts', 'prefabs/planet/tiles/quadtree.ts', 'M5'],
  ['universe/s3c.exit.test.ts', 'prefabs/planet/tiles/tileBuildService.ts', 'M5'],
  ['universe/heightmaps/index.ts', 'prefabs/planet/types.ts', 'M5'],
  ['universe/heightmaps/heightmaps.test.ts', 'prefabs/planet/generatePlanet.ts', 'M5'],
  ['universe/heightmaps/heightmaps.test.ts', 'prefabs/planet/types.ts', 'M5'],
  ['universe/heightmaps/heightmaps.test.ts', 'prefabs/planet/tiles/tileBuffers.ts', 'M5'],
  // universe → input (new with universe-timings, 2026-12-03): a type-only import of `BindingStorage`; the storage
  // interface moves to core/ so the time settings stop depending on the input layer
  ['universe/timeSettings.ts', 'input/keyBindings.ts', 'M5'],
  // universe ↔ layers (§2.5): orbit moves under core/
  ['universe/frames.ts', 'layers/system/orbit.ts', 'M5'],
  ['universe/scale.ts', 'layers/system/orbit.ts', 'M5'],
  ['universe/station.ts', 'layers/system/orbit.ts', 'M5'],
  ['universe/s3c.exit.test.ts', 'layers/system/SystemLayer.ts', 'M5'],
  ['universe/s3c.exit.test.ts', 'layers/surface/SurfaceLayer.ts', 'M5'],
  ['universe/s3c.exit.test.ts', 'layers/surface/testPlanet.ts', 'M5'],
  ['prefabs/planet/tiles/quadtree.test.ts', 'layers/surface/testPlanet.ts', 'M5'],
  // player ↔ layers (§2.5): KccWalker moves to control/
  ['layers/surface/SphereWalker.ts', 'player/KccWalker.ts', 'M5'],
  // input → narrative (§2.7): the QWERTY note layout becomes data both read
  ['input/keyBindings.ts', 'narrative/melody.ts', 'M5'],
  ['input/keyBindings.test.ts', 'narrative/melody.ts', 'M5'],
  // characters ↔ station (§2.5): talk markers moved to ui/ in M4; name tags stay until M5 (station/npc/CrowdView imports
  // them, and station ranks below ui); the generator joins npc in actors/ (M5)
  ['characters/NameTags.ts', 'station/npc/NpcPawn.ts', 'M5'],
  ['characters/generate.ts', 'station/npc/archetypes.ts', 'M5'],
  // characters ↔ episodes (§2.5): personnel ids belong with the cast in actors/
  ['characters/cast.ts', 'episodes/personnel.ts', 'M5'],
  ['characters/cast.test.ts', 'episodes/personnel.ts', 'M5'],
  // tests that reach up a layer: they move with the M5 moves
  ['station/layoutV3.test.ts', 'episodes/episodeStart.ts', 'M5'],
  ['calibration/tunables.test.ts', 'modules/SurfaceModule.ts', 'M5'],
  ['scenes/sceneSwitch.leak.test.ts', 'components/modules/lifecycleQueue.ts', 'M5'],
  ['scenes/sceneSwitch.leak.test.ts', 'router/index.ts', 'M5'],
  ['scenes/sceneSwitch.leak.test.ts', 'App.vue', 'M5'],
  // came in with universe-timings and menu-fold (2026-12-03), same class
  ['scenes/actionGroups.test.ts', 'components/menu/menuSections.ts', 'M5'],
  ['universe/activeProfile.test.ts', 'layers/system/SystemLayer.ts', 'M5'],
  ['universe/activeProfile.test.ts', 'station/StationLayer.ts', 'M5'],
  ['universe/profiles.test.ts', 'vehicles/shipPhysics.ts', 'M5'],
  ['universe/time.test.ts', 'episodes/stationClock.ts', 'M5'],
  // StationModule reaches into the shell from the end card (New game, Title). M4 keeps both in the scene: removing them
  // needs a shell navigation port, the shell's contract (plan m4-station-module-split §R #4)
  ['modules/StationModule.ts', 'stores/scenes.ts', 'M5'],
  ['modules/StationModule.ts', 'router/index.ts', 'M5'],
  // modules ↔ scenes: M5 merges both into scenes/
  ['modules/PlayboxModule.ts', 'scenes/SceneModule.ts', 'M5'],
  ['modules/PlayboxModule.ts', 'scenes/actions.ts', 'M5'],
  ['modules/StationModule.ts', 'scenes/SceneModule.ts', 'M5'],
  ['modules/StationModule.ts', 'scenes/actions.ts', 'M5'],
  ['modules/SurfaceModule.ts', 'scenes/SceneModule.ts', 'M5'],
  ['modules/SurfaceModule.ts', 'scenes/actions.ts', 'M5'],
]

/** Source files keyed by path relative to `src/`, with forward slashes. */
type Sources = ReadonlyMap<string, string>

const dirOf = (file: string): string => (file.includes('/') ? file.slice(0, file.indexOf('/')) : '(root)')

/** Every module specifier a file names: static, side-effect, re-export, `import()` (value or type) and `new URL(…, import.meta.url)`. */
function specifiers(file: string, source: string): string[] {
  const code = file.endsWith('.vue') ? [...source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n') : source
  const found = ts.preProcessFile(code, true, true).importedFiles.map((f) => f.fileName)
  for (const m of code.matchAll(/new URL\(\s*['"](\.[^'"]+)['"]\s*,\s*import\.meta\.url/g)) found.push(m[1]!)
  return found
}

function check(sources: Sources, allowed: readonly Allowed[], assets: ReadonlySet<string> = new Set()) {
  const unresolved: string[] = []
  const unranked = new Set<string>()
  const crossing = new Map<string, { from: string; to: string }>()
  let internal = 0
  for (const [file, source] of sources) {
    if (!RANKS.has(dirOf(file))) unranked.add(dirOf(file))
    for (const spec of specifiers(file, source)) {
      const bare = spec.split('?')[0]!
      if (!bare.startsWith('@/') && !bare.startsWith('.')) continue // a package
      const base = bare.startsWith('@/') ? posix.normalize(bare.slice(2)) : posix.join(posix.dirname(file), bare)
      const to = [base, `${base}.ts`, `${base}.vue`, `${base}/index.ts`].find((c) => sources.has(c) || assets.has(c))
      if (to === undefined) {
        unresolved.push(`${file} imports '${spec}'`)
        continue
      }
      internal++
      if (dirOf(file) !== dirOf(to)) crossing.set(`${file} -> ${to}`, { from: file, to })
    }
  }
  const listed = new Set(allowed.map(([from, to]) => `${from} -> ${to}`))
  const wrongWay = new Map(
    [...crossing].filter(([, e]) => !((RANKS.get(dirOf(e.from)) ?? -1) > (RANKS.get(dirOf(e.to)) ?? Infinity))),
  )
  const violations = [...wrongWay]
    .filter(([key]) => !listed.has(key))
    .map(([key, e]) => `${dirOf(e.from)} -> ${dirOf(e.to)}: ${key}`)
  const stale = [...listed].filter((key) => !wrongWay.has(key))
  return {
    violations,
    stale,
    unresolved,
    unranked: [...unranked],
    counts: {
      files: sources.size,
      internalImports: internal,
      crossDirectory: crossing.size,
      directoryEdges: new Set([...crossing.values()].map((e) => `${dirOf(e.from)} -> ${dirOf(e.to)}`)).size,
      allowlisted: wrongWay.size - violations.length,
    },
  }
}

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..')

function readTree(): { sources: Sources; assets: Set<string> } {
  const sources = new Map<string, string>()
  const assets = new Set<string>()
  const walk = (rel: string): void => {
    for (const entry of readdirSync(join(SRC, rel), { withFileTypes: true })) {
      const path = rel ? `${rel}/${entry.name}` : entry.name
      if (entry.isDirectory()) walk(path)
      else if (/\.(ts|vue)$/.test(entry.name)) sources.set(path, readFileSync(join(SRC, path), 'utf8'))
      else assets.add(path)
    }
  }
  walk('')
  // This file quotes import statements as fixtures, which the scanner would read as real ones.
  sources.set('architecture/importDirection.test.ts', '')
  return { sources, assets }
}

describe('import direction (migration M0)', () => {
  const tree = readTree()
  const result = check(tree.sources, ALLOWED, tree.assets)
  const { counts } = result

  it('reads the whole tree: every internal import resolves and every directory has a rank', () => {
    expect(result.unresolved).toEqual([])
    expect(result.unranked).toEqual([])
    expect(counts.files).toBeGreaterThan(150)
    expect(counts.crossDirectory).toBeGreaterThan(100)
  })

  it('has no wrong-way import outside the allowlist', () => {
    console.log(
      `import direction: ${counts.files} files, ${counts.internalImports} internal imports; ` +
        `${counts.crossDirectory} cross-directory file edges scanned (${counts.directoryEdges} directory edges), ` +
        `${counts.allowlisted} allowlisted, ${result.violations.length} violations, ${result.stale.length} stale entries`,
    )
    expect(result.violations).toEqual([])
  })

  it('has no stale allowlist entry', () => {
    expect(result.stale, 'remove these entries from ALLOWED: the wrong-way import is gone').toEqual([])
    expect(new Set(ALLOWED.map(([from, to]) => `${from} -> ${to}`)).size).toBe(ALLOWED.length)
  })
})

describe('import direction: the check itself (known positives)', () => {
  const tree = (files: Record<string, string>): Sources => new Map(Object.entries(files))
  const target = { 'modules/M.ts': 'export const m = 1' }

  it.each([
    ['static', `import { m } from '@/modules/M'`],
    ['relative', `import { m } from '../modules/M'`],
    ['side effect', `import '@/modules/M'`],
    ['re-export', `export * from '@/modules/M'`],
    ['dynamic', `const load = () => import('@/modules/M')`],
    ['type query', `let x: import('@/modules/M').M`],
    ['worker URL', `new Worker(new URL('../modules/M.ts', import.meta.url))`],
  ])('names a wrong-way %s import', (_form, code) => {
    expect(check(tree({ ...target, 'narrative/a.ts': code }), []).violations).toEqual(['narrative -> modules: narrative/a.ts -> modules/M.ts'])
  })

  it('reads the script block of a .vue file', () => {
    const vue = `<script setup lang="ts">\nimport { m } from '@/modules/M'\n</script>\n<template><div /></template>`
    expect(check(tree({ ...target, 'narrative/a.vue': vue }), []).violations).toHaveLength(1)
  })

  it('accepts the downward direction and ignores packages', () => {
    const r = check(tree({ 'narrative/a.ts': 'export const a = 1', 'modules/M.ts': `import { a } from '@/narrative/a'\nimport 'three'` }), [])
    expect(r.violations).toEqual([])
    expect(r.counts.crossDirectory).toBe(1)
  })

  it('reports an entry whose import is gone, and one the ranks already allow', () => {
    const files = tree({ 'narrative/a.ts': 'export const a = 1', 'modules/M.ts': `import { a } from '@/narrative/a'` })
    expect(check(files, [['narrative/a.ts', 'modules/M.ts', 'M5']]).stale).toEqual(['narrative/a.ts -> modules/M.ts'])
    expect(check(files, [['modules/M.ts', 'narrative/a.ts', 'M5']]).stale).toEqual(['modules/M.ts -> narrative/a.ts'])
  })

  it('reports an import that resolves to nothing and a directory without a rank', () => {
    const r = check(tree({ 'newdir/a.ts': `import '@/gone/x'` }), [])
    expect(r.unresolved).toEqual([`newdir/a.ts imports '@/gone/x'`])
    expect(r.unranked).toEqual(['newdir'])
  })
})
