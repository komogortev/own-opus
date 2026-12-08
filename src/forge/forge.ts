/**
 * Forge F0 (2026-12-06): the sculpting state a Claude session drives through `window.__forge` (dev bench `/forge`).
 * Headless: it holds a `ForgeAsset` (LOD defs + hand-over distances), edits one LOD at a time, keeps an undo stack of
 * whole snapshots, and answers `describe()` / `gate()` from the bake. The bench (`bench.ts`) listens and redraws.
 */
import type { PoseSet } from '@/entities/pose'
import { cutPart, type CutRect } from './cut'
import type { EntityDef, Part, ShaderVariant, Vec3 } from '@/entities/types'
import { describeDef, type DefDescription } from './bake'
import { gateChecks, type FleetMeasure, type GateCheck } from './gate'
import { assetSource, FAMILIES, lineProblems, type Cue, type Door, type Seat, type ForgeAsset, type Hook, type LineSet, type YachtFamily } from './source'

export interface AssetDescription {
  name: string
  family: YachtFamily | null
  lodDistances: number[]
  hooks: Hook[]
  doors: Door[]
  cues: Cue[]
  poses: PoseSet[]
  seats: Seat[]
  lods: DefDescription[]
}

const UNDO_DEPTH = 200

export class Forge {
  private asset: ForgeAsset = { name: 'UNTITLED', lods: [{ def: 'forge.untitled', parts: [], collider: { mode: 'none' }, instancing: 'unique' }], lodDistances: [] }
  private undoStack: ForgeAsset[] = []
  private current = 0
  private listeners = new Set<() => void>()
  /** The asset as last loaded from a file or saved, as JSON; null = never (a sketch or a WIP). */
  private clean: string | null = null
  /** The last measured fleet (the bench sets it); the gate reads it. */
  fleet: FleetMeasure | null = null

