/**
 * Forge F0 proof loop: what `save()` writes must reload to an identical `describe()`. The source is written to a temp
 * file and imported for real (the same TS transform the dev server uses), not parsed by the code that wrote it.
 * Known positive (written first, 2026-12-06): the same loop with one part line dropped from the source must differ.
 */
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { EntityDef } from '@/entities/types'
import { Forge } from './forge'
import { assetFromModule, assetSource, lit, type ForgeAsset } from './source'
import { describeDef } from './bake'

const dir = mkdtempSync(join(tmpdir(), 'forge-roundtrip-'))
let n = 0
async function reload(source: string, name: string): Promise<ForgeAsset> {
  const file = join(dir, `asset${n++}.ts`)
  writeFileSync(file, source.replace("from '../types'", "from '@/entities/types'"))
  return assetFromModule(name, (await import(/* @vite-ignore */ pathToFileURL(file).href)) as Record<string, unknown>)
}

/** Every field kind a def can carry: kit shapes with point lists, rot, glass + opacity, unlit, odd numbers. */
const FIXTURE: EntityDef[] = [
  {
    def: 'test.boat',
    collider: { mode: 'none' },
    instancing: 'unique',
    note: "[proposal] it's a fixture",
    parts: [
      { name: 'hull', prim: { kind: 'lathe', sides: 8, profile: [[0, 0], [0.5, 0.2], [0.3, 1], [0, 1]] }, at: [0, 0, 0], size: [3, 12, 3], rot: [Math.PI / 2, 0, 0], slot: 'yacht.hull' },
      { name: 'mast', prim: { kind: 'cylinder', segments: 6 }, at: [0, 1.5, -2], size: [0.3, 9.123456789, 0.3], slot: 'yacht.hull' },
      { name: 'sail', prim: { kind: 'ring', sides: 12, inner: 0, outer: 0.5, lift: 0.1 }, at: [0, 11, 0], size: [40, 2, 40], slot: 'yacht.film' },
      { name: 'port', prim: { kind: 'box' }, at: [0.9, 1, 1], size: [0.05, 0.3, 0.6], slot: 'yacht.glint', shader: 'unlit' },
      { name: 'dome', prim: { kind: 'cap', sides: 8, rings: 3, cover: 1.2 }, at: [0, 2.6, 2], size: [1.2, 0.8, 1.2], slot: 'tmpl.glass', shader: 'glass', opacity: 0.4 },
      { name: 'fin', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0, 1]] }, at: [0, 0, 5], size: [0.1, 2, 1.5], rot: [0, 0, -0.25], slot: 'yacht.hull' },
    ],
  },
  {
    def: 'test.boat.lod1',
    collider: { mode: 'none' },
    instancing: 'unique',
    parts: [{ name: 'sail', prim: { kind: 'ring', sides: 4, inner: 0, outer: 0.5 }, at: [0, 11, 0], size: [40, 1, 40], slot: 'yacht.film' }],
  },
]
const asset: ForgeAsset = {
  name: 'TEST_BOAT',
  lods: FIXTURE,
  lodDistances: [800],
  family: 'square',
  lines: [[{ name: 'stays', slot: 'yacht.rig', seg: [0, 1.5, -2, 0, 11, 0, 0.1, 0.2, 0.3, -4.5, 6.25, 1e-3] }], []],
}

describe('forge save → reload', () => {
  it('reloads to an identical describe()', async () => {
    const forge = new Forge().load(asset)
    const back = await reload(forge.source('a header\nline two'), 'TEST_BOAT')
    expect(new Forge().load(back).describe()).toEqual(forge.describe())
    expect(back).toEqual(asset) // and the data itself, field for field
  })

  it('known positive: a dropped part line is caught', async () => {
    const forge = new Forge().load(asset)
    const src = forge.source()
    const dropped = src.split('\n').filter((l) => !l.includes("name: 'port'")).join('\n')
    expect(dropped).not.toEqual(src)
    const back = await reload(dropped, 'TEST_BOAT')
    expect(new Forge().load(back).describe()).not.toEqual(forge.describe())
  })

  it('known positive: a moved line end is caught, a dropped family is caught', async () => {
    const forge = new Forge().load(asset)
    const moved = forge.source().replace('-4.5, 6.25', '-4.5, 6.5')
    expect(moved).not.toEqual(forge.source())
    expect(new Forge().load(await reload(moved, 'TEST_BOAT')).describe()).not.toEqual(forge.describe())
    const noFamily = forge.source().replace(/export const TEST_BOAT_FAMILY.*\n/, '')
    expect(new Forge().load(await reload(noFamily, 'TEST_BOAT')).describe()).not.toEqual(forge.describe())
  })

  it('known positive: a moved part is caught (bounds), a changed slot is caught (groups)', async () => {
    const forge = new Forge().load(asset)
    const moved = forge.source().replace('at: [0, 11, 0], size: [40, 2, 40]', 'at: [0, 12, 0], size: [40, 2, 40]')
    expect(new Forge().load(await reload(moved, 'TEST_BOAT')).describe()).not.toEqual(forge.describe())
    const reslot = forge.source().replace("slot: 'yacht.glint', shader: 'unlit'", "slot: 'yacht.hull', shader: 'unlit'")
    expect(new Forge().load(await reload(reslot, 'TEST_BOAT')).describe()).not.toEqual(forge.describe())
  })
})

