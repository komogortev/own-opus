import { describe, expect, it } from 'vitest'
import { describeDef } from './bake'
import { defaultAsset, listLibrary, openEntry } from './library'

describe('forge library', () => {
  it('opens on the forged yacht by default, three LODs', async () => {
    const a = await defaultAsset()
    expect(a.name).toBe('YACHT_TERN')
    expect(a.lods).toHaveLength(3)
  })

  it('lists the forged yacht first and every prop list, and opens a prop as a one-LOD asset', async () => {
    const lib = await listLibrary()
    expect(lib[0]!.id).toBe('YACHT_TERN')
    expect(new Set(lib.map((e) => e.group)).size).toBeGreaterThanOrEqual(9)
    const guard = await openEntry('prop.guard-post')
    expect(guard.name).toBe('PROP_GUARD_POST')
    expect(describeDef(guard.lods[0]!).parts).toBeGreaterThan(0)
    await expect(openEntry('prop.nope')).rejects.toThrow(/nothing in the library/)
  })
})