  onChange(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private changed(): void {
    for (const fn of this.listeners) fn()
  }

  /** Snapshot for undo, apply, notify. */
  private edit(fn: (a: ForgeAsset) => void): this {
    const before = structuredClone(this.asset)
    const next = structuredClone(this.asset)
    fn(next)
    this.undoStack.push(before)
    if (this.undoStack.length > UNDO_DEPTH) this.undoStack.shift()
    this.asset = next
    this.fleet = null
    this.changed()
    return this
  }

  private def(a: ForgeAsset = this.asset): EntityDef {
    const d = a.lods[this.current]
    if (!d) throw new Error(`forge: no LOD ${this.current} (asset has ${a.lods.length})`)
    return d
  }

  private part(name: string, a: ForgeAsset): Part {
    const p = this.def(a).parts.find((q) => q.name === name)
    if (!p) throw new Error(`forge: no part '${name}' in LOD ${this.current} (${this.def(a).parts.map((q) => q.name).join(', ')})`)
    return p
  }

  /** Edits not in a saved file: the asset differs from what was last loaded clean or saved (owner L12). */
  dirty(): boolean {
    return this.clean !== JSON.stringify(this.asset)
  }

  /** Mark the current asset as what is on disk (after `save()`). */
  markClean(): void {
    this.clean = JSON.stringify(this.asset)
  }

  /**
   * Start from a def, a list of LOD defs, or a whole asset. Clears undo. `clean: true` (a file from the library)
   * makes it the saved baseline; anything else counts as unsaved work.
   */
  load(src: EntityDef | EntityDef[] | ForgeAsset, name?: string, o: { clean?: boolean } = {}): this {
    const a: ForgeAsset = Array.isArray(src)
      ? { name: name ?? 'UNTITLED', lods: src, lodDistances: [] }
      : 'lods' in src
        ? src
        : { name: name ?? 'UNTITLED', lods: [src], lodDistances: [] }
    this.asset = structuredClone(a)
    if (name) this.asset.name = name
    this.undoStack = []
    this.current = 0
    this.fleet = null
    this.clean = o.clean ? JSON.stringify(this.asset) : null
    this.changed()
    return this
  }

  /** The LOD being edited. `lod(i)` selects it; a new index past the end copies the last LOD (with `def` + '.lod<i>'). */
  lod(i?: number): number {
    if (i === undefined) return this.current
    if (!(Number.isInteger(i) && i >= 0 && i <= this.asset.lods.length)) throw new Error(`forge: LOD ${i} out of range 0–${this.asset.lods.length}`)
    if (i === this.asset.lods.length) {
      this.edit((a) => {
        const base = a.lods[0]!.def
        a.lods.push({ ...structuredClone(a.lods[i - 1]!), def: `${base}.lod${i}` })
        if (a.lines) a.lines[i] = structuredClone(a.lines[i - 1] ?? [])
      })
    }
    this.current = i
    this.changed()
    return i
  }

  setName(name: string): this {
    return this.edit((a) => void (a.name = name))
  }

  setLodDistances(d: number[]): this {
    return this.edit((a) => void (a.lodDistances = [...d]))
  }

  /** Set fields of the edited LOD's def (def name, note, collider, instancing). Not parts. */
  setDef(fields: Partial<Omit<EntityDef, 'parts'>>): this {
    return this.edit((a) => Object.assign(this.def(a), structuredClone(fields)))
  }

  add(parts: Part | Part[]): this {
    const list = Array.isArray(parts) ? parts : [parts]
    return this.edit((a) => {
      const d = this.def(a)
      for (const p of list) {
        if (d.parts.some((q) => q.name === p.name)) throw new Error(`forge: part '${p.name}' exists`)
        d.parts.push(structuredClone(p))
      }
    })
  }

  /** Replace every part of the edited LOD. */
  setParts(parts: Part[]): this {
    return this.edit((a) => void (this.def(a).parts = structuredClone(parts)))
  }

  move(name: string, at: Vec3): this {
    return this.edit((a) => void (this.part(name, a).at = [...at]))
  }

  nudge(name: string, by: Vec3): this {
    return this.edit((a) => {
      const p = this.part(name, a)
      p.at = [p.at[0] + by[0], p.at[1] + by[1], p.at[2] + by[2]]
    })
  }

  scale(name: string, size: Vec3): this {
    return this.edit((a) => void (this.part(name, a).size = [...size]))
  }

  rotate(name: string, rot: Vec3): this {
    return this.edit((a) => void (this.part(name, a).rot = [...rot]))
  }

  /** The yacht family (disc / square / heliogyro), or null for none. */
  setFamily(family: YachtFamily | null): this {
    if (family !== null && !FAMILIES.includes(family)) throw new Error(`forge: family '${family}' (known: ${FAMILIES.join(', ')})`)
    return this.edit((a) => {
      if (family) a.family = family
      else delete a.family
    })
  }

  /** Add or replace a line set on the edited LOD (`seg`: flat x, y, z pairs, 6 numbers a segment). */
  setLines(set: LineSet): this {
    const p = lineProblems(set)
    if (p.length) throw new Error(`forge: ${p.join('; ')}`)
    return this.edit((a) => {
      const all = (a.lines ??= a.lods.map(() => []))
      while (all.length < a.lods.length) all.push([])
      const lod = all[this.current]!
      const i = lod.findIndex((l) => l.name === set.name)
      if (i >= 0) lod[i] = structuredClone(set)
      else lod.push(structuredClone(set))
    })
  }

  removeLines(name: string): this {
    return this.edit((a) => {
      const lod = a.lines?.[this.current]
      if (!lod?.some((l) => l.name === name)) throw new Error(`forge: no line set '${name}' in LOD ${this.current}`)
      a.lines![this.current] = lod.filter((l) => l.name !== name)
    })
  }

  /** Cut a rectangular opening through a box or extrude part (`cut.ts`); the part becomes up to four pieces in its place. */
  cut(name: string, rect: CutRect): this {
    return this.edit((a) => {
      const p = this.part(name, a)
      const pieces = cutPart(p, rect)
      const d = this.def(a)
      const clash = pieces.find((q) => d.parts.some((o) => o.name === q.name))
      if (clash) throw new Error(`forge: part '${clash.name}' exists (cut '${name}' once, or rename first)`)
      d.parts.splice(d.parts.indexOf(p), 1, ...pieces)
    })
  }

  remove(name: string): this {
    return this.edit((a) => {
      this.part(name, a)
      const d = this.def(a)
      d.parts = d.parts.filter((p) => p.name !== name)
    })
  }

  /** A part's slot, shader or opacity (opacity only with 'glass'; another shader drops it). */
  set(name: string, o: { slot?: string; shader?: ShaderVariant; opacity?: number }): this {
    return this.edit((a) => {
      const p = this.part(name, a)
      if (o.slot !== undefined) p.slot = o.slot
      if (o.shader !== undefined) {
        if (o.shader === 'toon') delete p.shader
        else p.shader = o.shader
        if (o.shader !== 'glass') delete p.opacity
      }
      if (o.opacity !== undefined) p.opacity = o.opacity
    })
  }

  undo(): boolean {
    const prev = this.undoStack.pop()
    if (!prev) return false
    this.asset = prev
    this.current = Math.min(this.current, prev.lods.length - 1)
    this.fleet = null
    this.changed()
    return true
  }

  get undoDepth(): number {
    return this.undoStack.length
  }

  /** A copy of the asset. */
  get(): ForgeAsset {
    return structuredClone(this.asset)
  }

  describe(): AssetDescription {
    const a = this.asset
    return { name: a.name, family: a.family ?? null, lodDistances: [...a.lodDistances], hooks: structuredClone(a.hooks ?? []), doors: structuredClone(a.doors ?? []), cues: structuredClone(a.cues ?? []), poses: structuredClone(a.poses ?? []), seats: structuredClone(a.seats ?? []), lods: a.lods.map((d, i) => describeDef(d, a.lines?.[i])) }
  }

  gate(): { proposal: true; pass: boolean; checks: GateCheck[] } {
    const checks = gateChecks(this.asset, this.fleet)
    return { proposal: true, pass: checks.every((c) => c.pass), checks }
  }

  source(header?: string): string {
    return assetSource(this.asset, header)
  }
}
