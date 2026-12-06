/**
 * Motif registry (SCENARIO §3, §5.1). Content data: which motifs exist and where they come from.
 * The store holds only the ids gained; the registry answers source / tags / origin.
 */

import type { MotifSource } from './engine/types'
import type { NarrativeState, Opus } from './store'

export interface MotifDef {
  id: string
  /** record = the known output; lived = from life on the station; own = the user's. */
  source: MotifSource
  /** e.g. 'outside' on a lived motif that carries the world beyond the station. */
  tags: string[]
  /** The NPC (or place) it comes from. */
  from?: string
  /** Display name — placeholder until the owner writes the motif list (SCENARIO §6). */
  title: string
}

export class MotifRegistry {
  private readonly byId = new Map<string, MotifDef>()

  constructor(defs: readonly MotifDef[] = []) {
    for (const d of defs) this.add(d)
  }

  add(def: MotifDef): void {
    if (this.byId.has(def.id)) throw new Error(`motif "${def.id}" registered twice`)
    this.byId.set(def.id, def)
  }

  get(id: string): MotifDef | undefined { return this.byId.get(id) }
  has(id: string): boolean { return this.byId.has(id) }
  all(): MotifDef[] { return [...this.byId.values()] }
}

/** How many held motifs match the filter (both optional). */
export function countMotifs(
  state: NarrativeState,
  registry: MotifRegistry,
  filter: { source?: MotifSource; tag?: string } = {},
): number {
  let n = 0
  for (const id of state.motifs) {
    const d = registry.get(id)
    if (!d) continue
    if (filter.source && d.source !== filter.source) continue
    if (filter.tag && !d.tags.includes(filter.tag)) continue
    n++
  }
  return n
}

/**
 * How many items on the tape come from `source` (one or several; omitted = all). Motifs are counted by their registry
 * source (unknown ids are skipped); a user melody with notes is one `own` item.
 */
export function countTape(opus: Opus, registry: MotifRegistry, source?: MotifSource | MotifSource[]): number {
  const want = source === undefined ? null : new Set(Array.isArray(source) ? source : [source])
  let n = 0
  for (const id of opus.motifIds) {
    const d = registry.get(id)
    if (d && (!want || want.has(d.source))) n++
  }
  if (opus.userMelody?.notes.length && (!want || want.has('own'))) n++
  return n
}
