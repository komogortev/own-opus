/**
 * Owner L12: opening another model must not lose unsaved work. Known positive first: an edited asset is dirty and is
 * kept as WIP under its name; one loaded clean from a file, or saved, is not.
 */
import { describe, expect, it } from 'vitest'
import { Forge } from './forge'
import { WipStore, wipId, wipName, type KeyStore } from './wip'
import type { ForgeAsset } from './source'

class MemStore implements KeyStore {
  private m = new Map<string, string>()
  get length() {
    return this.m.size
  }
  key = (i: number) => [...this.m.keys()][i] ?? null
  getItem = (k: string) => this.m.get(k) ?? null
  setItem = (k: string, v: string) => void this.m.set(k, v)
  removeItem = (k: string) => void this.m.delete(k)
}

const asset: ForgeAsset = { name: 'BOAT', lods: [{ def: 'boat', collider: { mode: 'none' }, instancing: 'unique', parts: [{ name: 'hull', prim: { kind: 'box' }, at: [0, 0, 0], size: [1, 1, 4], slot: 'yacht.hull' }] }], lodDistances: [] }

describe('forge WIP (L12)', () => {
  it('known positive: an edit after a clean load is dirty and survives opening another asset as WIP', () => {
    const store = new WipStore(new MemStore())
    const f = new Forge()
    f.onChange(() => (f.dirty() ? store.put(f.get(), 1) : store.remove(f.get().name)))
    f.load(asset, undefined, { clean: true })
    expect(f.dirty()).toBe(false)
    expect(store.list()).toEqual([])
    f.move('hull', [0, 2, 0])
    expect(f.dirty()).toBe(true)
    f.load({ ...asset, name: 'OTHER' }, undefined, { clean: true }) // the load list opens another model
    const kept = store.get('BOAT')!
    expect(kept.asset.lods[0]!.parts[0]!.at).toEqual([0, 2, 0])
    expect(store.list().map((e) => e.name)).toEqual(['BOAT'])
    f.load(kept.asset) // reopened from WIP: still unsaved
    expect(f.dirty()).toBe(true)
    f.markClean() // save()
    expect(f.dirty()).toBe(false)
  })

  it('undoing back to the loaded state is clean again; WIP ids round-trip; newest first', () => {
    const f = new Forge().load(asset, undefined, { clean: true })
    f.nudge('hull', [1, 0, 0])
    f.undo()
    expect(f.dirty()).toBe(false)
    expect(wipName(wipId('A_B'))).toBe('A_B')
    expect(wipName('prop.guard-post')).toBeNull()
    const s = new WipStore(new MemStore())
    s.put({ ...asset, name: 'OLD' }, 1)
    s.put({ ...asset, name: 'NEW' }, 2)
    expect(s.list().map((e) => e.name)).toEqual(['NEW', 'OLD'])
  })
})
