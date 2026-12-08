/**
 * Forge F0: what the bench can open (owner 2026-12-06 L3, "a base to work on asset model"): the forged assets first,
 * then every prop the def files list (`*_PROPS`: info + make). Modules load on first use, so the bench page stays small.
 */
import type { EntityDef } from '@/entities/types'
import { assetFromModule, type ForgeAsset } from './source'

export interface LibraryEntry {
  /** The def id, or the asset's export name for a forged asset. */
  id: string
  title: string
  group: string
}

type PropList = readonly { info: { def: string; title: string }; make: () => EntityDef }[]

/** Prop families: [group, loader of its `*_PROPS` list]. */
const PROP_SOURCES: readonly (readonly [string, () => Promise<PropList>])[] = [
  ['station', async () => (await import('@/entities/defs/stationProps')).STATION_PROPS as PropList],
  ['template', async () => (await import('@/entities/defs/artTemplate')).TEMPLATE_PROPS],
  ['amenity', async () => (await import('@/entities/defs/amenity')).AMENITY_PROPS],
  ['garden', async () => (await import('@/entities/defs/garden')).GARDEN_PROPS],
  ['lodging', async () => (await import('@/entities/defs/lodging')).LODGE_PROPS],
  ['medical', async () => (await import('@/entities/defs/medical')).MED_PROPS],
  ['music', async () => (await import('@/entities/defs/music')).MUSIC_PROPS],
  ['office', async () => (await import('@/entities/defs/office')).OFFICE_PROPS],
  ['washroom', async () => (await import('@/entities/defs/washroom')).WASH_PROPS],
]

/** The default asset: the bench opens on it when it has nothing kept. */
export async function defaultAsset(): Promise<ForgeAsset> {
  return assetFromModule('YACHT_TERN', (await import('@/entities/defs/yachtTern')) as Record<string, unknown>)
}

export async function listLibrary(): Promise<LibraryEntry[]> {
  const out: LibraryEntry[] = [{ id: 'YACHT_TERN', title: 'yacht.tern (forged, stage 1: sails folded, enterable, 3 LODs)', group: 'forged' }]
  for (const [group, load] of PROP_SOURCES) for (const p of await load()) out.push({ id: p.info.def, title: p.info.title, group })
  return out
}

/** Open an entry: a forged asset whole, a prop as a one-LOD asset named after its def. */
export async function openEntry(id: string): Promise<ForgeAsset> {
  if (id === 'YACHT_TERN') return defaultAsset()
  for (const [, load] of PROP_SOURCES) {
    const p = (await load()).find((q) => q.info.def === id)
    if (p) return { name: id.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, ''), lods: [structuredClone(p.make())], lodDistances: [] }
  }
  throw new Error(`forge: nothing in the library is called '${id}'`)
}
