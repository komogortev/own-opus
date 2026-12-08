/** toy-assets: the station prop defs are valid Spec B data, palette-only, accent-free, readable against the band. */
import { Color, InstancedMesh, MeshBasicMaterial, Scene, type InstancedBufferAttribute } from 'three'
import { describe, expect, it } from 'vitest'
import { EntityWorld, createPalette, defaultBehaviours, defProblems, type ColliderBox, type EntityDef } from '@/entities'
import { ACCENT, PALETTE, paint, type PaletteSlot } from '@/render/palette'
import { PLACE_HAZE } from '@/render/haze'
import { PROP_LOOK, PROP_LOOK_T2 } from '@/render/propLook'
import { STATION_PROPS, archiveShelf, cargoStack, guardPost, viewingScope } from './stationProps'

const palette = createPalette({ slots: PALETTE })
const env = { palette, behaviours: defaultBehaviours(), signals: new Set<string>() }
const VARIANTS: EntityDef[] = [guardPost(), guardPost({ barrier: false }), archiveShelf(), archiveShelf({ bays: 2, levels: 5 }), viewingScope(), viewingScope({ tiltDeg: 35 }), cargoStack(), cargoStack({ tier: 2 })]

const luminance = (hex: number) => {
  const c = new Color(hex)
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b // linear
}

