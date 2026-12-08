/**
 * Forge work in progress (owner L12, 2026-12-06). Symptom it fixes: opening another model from the load list lost the
 * unsaved one for good. Every edit now keeps the working asset under its name in localStorage ("WIP: <name>"), the load
 * list shows those entries first, and the page asks before it replaces unsaved work. An asset that matches what was
 * last loaded from a file or saved has no WIP entry (nothing to lose); `save()` drops it.
 */
import type { ForgeAsset } from './source'

const PREFIX = 'forge.wip.'

export interface WipEntry {
  name: string
  /** ms since epoch of the last edit. */
  at: number
  asset: ForgeAsset
}

/** The small part of `Storage` this uses (a Map stands in for it in tests). */
export interface KeyStore {
  readonly length: number
  key(i: number): string | null
  getItem(k: string): string | null
  setItem(k: string, v: string): void
  removeItem(k: string): void
}

export class WipStore {
  constructor(private readonly store: KeyStore) {}

  put(asset: ForgeAsset, at = Date.now()): void {
    this.store.setItem(PREFIX + asset.name, JSON.stringify({ name: asset.name, at, asset } satisfies WipEntry))
  }

  get(name: string): WipEntry | null {
    const raw = this.store.getItem(PREFIX + name)
    if (!raw) return null
    try {
      return JSON.parse(raw) as WipEntry
    } catch {
      return null
    }
  }

  remove(name: string): void {
    this.store.removeItem(PREFIX + name)
  }

  /** Newest first. */
  list(): WipEntry[] {
    const out: WipEntry[] = []
    for (let i = 0; i < this.store.length; i++) {
      const k = this.store.key(i)
      if (k?.startsWith(PREFIX)) {
        const e = this.get(k.slice(PREFIX.length))
        if (e) out.push(e)
      }
    }
    return out.sort((a, b) => b.at - a.at)
  }
}

/** Library id of a WIP entry. */
export const wipId = (name: string) => `wip:${name}`
export const wipName = (id: string) => (id.startsWith('wip:') ? id.slice(4) : null)
