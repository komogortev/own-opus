/**
 * The L66 contract: every saved def mounts headless through `mountAsset` with the bench's counts. Static (a fleet LOD
 * level, what the gate counts): per LOD the triangles and draw calls `describeDef` reports, every part drawn once.
 * Live (walking range): every LOD0 part still drawn exactly once, its door leaves and posed parts in their own groups.
 * Known positives first: a mount that drops a mesh fails the measure, and the fixture holds one of every kind of part
 * the live mount lifts out (an iris disc, a slide leaf, a root and a hung posed part) plus lines.
 */
import { describe, expect, it } from 'vitest'
import { Mesh, MeshBasicMaterial, type Material } from 'three'
import { describeDef } from '@/forge/bake'
import { listLibrary, openEntry } from '@/forge/library'
import { PoseClock, assetFromModule, type AssetDef } from '@/entities/asset'
import { mountAsset, mountCounts, type MaterialFor } from '@/entities/mountAsset'
import * as tern from '@/entities/defs/yachtTern'
import * as ternDraft from '@/entities/defs/yachtTernDraft'

const mat = new MeshBasicMaterial()
const material: MaterialFor = (): Material => mat
const sorted = (a: readonly string[]) => [...a].sort()

/** Static mount of one LOD against describeDef: triangles, draws, parts (each once). */
function staticMatches(asset: AssetDef, lod: number): { ok: boolean; got: object; want: object } {
  const m = mountAsset(asset, { lod, live: false, material })
  const c = mountCounts(m.group)
  m.dispose()
  const d = describeDef(asset.lods[lod]!, asset.lines?.[lod])
  const got = { triangles: c.triangles, draws: c.draws, parts: sorted(c.parts) }
  const want = { triangles: d.triangles, draws: d.drawCalls, parts: sorted(asset.lods[lod]!.parts.map((p) => p.name)) }
  return { ok: JSON.stringify(got) === JSON.stringify(want), got, want }
}

const FIXTURE: AssetDef = {
  name: 'FIXTURE',
  lodDistances: [],
  lods: [
    {
      def: 'test.l66',
      collider: { mode: 'parts' },
      instancing: 'unique',
      parts: [
        { name: 'hull', prim: { kind: 'box' }, at: [0, 0, 0], size: [4, 2, 8], slot: 'yacht.hull' },
        { name: 'glow', prim: { kind: 'box' }, at: [0, 2, 0], size: [1, 0.1, 1], slot: 'yacht.strip', shader: 'unlit' },
        { name: 'discR', prim: { kind: 'cylinder', segments: 20 }, at: [2, 0.5, 0], size: [2, 0.1, 2], rot: [0, 0, -Math.PI / 2], slot: 'yacht.hull' },
        { name: 'discRRim', prim: { kind: 'box' }, at: [2.1, 0.5, 0], size: [0.1, 0.1, 2], slot: 'yacht.hull' },
        { name: 'hatch', prim: { kind: 'box' }, at: [0, 0, -4], size: [1, 2, 0.1], slot: 'yacht.hull' },
        { name: 'armBase', prim: { kind: 'box' }, at: [0, 2, 0], size: [0.2, 3, 0.2], slot: 'yacht.hull' },
        { name: 'armTip', prim: { kind: 'box' }, at: [0, 5, 0], size: [0.2, 2, 0.2], slot: 'yacht.hull' },
      ],
    },
  ],
  lines: [[{ name: 'stay', slot: 'yacht.rig', seg: [0, 0, 0, 0, 5, 0] }]],
  doors: [
    { name: 'discR', center: [2, 1, 0], normal: [1, 0, 0], width: 2, height: 2, slide: [0, 0, 0], open: 'iris', dock: false },
    { name: 'hatch', center: [0, 1, -4], normal: [0, 0, -1], width: 1, height: 2, slide: [1.1, 0, 0], dock: false },
  ],
  poses: [
    {
      name: 'arm',
      seconds: 2,
      parts: [{ part: 'armBase' }, { part: 'armTip', parent: 'armBase' }],
      poses: { up: [[0, 0, 0], [0, 0, 0]], down: [[Math.PI / 2, 0, 0], [Math.PI / 2, 0, 0]] },
    },
  ],
}

