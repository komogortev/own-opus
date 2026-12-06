/**
 * ReactionRegistry — maps (entityId × StimulusType) → ReactionEntry[].
 *
 * Source: copied from three-dreams/src/reaction/ReactionRegistry.ts (f86eade), extended:
 * entry ids must be unique (they key once/cooldown state in the store), and choice
 * definitions are indexed by choice id so a loaded save can resolve a pending choice.
 */

import type { ChoiceReactionDef, ReactionDef, ReactionEntry, StimulusType } from './types'

type RegistryKey = `${string}::${StimulusType}`

export class ReactionRegistry {
  private entries = new Map<RegistryKey, ReactionEntry[]>()
  private readonly ids = new Map<string, RegistryKey>()
  private readonly choices = new Map<string, ChoiceReactionDef>()

  /** Register an entry; entries for one pair are kept in descending priority. */
  register(entityId: string, stimulus: StimulusType, entry: ReactionEntry): void {
    if (this.ids.has(entry.id)) throw new Error(`reaction entry id "${entry.id}" registered twice`)
    const key = this.toKey(entityId, stimulus)
    if (!this.entries.has(key)) this.entries.set(key, [])
    const bucket = this.entries.get(key)!
    bucket.push(entry)
    bucket.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))
    this.ids.set(entry.id, key)
    for (const c of choicesIn(entry.reaction)) {
      const prev = this.choices.get(c.id)
      if (prev && prev !== c) throw new Error(`choice id "${c.id}" defined twice`)
      this.choices.set(c.id, c)
    }
  }

  /** Remove one entry by id. */
  unregisterEntry(entryId: string): void {
    const key = this.ids.get(entryId)
    if (!key) return
    this.ids.delete(entryId)
    const bucket = (this.entries.get(key) ?? []).filter(e => e.id !== entryId)
    if (bucket.length) this.entries.set(key, bucket)
    else this.entries.delete(key)
  }

  /** Remove all entries for an entity and stimulus. */
  unregister(entityId: string, stimulus: StimulusType): void {
    const key = this.toKey(entityId, stimulus)
    for (const e of this.entries.get(key) ?? []) this.ids.delete(e.id)
    this.entries.delete(key)
  }

  /** Remove all registrations for an entity across all stimulus types. */
  unregisterAll(entityId: string): void {
    for (const key of [...this.entries.keys()]) {
      if (key.startsWith(`${entityId}::`)) {
        for (const e of this.entries.get(key)!) this.ids.delete(e.id)
        this.entries.delete(key)
      }
    }
  }

  lookup(entityId: string, stimulus: StimulusType): ReactionEntry[] {
    return this.entries.get(this.toKey(entityId, stimulus)) ?? []
  }

  choice(choiceId: string): ChoiceReactionDef | undefined {
    return this.choices.get(choiceId)
  }

  clear(): void {
    this.entries.clear()
    this.ids.clear()
    this.choices.clear()
  }

  private toKey(entityId: string, stimulus: StimulusType): RegistryKey {
    return `${entityId}::${stimulus}`
  }
}

function choicesIn(r: ReactionDef): ChoiceReactionDef[] {
  if (r.kind === 'choice') return [r]
  if (r.kind === 'sequence') return r.steps.flatMap(s => choicesIn(s.reaction))
  return []
}
