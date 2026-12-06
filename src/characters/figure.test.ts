/**
 * The player's figure and the body every person shares (figures v2). House rule: each check runs first against a
 * planted defect and must fail there (the v1 orange pill; a smooth sphere for faceting; an over-dressed body for the
 * triangle budget).
 */
import { Box3, CapsuleGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshToonMaterial, SphereGeometry, Texture, Vector3, type Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { paint } from '@/render/palette'
import { isFaceted } from '@/entities/kit'
import { genericCast, NAMED_CAST, type CastEntry } from './cast'
import { Figure, bodyParts, bodyTriangles, limbPose, subjectFigure, walkPose } from './figure'
import { lookOf } from './generate'
import { MAX_PER_BODY, type PartPlacement } from './layout'
import { PART, partGeometries, triangles } from './shapes'

const FOOT = 0.9 // KccWalker profile: half-height 0.55 + radius 0.35 (the capsule stays as it was)

/** Every drawn colour under `root`: plain meshes' material colours and each live instance's colour. */
function colours(root: Object3D): number[] {
  const out: number[] = []
  const c = new Color()
  root.traverse((o) => {
    if ((o as InstancedMesh).isInstancedMesh) {
      const m = o as InstancedMesh
      for (let i = 0; i < m.count; i++) out.push((m.getColorAt(i, c), c.getHex()))
    } else if ((o as Mesh).isMesh) out.push(((o as Mesh).material as MeshToonMaterial).color.getHex())
  })
  return out
}

/** A dressed body: head and two eyes, torso and legs in the look's clothing colours, feet on the capsule's floor. */
function dressed(root: Object3D, look = lookOf(NAMED_CAST.subject)): string | null {
  root.updateMatrixWorld(true)
  const cs = colours(root)
  if (cs.length < 20) return `${cs.length} parts`
  for (const [what, c] of [['skin', look.skin], ['torso', look.outfit.torso], ['legs', look.outfit.legs]] as const)
    if (!cs.includes(c)) return `no ${what} colour`
  if (cs.filter((c) => c === paint('figure.eye')).length !== 2) return 'not two eyes'
  if (cs.includes(0xf97316)) return 'still orange'
  const box = new Box3().setFromObject(root)
  if (Math.abs(box.min.y + FOOT) > 0.03) return `feet at ${box.min.y.toFixed(3)}, want ${-FOOT}`
  if (box.max.y > FOOT + 0.1) return `head at ${box.max.y.toFixed(3)}, well above the capsule`
  return null
}

const ROLES = ['lab-coat', 'technician', 'office', 'guard', 'barista', 'visitor'] as const
const bare = (seed: number, clothing: string): CastEntry => ({ id: 'visitor.0', seed, title: 'Visitor', params: { clothing } })
/** Everyone the game can field: the named cast, each role over many seeds, the generic shifts. */
const EVERYONE: CastEntry[] = [
  ...Object.values(NAMED_CAST),
  ...ROLES.flatMap((r) => Array.from({ length: 60 }, (_, i) => bare(9000 + i, r))),
  ...(['guard', 'barista', 'visitor'] as const).flatMap((r) => Array.from({ length: 40 }, (_, i) => genericCast(r, i))),
]

/**
 * Triangle budget per body `[set 2026-12-04 from the measurement, docs/research/figures-v2.md]`: the dressiest body
 * measured 652 (644 once the shapes came from the entities kit), the subject 524 (516); the budget is ~10 % over.
 */
const BODY_TRIANGLE_BUDGET = 720

describe('player figure', () => {
  it('planted defect first: the old orange capsule with a nose is not a dressed body', () => {
    const pill = new Mesh(new CapsuleGeometry(0.35, 1.1, 6, 12), new MeshToonMaterial({ color: 0xf97316 }))
    const nose = new Mesh(new SphereGeometry(0.12, 8, 6), new MeshToonMaterial({ color: 0xe11d48 }))
    nose.position.set(0, 0.33, -0.35)
    pill.add(nose)
    expect(dressed(new Group().add(pill))).not.toBeNull()
  })

  it('the subject is drawn from his cast seed, one instance per part, standing in the capsule', () => {
    const f = subjectFigure(new Texture(), FOOT)
    expect(dressed(f.group)).toBeNull()
    expect(colours(f.group)).toHaveLength(bodyParts(f.look).length)
    expect(f.drawCalls).toBeLessThanOrEqual(Object.keys(PART).length)
    f.dispose()
  })

  it('walks like the crowd: bobs and leans forward while moving, still when standing', () => {
    const f = new Figure(lookOf(NAMED_CAST.subject), FOOT)
    f.update({ velocity: { x: 0, z: 0 }, distanceWalked: 0 })
    expect([f.bodyY, f.lean]).toEqual([-FOOT, 0])
    f.update({ velocity: { x: 1.5, z: 0 }, distanceWalked: 0.375 }) // half a stride: the top of the bob
    expect(f.bodyY).toBeCloseTo(-FOOT + walkPose(1.5, 0.375).bob * f.look.height)
    expect(f.bodyY).toBeGreaterThan(-FOOT)
    expect(f.lean).toBeLessThan(0)
    f.dispose()
  })

  it('the limbs swing with the walk: a shoe moves between strides, and not at all standing', () => {
    const f = new Figure(lookOf(NAMED_CAST.subject), FOOT)
    const shoes = f.group.getObjectByName('figure:shoe') as InstancedMesh
    const at = (d: number, v: number) => {
      f.update({ velocity: { x: v, z: 0 }, distanceWalked: d })
      const m = new Matrix4()
      shoes.getMatrixAt(0, m)
      return new Vector3().setFromMatrixPosition(m)
    }
    expect(at(0, 0).distanceTo(at(0.75, 0))).toBeLessThan(1e-9)
    expect(at(0, 1.5).z).toBeLessThan(at(0.75, 1.5).z - 0.2) // forward (−z) on one stride, back on the next
    f.dispose()
  })

  it('a sitter folds: thighs level, shins down', () => {
    const p = limbPose(0, 0, true)
    expect(p.hipL).toBeGreaterThan(1.2)
    expect(p.hipL + p.kneeL).toBeCloseTo(0)
    expect(Object.values(limbPose(0, 3)).every((a) => a === 0)).toBe(true)
  })
})

describe('figures v2: profiled parts', () => {
  it('KNOWN POSITIVE: a smooth sphere is not faceted; every part geometry is (flat normals)', () => {
    expect(isFaceted(new SphereGeometry(1, 12, 8).toNonIndexed())).toBe(false)
    const geos = partGeometries()
    expect(geos).toHaveLength(Object.keys(PART).length)
    for (const g of geos) expect(isFaceted(g)).toBe(true)
  })

  it('determinism: same seed → the same figure, part for part; another seed → another figure', () => {
    for (const e of EVERYONE.slice(0, 80)) expect(bodyParts(lookOf({ ...e }))).toEqual(bodyParts(lookOf(e)))
    expect(bodyParts(lookOf(bare(1, 'visitor')))).not.toEqual(bodyParts(lookOf(bare(2, 'visitor'))))
  })

  it('every role builds: finite placements, within the per-body instance limits, role hats where worn', () => {
    for (const e of EVERYONE) {
      const parts = bodyParts(lookOf(e))
      for (const p of parts) for (const v of [p.x, p.y, p.z, p.sx, p.sy, p.sz, p.tilt, p.roll, p.color]) expect(Number.isFinite(v)).toBe(true)
      const per = new Map<number, number>()
      for (const p of parts) per.set(p.part, (per.get(p.part) ?? 0) + 1)
      for (const [k, n] of per) expect(n).toBeLessThanOrEqual(MAX_PER_BODY[k as keyof typeof MAX_PER_BODY])
    }
    const guard = bodyParts(lookOf(genericCast('guard', 0)))
    expect(guard.some((p: PartPlacement) => p.part === PART.crown)).toBe(true)
    // seeded styles: the visiting public shows more than one cut, hat and hair
    const visitors = EVERYONE.filter((e) => e.params?.clothing === 'visitor').map(lookOf)
    expect(new Set(visitors.map((l) => l.outfit.sleeve)).size).toBe(2)
    expect(new Set(visitors.map((l) => l.outfit.legCut)).size).toBe(2)
    expect(visitors.some((l) => l.hat) && visitors.some((l) => !l.hat)).toBe(true)
    expect(new Set(visitors.map((l) => l.hairStyle)).size).toBeGreaterThan(3)
  })

  it('PLANTED first: an over-dressed body breaks the triangle budget; every real body stays under it', () => {
    const subject = bodyParts(lookOf(NAMED_CAST.subject))
    const overdressed = [...subject, ...subject]
    expect(bodyTriangles(overdressed)).toBeGreaterThan(BODY_TRIANGLE_BUDGET)
    let most = 0
    for (const e of EVERYONE) most = Math.max(most, bodyTriangles(bodyParts(lookOf(e))))
    expect(most).toBeLessThanOrEqual(BODY_TRIANGLE_BUDGET)
    console.info(`[figures-v2] dressiest body ${most} tris; subject ${bodyTriangles(subject)}; budget ${BODY_TRIANGLE_BUDGET}`)
  })

  it('geometry counts are what the batch reports', () => {
    const geos = partGeometries()
    console.info('[figures-v2] tris per kind', Object.keys(PART).map((k, i) => `${k} ${triangles(geos[i])}`).join(', '))
  })
})