describe('station prop defs (toy-assets)', () => {
  it('every variant passes the Spec B def rules', () => {
    for (const d of VARIANTS) expect(defProblems(d, env), d.def).toEqual([])
  })

  it('colours come only from prop.* palette slots; none is the reserved accent slot or hue (P1, P2)', () => {
    for (const d of VARIANTS) {
      for (const p of d.parts) {
        expect(p.slot.startsWith('prop.'), `${d.def}/${p.name}`).toBe(true)
        expect(p.slot).not.toBe(ACCENT)
        expect(paint(p.slot as PaletteSlot), `${d.def}/${p.name}`).not.toBe(PALETTE[ACCENT])
      }
    }
  })

  it('primitives are hard-edged: boxes and 6/8-sided cylinders only (P4)', () => {
    for (const d of VARIANTS) for (const p of d.parts) expect(['box', 'cylinder:6', 'cylinder:8']).toContain(p.prim.kind === 'cylinder' ? `cylinder:${p.prim.segments}` : p.prim.kind)
  })

  it('each prop reads darker than the gallery band (P6): volume-weighted luminance of its opaque parts', () => {
    const band = luminance(paint('gallery.band'))
    for (const d of VARIANTS) {
      let sum = 0
      let vol = 0
      for (const p of d.parts) {
        if (p.shader === 'glass') continue
        const v = p.size[0] * p.size[1] * p.size[2]
        sum += luminance(paint(p.slot as PaletteSlot)) * v
        vol += v
      }
      expect(sum / vol, d.def).toBeLessThan(band * 0.5)
    }
  })

  it('is deterministic (same parameters, same data) and the parameters change the part count', () => {
    for (const { make } of STATION_PROPS) expect(make()).toEqual(make())
    expect(archiveShelf({ bays: 2, levels: 5 }).parts.length).not.toBe(archiveShelf().parts.length)
    expect(cargoStack({ tier: 2 }).parts.length).toBe(cargoStack().parts.length + 2)
    expect(guardPost().parts.length).toBe(guardPost({ barrier: false }).parts.length + 5)
  })

  const countsOf = (detail: boolean, look?: typeof PROP_LOOK) => {
    const scene = new Scene()
    const counts: Record<string, [number, number]> = {}
    STATION_PROPS.map((p) => p.make({ detail })).forEach((d, i) => {
      const w = new EntityWorld({ scene, palette, defs: [d], look })
      w.build([{ id: `t-${i}`, def: d.def, at: [0, 0, 0] }])
      counts[d.def] = [d.parts.length, w.stats().batches]
      w.dispose()
    })
    return counts
  }

  it('the gallery set: part counts and batches (= draw calls) as built by EntityWorld', () => {
    // toy-assets as shipped (detail off) — the known baseline
    expect(countsOf(false)).toEqual({
      'prop.guard-post': [16, 4],
      'prop.archive-shelf.3x4': [88, 1],
      'prop.viewing-scope': [11, 3],
      'prop.cargo-stack.2': [18, 1],
      'prop.dock-door': [25, 2], // O59: no micro-detail switch (one look); 2026-12-07 its leaves and their ports left (the sliding door `dock` runs in its gap)
    })
    // asset-quality: micro-detail adds parts, never a batch, with or without the prop look
    const detailed = {
      'prop.guard-post': [32, 4],
      'prop.archive-shelf.3x4': [130, 1],
      'prop.viewing-scope': [22, 3],
      'prop.cargo-stack.2': [29, 1],
      'prop.dock-door': [25, 2],
    }
    expect(countsOf(true)).toEqual(detailed)
    expect(countsOf(true, PROP_LOOK)).toEqual(detailed)
  })

  it('micro-detail never collides: each prop sends the same collider boxes with and without it', () => {
    const boxes = (d: EntityDef) => {
      const sent: ColliderBox[] = []
      const w = new EntityWorld({ scene: new Scene(), palette, defs: [d], colliders: { setGroup: (_k, b) => void sent.push(...(b ?? [])), commit: () => {} } })
      w.build([{ id: 'p', def: d.def, at: [0, 0, 0] }])
      w.dispose()
      return sent
    }
    for (const p of STATION_PROPS) expect(boxes(p.make({ detail: true })), p.info.def).toEqual(boxes(p.make({ detail: false })))
  })

  it('every place a prop is for has haze authored (P3): a palette slot, near < far', () => {
    for (const { info } of STATION_PROPS) {
      const h = PLACE_HAZE[info.place]
      expect(h.near).toBeLessThan(h.far)
      expect(palette.has(h.slot)).toBe(true)
    }
  })

  it('colliders: the guard post sends part cuboids, the glass and lamp do not collide, the arm stays open', () => {
    const sent: ColliderBox[] = []
    const w = new EntityWorld({ scene: new Scene(), palette, defs: [guardPost()], colliders: { setGroup: (_k, b) => void sent.push(...(b ?? [])), commit: () => {} } })
    w.build([{ id: 'post', def: 'prop.guard-post', at: [0, 0, 0] }])
    const colliding = guardPost().parts.filter((p) => p.collide !== false)
    expect(sent.length).toBe(colliding.length)
    expect(colliding.map((p) => p.name)).not.toContain('barrierArm')
  })

  it('EntityWorld with the look: toon boxes draw the chamfered box, glass keeps the plain box, batches unchanged', () => {
    const scene = new Scene()
    const w = new EntityWorld({ scene, palette, defs: [guardPost(), cargoStack()], look: PROP_LOOK })
    w.build([{ id: 'post', def: 'prop.guard-post', at: [0, 0, 0] }, { id: 'cargo', def: 'prop.cargo-stack.1', at: [4, 0, 0] }])
    const meshes = scene.children.filter((o): o is InstancedMesh => o instanceof InstancedMesh)
    const toonBoxes = meshes.filter((m) => m.name.includes('|box|toon'))
    const glass = meshes.filter((m) => m.name.includes('|box|glass'))
    expect(toonBoxes.length).toBe(2)
    for (const m of toonBoxes) expect(m.geometry.getAttribute('chamfer')).toBeDefined()
    expect(glass.length).toBe(1)
    expect(glass[0]!.geometry.getAttribute('chamfer')).toBeUndefined()
    expect(glass[0]!.material).toBeInstanceOf(MeshBasicMaterial)
    const plain = new EntityWorld({ scene: new Scene(), palette, defs: [guardPost(), cargoStack()] })
    plain.build([{ id: 'post', def: 'prop.guard-post', at: [0, 0, 0] }, { id: 'cargo', def: 'prop.cargo-stack.1', at: [4, 0, 0] }])
    expect(w.stats().batches).toBe(plain.stats().batches)
    w.dispose()
    plain.dispose()
  })

  it('EntityWorld with the T2 look: toon batches carry baked corner AO that survives growth and removal; glass none', () => {
    const scene = new Scene()
    const w = new EntityWorld({ scene, palette, defs: [cargoStack()], look: PROP_LOOK_T2 })
    // 3 stacks: the box batch grows past its first capacity (4) and is replaced
    // one set, so one batch per primitive (a set is the batching unit)
    w.build([0, 1, 2].map((i) => ({ id: `c${i}`, def: 'prop.cargo-stack.1', set: 'dock', at: [i * 3, 0, 0] as [number, number, number] })))
    const boxes = () => scene.children.find((o): o is InstancedMesh => o instanceof InstancedMesh && o.name.includes('|box|toon'))!
    const values = () => {
      const m = boxes()
      const lo = m.geometry.getAttribute('plAoLo') as InstancedBufferAttribute
      const hi = m.geometry.getAttribute('plAoHi') as InstancedBufferAttribute
      return Array.from({ length: m.count }, (_, i) => [...lo.array.slice(i * 4, i * 4 + 4), ...hi.array.slice(i * 4, i * 4 + 4)].join(','))
    }
    const perStack = values().length / 3
    expect(perStack).toBeGreaterThan(4)
    const v = values()
    // every stack bakes the same values (one def), and some corner is shut (the pallet on the floor)
    expect(v.slice(perStack, 2 * perStack)).toEqual(v.slice(0, perStack))
    expect(v.some((s) => s.split(',').some((x) => Number(x) < 1))).toBe(true)
    // removal swaps the last instance into the hole: the multiset of values stays one def's, twice
    w.despawn('c0')
    const after = values()
    expect(after.length).toBe(2 * perStack)
    expect([...after].sort()).toEqual([...v.slice(0, perStack), ...v.slice(0, perStack)].sort())
    for (const m of scene.children) if (m instanceof InstancedMesh && !m.name.includes('|toon')) expect(m.geometry.getAttribute('plAoLo')).toBeUndefined()
    w.dispose()
  })
})