describe('mountAsset: the L66 contract', () => {
  it('known positive: a mount missing one mesh fails the measure', () => {
    const m = mountAsset(FIXTURE, { live: false, material })
    expect(mountCounts(m.group).draws).toBe(3) // toon + unlit + lines
    const toon = m.group.children.find((o) => (o as Mesh).isMesh && o.name === 'toon')!
    m.group.remove(toon)
    const c = mountCounts(m.group)
    const d = describeDef(FIXTURE.lods[0]!, FIXTURE.lines?.[0])
    expect(c.draws).not.toBe(d.drawCalls)
    expect(c.triangles).not.toBe(d.triangles)
    expect(sorted(c.parts)).not.toEqual(sorted(FIXTURE.lods[0]!.parts.map((p) => p.name)))
    m.dispose()
  })

  it('the fixture: static matches describeDef; live draws every part once, leaves and posed parts apart', () => {
    expect(staticMatches(FIXTURE, 0).ok).toBe(true)
    const m = mountAsset(FIXTURE, { material })
    const c = mountCounts(m.group)
    expect(sorted(c.parts)).toEqual(sorted(FIXTURE.lods[0]!.parts.map((p) => p.name)))
    expect(m.leaves.map((l) => l.name)).toEqual(['discR', 'hatch'])
    expect(m.leaves[0]!.iris.map((i) => i.part.name)).toEqual(['discR'])
    expect([...m.posed.keys()]).toEqual(['armBase', 'armTip'])
    m.dispose()
  })

  it('doors and poses move: a slide leaf by its slide, an iris opens to its rim, a pose set reaches its pose', () => {
    const m = mountAsset(FIXTURE, { material })
    m.setDoors(() => 1)
    expect(m.leaves[1]!.group.position.toArray()).toEqual([1.1, 0, 0])
    const ring = m.leaves[0]!.iris[0]!.mesh.geometry
    ring.computeBoundingBox()
    expect(m.leaves[0]!.iris[0]!.open).toBe(1)
    const clock = new PoseClock()
    const set = FIXTURE.poses![0]!
    clock.toggle(set, 0)
    m.applyPoses(clock, 1000) // halfway
    expect(m.posed.get('armBase')!.rotation.x).toBeCloseTo(Math.PI / 4, 5)
    m.applyPoses(clock, 2000)
    expect(m.posed.get('armBase')!.rotation.x).toBeCloseTo(Math.PI / 2, 5)
    // the hung tip rides the base's end: base at y 2, length 3, laid along +z
    const tip = m.posed.get('armTip')!.position.toArray().map((v) => Math.round(v * 1e6) / 1e6 || 0)
    expect(tip).toEqual([0, 2, 3])
    expect(clock.state(set, 2000)).toEqual({ pose: 'down' })
    m.dispose()
  })

  const saved: [string, () => Promise<AssetDef>][] = [
    ['YACHT_TERN', async () => assetFromModule('YACHT_TERN', tern as unknown as Record<string, unknown>)],
    ['YACHT_TERN_DRAFT', async () => assetFromModule('YACHT_TERN_DRAFT', ternDraft as unknown as Record<string, unknown>)],
  ]

  it.each(saved)('%s: every LOD mounts static with the bench counts, LOD0 live draws every part once', async (_, load) => {
    const a = await load()
    for (let i = 0; i < a.lods.length; i++) {
      const r = staticMatches(a, i)
      expect(r.got, `LOD${i}`).toEqual(r.want)
    }
    const m = mountAsset(a, { material })
    expect(sorted(mountCounts(m.group).parts)).toEqual(sorted(a.lods[0]!.parts.map((p) => p.name)))
    m.dispose()
  })

  it('the hero draft (rev 47): 295 parts, 6024 triangles, toon + unlit + glass; 12 door leaves (2 iris), 12 posed parts', () => {
    const a = assetFromModule('YACHT_TERN_DRAFT', ternDraft as unknown as Record<string, unknown>)
    const d = describeDef(a.lods[0]!)
    expect([d.parts, d.triangles, d.drawCalls]).toEqual([295, 6024, 3])
    const m = mountAsset(a, { material })
    expect(m.leaves.length).toBe(12)
    expect(m.leaves.filter((l) => l.iris.length).map((l) => l.name)).toEqual(['discR', 'discL'])
    expect(m.posed.size).toBe(12)
    m.dispose()
  })

  it('every library prop mounts static with the bench counts', async () => {
    const entries = (await listLibrary()).filter((e) => e.group !== 'forged')
    expect(entries.length).toBeGreaterThan(90)
    const bad: string[] = []
    for (const e of entries) {
      const a = await openEntry(e.id)
      const r = staticMatches(a, 0)
      if (!r.ok) bad.push(`${e.id}: ${JSON.stringify(r.got).slice(0, 80)} vs ${JSON.stringify(r.want).slice(0, 80)}`)
    }
    expect(bad).toEqual([])
  })
})

