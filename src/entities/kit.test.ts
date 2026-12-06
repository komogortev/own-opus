/**
 * The shape kit (owner 2026-12-04: "yes, shape kit in entities"). House rule: each check also runs against a planted
 * defect that must make it fail (a smooth sphere for faceting; out-of-cell or malformed shapes for the def rules).
 */
import { Box3, InstancedMesh, Scene, SphereGeometry, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { createPalette, defaultBehaviours, defProblems, EntityWorld, isFaceted, kitGeometry, kitKey, kitProblems, type ColliderPort, type EntityDef, type KitPrimitive } from './index'

/** One of each kind, in the unit cell (what a prop def would write). */
const KIT: Record<KitPrimitive['kind'], KitPrimitive> = {
  lathe: { kind: 'lathe', sides: 7, profile: [[0, 0], [0.4, 0.05], [0.3, 0.6], [0.45, 1]] },
  ring: { kind: 'ring', sides: 9, inner: 0.25, outer: 0.5, lift: 0.1 },
  extrude: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.5, 0.4], [0, 1], [-0.5, 0.4]] },
  cap: { kind: 'cap', sides: 7, rings: 3, cover: Math.PI / 2 },
}

const palette = createPalette({ slots: { wood: 0x92400e, straw: 0xe6c98a } })
const port: ColliderPort = { setGroup: () => undefined, commit: () => undefined }
const env = { palette, behaviours: defaultBehaviours(), signals: new Set<string>() }
const lamp: EntityDef = {
  def: 'prop.kit-lamp',
  parts: [
    { name: 'stem', prim: KIT.lathe, at: [0, 0, 0], size: [0.3, 1.2, 0.3], slot: 'wood' },
    { name: 'shade', prim: KIT.cap, at: [0, 1.0, 0], size: [0.6, 0.6, 0.6], slot: 'straw' },
    { name: 'rim', prim: KIT.ring, at: [0, 1.25, 0], size: [0.7, 0.2, 0.7], slot: 'straw' },
    { name: 'sign', prim: KIT.extrude, at: [0.4, 0, 0], size: [0.3, 0.4, 0.05], slot: 'wood' },
  ],
  collider: { mode: 'bounds' },
  instancing: 'batch',
}

describe('shape kit (entities)', () => {
  it('KNOWN POSITIVE: a smooth sphere is not faceted; every kit kind builds faceted', () => {
    expect(isFaceted(new SphereGeometry(0.5, 12, 8).toNonIndexed())).toBe(false)
    for (const p of Object.values(KIT)) {
      const g = kitGeometry(p)
      expect(g.getAttribute('position').count).toBeGreaterThan(0)
      expect(isFaceted(g)).toBe(true)
      g.dispose()
    }
  })

  it('unit-cell kit shapes stay in the unit cell (bounds, colliders and AO assume it)', () => {
    for (const p of Object.values(KIT)) {
      const box = new Box3().setFromBufferAttribute(kitGeometry(p).getAttribute('position') as never)
      expect(box.min.x).toBeGreaterThanOrEqual(-0.5 - 1e-6)
      expect(box.max.x).toBeLessThanOrEqual(0.5 + 1e-6)
      expect(box.min.y).toBeGreaterThanOrEqual(-1e-6)
      expect(box.max.y).toBeLessThanOrEqual(1 + 1e-6)
    }
  })

  it('PLANTED first: malformed or out-of-cell shapes fail the def rules, naming the kind; the good ones pass', () => {
    const bad: [KitPrimitive, RegExp][] = [
      [{ kind: 'lathe', sides: 7, profile: [[0, 0], [0.9, 1]] }, /lathe: profile leaves the unit cell/],
      [{ kind: 'lathe', sides: 40, profile: [[0, 0], [0.4, 1]] }, /sides must be an integer 3–16/],
      [{ kind: 'lathe', sides: 7, profile: [[0, 0]] }, /needs at least 2 profile points/],
      [{ kind: 'ring', sides: 9, inner: 0.5, outer: 0.3 }, /ring: needs 0 ≤ inner < outer/],
      [{ kind: 'cap', sides: 7, rings: 0, cover: 1 }, /cap: rings/],
      [{ kind: 'cap', sides: 7, rings: 3, cover: 4 }, /cap: cover/],
      [{ kind: 'extrude', outline: [[0, 0], [0.5, 1]] }, /needs at least 3 outline points/],
      [{ kind: 'extrude', outline: [[-2, 0], [0.5, 0], [0, 1]] }, /extrude: outline leaves the unit cell/],
    ]
    for (const [p, why] of bad) {
      expect(kitProblems(p).join('; ')).toMatch(why)
      const def = { ...lamp, def: 'prop.bad', parts: [{ ...lamp.parts[0], prim: p }] }
      expect(defProblems(def, env).join('; ')).toMatch(why)
    }
    for (const p of Object.values(KIT)) expect(kitProblems(p)).toEqual([])
    expect(defProblems(lamp, env)).toEqual([])
  })

  it('props use it through an EntityDef: kit parts batch, share geometry per shape and get colliders', () => {
    const scene = new Scene()
    const w = new EntityWorld({ scene, palette, defs: [lamp], colliders: port })
    w.build([0, 1, 2].map((i) => ({ id: `kit-lamp#${i}`, def: 'prop.kit-lamp', set: 'kit', at: [i * 2, 0, 0] as [number, number, number] })))
    const meshes: InstancedMesh[] = []
    scene.traverse((o) => void ((o as InstancedMesh).isInstancedMesh && meshes.push(o as InstancedMesh)))
    expect(meshes).toHaveLength(4)
    expect(meshes.every((m) => m.count === 3)).toBe(true)
    expect(new Set(meshes.map((m) => m.geometry)).size).toBe(4)
    expect(w.stats().instances).toBe(12)
    const size = new Box3().setFromObject(scene).getSize(new Vector3())
    expect(size.y).toBeGreaterThan(1.2)
    w.dispose()
  })

  it('a key per shape: same data, same key; any change, another key', () => {
    expect(kitKey({ ...KIT.lathe })).toBe(kitKey(KIT.lathe))
    expect(kitKey({ ...KIT.lathe, sides: 8 } as KitPrimitive)).not.toBe(kitKey(KIT.lathe))
    expect(kitKey(KIT.ring)).not.toBe(kitKey({ kind: 'ring', sides: 9, inner: 0.25, outer: 0.5, lift: 0.2 }))
  })
})
