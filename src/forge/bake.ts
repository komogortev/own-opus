/**
 * Forge F0 (2026-12-06): the bake's measure (the bake itself is `src/entities/mountAsset.ts` since L66). One `EntityDef` becomes one merged, faceted geometry per material group, a group
 * being (shader, opacity); each part's palette slot rides along as vertex colour, so slots cost no draw calls (the gate,
 * `gate.ts`, counts groups plus one for an LOD's lines). Headless
 * (no WebGL): `describe()` and the round-trip test run on it in vitest, the bench (`bench.ts`) draws what it returns.
 * Geometry comes from the entity world's own builders (`makeGeometry`, `partLocal`), so a part means here what it
 * means in a scene.
 */
import { Box3, Vector3 } from 'three'
import { triangleCount } from '@/entities/kit'
import type { EntityDef, ShaderVariant } from '@/entities/types'
import { bake, bakeLines, partGeometry } from '@/entities/mountAsset'
import type { LineSet } from './source'

// The bake moved to the bridge's adapter (L66, `src/entities/mountAsset.ts`): the bench and the game draw through it.
export { bake, bakeLines, groupKey, partGeometry, slotColor, type BakeGroup } from '@/entities/mountAsset'

/** Every coordinate, weighted by its place (a swap changes it too), rounded to mm. */
const lineChecksum = (lines: readonly LineSet[] | undefined): number =>
  Math.round((lines ?? []).reduce((s, l, k) => s + l.seg.reduce((t, v, i) => t + v * ((i % 7) + 1 + k), 0), 0) * 1000) / 1000 || 0

const r3 = (n: number) => Math.round(n * 1000) / 1000 || 0
const v3 = (v: Vector3): [number, number, number] => [r3(v.x), r3(v.y), r3(v.z)]

export interface PartInfo {
  name: string
  kind: string
  slot: string
  shader: ShaderVariant
  triangles: number
}

export interface DefDescription {
  def: string
  parts: number
  triangles: number
  /** One per (shader, opacity) group, plus one when the LOD has lines. */
  drawCalls: number
  groups: { key: string; slots: string[]; parts: number; triangles: number }[]
  /** The LOD's line sets: how many, segments in all, slots used, and a position checksum (a moved end changes it). */
  lines: { sets: number; segments: number; slots: string[]; checksum: number }
  /** Def-space, m, rounded to mm. */
  bounds: { min: [number, number, number]; max: [number, number, number]; size: [number, number, number] }
  partList: PartInfo[]
}

/** What the def (and its LOD's lines) is, measured on its baked geometry (triangles after faceting drops zero-area ones). */
export function describeDef(def: EntityDef, lines?: readonly LineSet[]): DefDescription {
  const partList: PartInfo[] = def.parts.map((p) => {
    const g = partGeometry(p)
    const triangles = triangleCount(g)
    g.dispose()
    return { name: p.name, kind: p.prim.kind, slot: p.slot, shader: p.shader ?? 'toon', triangles }
  })
  const groups = bake(def)
  const box = new Box3()
  for (const g of groups) box.union(g.geometry.boundingBox!)
  const lg = bakeLines(lines)
  if (lg) box.union(lg.boundingBox!)
  const segments = lg ? lg.getAttribute('position').count / 2 : 0
  lg?.dispose()
  const out: DefDescription = {
    def: def.def,
    parts: def.parts.length,
    triangles: partList.reduce((s, p) => s + p.triangles, 0),
    drawCalls: groups.length + (segments ? 1 : 0),
    groups: groups.map((g) => ({ key: g.key, slots: g.slots, parts: g.parts.length, triangles: triangleCount(g.geometry) })),
    lines: { sets: lines?.length ?? 0, segments, slots: [...new Set((lines ?? []).map((l) => l.slot))], checksum: lineChecksum(lines) },
    bounds: { min: v3(box.min), max: v3(box.max), size: v3(box.getSize(new Vector3())) },
    partList,
  }
  for (const g of groups) g.geometry.dispose()
  return out
}
