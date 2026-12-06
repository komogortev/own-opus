/**
 * N4 (docs/specs/narrative-release.md §N4): the placeholder sample pack is retired from the scene; the scene registers
 * the thread content instead. The pack stays for its own engine tests. The run-level check (no `ph.` motif enters a
 * full playthrough, with its known positive) is in `src/episodes/threads.test.ts`.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const scene = readFileSync(fileURLToPath(new URL('../modules/StationModule.ts', import.meta.url)), 'utf8')

describe('the scene does not register the placeholder pack', () => {
  it('no samplePack import or SAMPLE_ id in StationModule; the thread entries are registered', () => {
    expect(scene).not.toMatch(/samplePack|SAMPLE_/)
    expect(scene).toMatch(/registerAll\(narrative\.THREAD_ENTRIES\)/)
  })
  it('KNOWN POSITIVE: the pattern catches the old registration line', () => {
    expect("const { SAMPLE_ENTRIES } = await import('@/narrative/content/samplePack')").toMatch(/samplePack|SAMPLE_/)
  })
})