describe('forge edits', () => {
  it('add / move / scale / set / remove, and undo walks each back', () => {
    const f = new Forge().load(asset)
    const d0 = f.describe()
    f.add({ name: 'boom', prim: { kind: 'cylinder', segments: 6 }, at: [0, 5, 0], size: [0.2, 4, 0.2], rot: [0, 0, Math.PI / 2], slot: 'yacht.hull' })
    f.move('boom', [0, 6, 0]).scale('boom', [0.3, 5, 0.3]).set('boom', { shader: 'unlit', slot: 'yacht.glint' }).remove('mast')
    expect(f.describe().lods[0]!.partList.map((p) => p.name)).toContain('boom')
    expect(f.describe().lods[0]!.partList.map((p) => p.name)).not.toContain('mast')
    while (f.undo());
    expect(f.describe()).toEqual(d0)
  })

  it('describe counts draw calls per (shader, opacity) + one for lines, and faceted triangles', () => {
    const d = describeDef(FIXTURE[0]!)
    expect(d.drawCalls).toBe(3) // toon (yacht.hull + yacht.film as vertex colour), unlit, glass 0.4
    expect(d.groups.find((g) => g.key === 'toon')!.slots).toEqual(['yacht.hull', 'yacht.film'])
    expect(describeDef(FIXTURE[0]!, asset.lines![0]).drawCalls).toBe(4)
    expect(describeDef(FIXTURE[0]!, asset.lines![0]).lines).toMatchObject({ sets: 1, segments: 2, slots: ['yacht.rig'] })
    expect(d.partList.find((p) => p.name === 'port')!.triangles).toBe(12)
    expect(d.partList.find((p) => p.name === 'mast')!.triangles).toBe(6 * 4) // 6 sides × 2 + two 6-fans of 4 non-degenerate tris each
  })

  it('line sets: set, replace, remove, undo; malformed ones are refused', () => {
    const f = new Forge().load(asset)
    f.setLines({ name: 'boom', slot: 'yacht.rig', seg: [0, 0, 0, 1, 1, 1] })
    expect(f.describe().lods[0]!.lines.segments).toBe(3)
    f.setLines({ name: 'boom', slot: 'yacht.rig', seg: [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3] })
    expect(f.describe().lods[0]!.lines.segments).toBe(4)
    f.removeLines('stays')
    expect(f.describe().lods[0]!.lines).toMatchObject({ sets: 1, segments: 2, slots: ['yacht.rig'] })
    expect(() => f.setLines({ name: 'bad', slot: 'yacht.rig', seg: [1, 2, 3] })).toThrow(/whole segments/)
    while (f.undo());
    expect(f.get()).toEqual(asset)
  })

  it('a new LOD index copies the last LOD under a .lod<i> name', () => {
    const f = new Forge().load(FIXTURE[0]!, 'X')
    f.lod(1)
    expect(f.get().lods.map((d) => d.def)).toEqual(['test.boat', 'test.boat.lod1'])
  })

  it('lit writes numbers exactly and quotes strings safely', () => {
    expect(lit({ a: 0.1 + 0.2, b: "it's", 'c-d': [1e-7, -0] })).toBe("{ a: 0.30000000000000004, b: 'it\\'s', 'c-d': [1e-7, 0] }")
    expect(assetSource(asset)).toContain('export const TEST_BOAT_LOD_DISTANCES: readonly number[] = [800]')
  })
})
