/**
 * The bridge's one adapter (Forge L66): an asset (`asset.ts`) as three objects, for the bench and the game alike.
 *
 * - **The bake** (Forge F0): one LOD becomes one merged, faceted geometry per material group, a group being
 *   (shader, opacity); each part's palette slot rides along as vertex colour, so slots cost no draw calls. An LOD's
 *   line sets are one more draw (`LineSegments`). Headless (no WebGL), so the contract test runs it in vitest.
 * - **The live mount**: door leaves and posed parts leave the static bake, each into its own group, so a leaf slides
 *   or opens as an iris (owner L31) by its door's open fraction and a posed part turns by its pose set (L69b/L72).
 *
 * Geometry comes from the entity world's own builders (`makeGeometry`, `partLocal`), so a part means here what it
 * means in a scene. Materials are the caller's (`MaterialFor`): the bench passes its own (x-ray), the game
 * `assetMaterials()`. The mount owns its geometries; `dispose()` frees them.
 */
import {
  Box3,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  RingGeometry,
  Vector3,
  type Material,
  type Object3D,
  type Texture,
} from 'three'
import { facet, triangleCount } from './kit'
import { makeGeometry, partLocal } from './world'
import type { EntityDef, Part, ShaderVariant } from './types'
import type { AssetDef, LineSet } from './asset'
import { pose, type PoseSet } from './pose'
import type { PoseClock } from './asset'
import { PALETTE } from '@/render/palette'

// ─── the bake ───────────────────────────────────────────────────────────────────────────────────────────────────

export interface BakeGroup {
  /** The shader, or `glass|${opacity}`. */
  key: string
  shader: ShaderVariant
  opacity?: number
  /** The palette slots merged into it, in order of first use. */
  slots: string[]
  parts: string[]
  /** position, normal (faceted) and color (the part's slot, linear). */
  geometry: BufferGeometry
}

export const groupKey = (p: Part): string => {
  const shader = p.shader ?? 'toon'
  return shader === 'glass' ? `glass|${p.opacity}` : shader
}

/** A slot's colour as vertex colour (linear working space). An unknown slot bakes in the figure's orange; the gate reports it. */
export function slotColor(slot: string): Color {
  return new Color((PALETTE as Record<string, number>)[slot] ?? PALETTE['forge.figure'])
}

/**
 * One mount's coat of paint (owner 2026-12-08: "also can we paint instance? say purple" → "instance of tern I meant,
 * outside hull"): on the parts `parts` picks, the faces that look out from the hull, away from its long axis (the
 * def's z axis through y `axisY`, between `z0` and `z1`), take `colour`. Their inward faces, and every other part,
 * keep the palette's; the def and every other mount are untouched.
 */
export interface Paint {
  colour: number
  parts: (p: Part) => boolean
  axisY: number
  z0: number
  z1: number
}

const _a = new Vector3()
const _b = new Vector3()
const _n = new Vector3()
const _c = new Vector3()

/** Does the triangle (a, b, c) face out from the coat's axis? */
function facesOut(paint: Paint, a: Vector3, b: Vector3, c: Vector3): boolean {
  _n.subVectors(b, a).cross(_b.subVectors(c, a))
  _c.copy(a).add(b).add(c).divideScalar(3)
  _a.set(0, paint.axisY, Math.min(paint.z1, Math.max(paint.z0, _c.z)))
  return _n.dot(_c.sub(_a)) > 0
}

/** One part's faceted geometry in def space (a fresh one: the caller disposes it). */
export function partGeometry(p: Part): BufferGeometry {
  const g = makeGeometry(p.prim)
  const flat = g.index ? g.toNonIndexed() : g
  if (flat !== g) g.dispose()
  flat.deleteAttribute('uv')
  flat.deleteAttribute('normal')
  flat.applyMatrix4(partLocal(p))
  return facet(flat)
}

/** The def as merged groups, in part order of first use. Each group's geometry is faceted (flat normals, P4). */
export function bake(def: EntityDef, paint?: Paint): BakeGroup[] {
  const groups = new Map<string, { g: Omit<BakeGroup, 'geometry'>; pos: number[]; col: number[] }>()
  for (const p of def.parts) {
    const key = groupKey(p)
    let e = groups.get(key)
    if (!e) {
      const shader = p.shader ?? 'toon'
      e = { g: { key, shader, ...(shader === 'glass' ? { opacity: p.opacity } : {}), slots: [], parts: [] }, pos: [], col: [] }
      groups.set(key, e)
    }
    e.g.parts.push(p.name)
    if (!e.g.slots.includes(p.slot)) e.g.slots.push(p.slot)
    const c = slotColor(p.slot)
    const geo = partGeometry(p)
    const a = geo.getAttribute('position')
    for (let i = 0; i < a.count * 3; i++) e.pos.push(a.array[i]!)
    if (paint?.parts(p)) {
      const coat = new Color(paint.colour)
      const v = [new Vector3(), new Vector3(), new Vector3()]
      for (let t = 0; t + 2 < a.count; t += 3) {
        for (let k = 0; k < 3; k++) v[k]!.fromBufferAttribute(a, t + k)
        const f = facesOut(paint, v[0]!, v[1]!, v[2]!) ? coat : c
        for (let k = 0; k < 3; k++) e.col.push(f.r, f.g, f.b)
      }
    } else for (let i = 0; i < a.count; i++) e.col.push(c.r, c.g, c.b)
    geo.dispose()
  }
  return [...groups.values()].map(({ g, pos, col }) => {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(pos, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(col, 3))
    geometry.computeVertexNormals() // non-indexed: one face normal per corner
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    return { ...g, geometry }
  })
}

/** An LOD's line sets as one `LineSegments` geometry (position + color), or null when there is no segment. */
export function bakeLines(sets: readonly LineSet[] | undefined): BufferGeometry | null {
  const pos: number[] = []
  const col: number[] = []
  for (const l of sets ?? []) {
    const c = slotColor(l.slot)
    for (let i = 0; i + 6 <= l.seg.length; i += 6) {
      pos.push(...l.seg.slice(i, i + 6))
      col.push(c.r, c.g, c.b, c.r, c.g, c.b)
    }
  }
  if (!pos.length) return null
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}

// ─── iris doors (owner L31) ───────────────────────────────────────────────────────────────────────────────────────

/** An iris leaf's rim when fully open, as a fraction of its radius (owner L31: "about 5%") [proposal]. */
export const IRIS_RIM = 0.05

/**
 * An iris door leaf (owner L31) in its disc part's unit cell: an annulus in the cylinder's xz plane at mid-thickness,
 * outer radius 0.5, inner radius growing from 0 (shut: the full disc) to the rim (open: a ring `IRIS_RIM` of the radius
 * wide). Coloured by the part's slot as the bake would.
 */
export function irisGeometry(part: Part, open: number): RingGeometry {
  const segs = part.prim.kind === 'cylinder' ? part.prim.segments : 20
  const g = new RingGeometry(0.5 * (1 - IRIS_RIM) * Math.min(1, Math.max(0, open)), 0.5, segs, 1)
  g.rotateX(-Math.PI / 2)
  g.translate(0, 0.5, 0)
  const c = slotColor(part.slot)
  const n = g.attributes.position!.count
  g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3))
  return g
}

// ─── materials ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** The material for a bake group's shader (`toon`, `unlit`, `glass` with its opacity) or `lines`. Vertex colours carry the slot. */
export type MaterialFor = (shader: string, opacity?: number) => Material

/**
 * The game's materials for a mounted asset: the bench's look without its x-ray (toon on the given ramp, unlit, glass,
 * lines; all vertex-coloured, double-sided as the bench draws them). One material per key; `dispose()` frees them.
 */
export function assetMaterials(ramp: Texture): { material: MaterialFor; dispose(): void } {
  const mats = new Map<string, Material>()
  return {
    material(shader, opacity) {
      const k = `${shader}|${opacity ?? ''}`
      let m = mats.get(k)
      if (!m) {
        m =
          shader === 'lines'
            ? new LineBasicMaterial({ vertexColors: true })
            : shader === 'unlit'
              ? new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
              : shader === 'glass'
                ? new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, depthWrite: false, side: DoubleSide })
                : new MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: DoubleSide })
        mats.set(k, m)
      }
      return m
    },
    dispose() {
      for (const m of mats.values()) m.dispose()
      mats.clear()
    },
  }
}

// ─── the mount ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** A def's static draw: one mesh per bake group, plus one LineSegments when it has lines. Each mesh lists its parts. */
export function bakedMeshes(def: EntityDef, material: MaterialFor, lines?: readonly LineSet[], paint?: Paint): Object3D[] {
  const out: Object3D[] = bake(def, paint).map((g) => {
    const m = new Mesh(g.geometry, material(g.shader, g.opacity))
    m.name = g.key
    m.userData.forgeShader = g.shader
    m.userData.parts = g.parts
    return m
  })
  const lg = bakeLines(lines)
  if (lg) {
    const l = new LineSegments(lg, material('lines'))
    l.name = 'lines'
    out.push(l)
  }
  return out
}

export interface MountedLeaf {
  /** The door's name (its leaf parts start with it). */
  name: string
  /** Where the leaf slides when fully open (zero for an iris door). */
  slide: Vector3
  group: Group
  iris: { mesh: Mesh; part: Part; open: number }[]
}

export interface MountOptions {
  /** Which LOD (default 0). */
  lod?: number
  /**
   * true (default): door leaves and posed parts get their own groups and move (doors and poses are LOD0 data, so an
   * LOD without those parts is the static bake anyway). false: the full static bake, as the gate counts it (a fleet LOD level).
   */
  live?: boolean
  material: MaterialFor
  /** Parts left out of this mount (e.g. the Tern's ramps while it is not grounded, owner 2026-12-08). */
  omit?: (part: Part) => boolean
  /** This mount's coat on its outer faces (`Paint`); absent = the palette's everywhere. */
  paint?: Paint
}

export interface MountedAsset {
  /** Add this to a scene; it is in def space (the caller places it). */
  readonly group: Group
  readonly lod: number
  readonly leaves: readonly MountedLeaf[]
  /** Per posed part, its group (placed at the part's at/rot; its meshes are the part at the origin). */
  readonly posed: ReadonlyMap<string, Group>
  /** Each frame: every leaf to its door's open fraction (0 shut .. 1 open). */
  setDoors(openOf: (door: string) => number): void
  /** Each frame: every posed part where its set's change has got to at `now` (ms, the clock's time base). */
  applyPoses(clock: PoseClock, now: number): void
  /** Frees the mount's geometries (materials are the caller's). */
  dispose(): void
}

const disposeTree = (o: Object3D) => o.traverse((c) => (c as Mesh).geometry?.dispose())

/** An asset's LOD as three objects: the static bake, or live with its door leaves and posed parts apart. */
export function mountAsset(asset: AssetDef, opts: MountOptions): MountedAsset {
  const lod = opts.lod ?? 0
  const whole = asset.lods[lod]
  if (!whole) throw new Error(`mountAsset: ${asset.name} has no LOD ${lod}`)
  const def = opts.omit ? { ...whole, parts: whole.parts.filter((p) => !opts.omit!(p)) } : whole
  const { material, paint } = opts
  const lines = asset.lines?.[lod]
  const group = new Group()
  group.name = def.def
  const leaves: MountedLeaf[] = []
  const posed = new Map<string, Group>()
  const doors = asset.doors ?? []
  const sets: readonly PoseSet[] = asset.poses ?? []
  const isLeaf = (name: string) => doors.some((d) => name.startsWith(d.name))
  const posedNames = new Set(sets.flatMap((s) => s.parts.map((e) => e.part)))
  const live = (opts.live ?? true) && def.parts.some((p) => isLeaf(p.name) || posedNames.has(p.name))
  if (!live) {
    const meshes = bakedMeshes(def, material, lines, paint)
    if (meshes.length) group.add(...meshes)
  } else {
    group.name = `${def.def}.walk`
    const still = bakedMeshes({ ...def, parts: def.parts.filter((p) => !isLeaf(p.name) && !posedNames.has(p.name)) }, material, lines, paint)
    if (still.length) group.add(...still)
    for (const p of def.parts.filter((q) => posedNames.has(q.name) && !isLeaf(q.name))) {
      const g = new Group()
      g.name = `pose.${p.name}`
      g.add(...bakedMeshes({ ...def, parts: [{ ...p, at: [0, 0, 0], rot: undefined }] }, material, undefined, paint))
      g.traverse((o) => void (o.userData.parts &&= [p.name]))
      g.position.set(...(p.at as [number, number, number]))
      if (p.rot) g.rotation.set(p.rot[0], p.rot[1], p.rot[2], 'XYZ')
      group.add(g)
      posed.set(p.name, g)
    }
    for (const d of doors) {
      const parts = def.parts.filter((p) => p.name.startsWith(d.name))
      if (!parts.length) continue
      const g = new Group()
      g.name = `leaf.${d.name}`
      const discs = d.open === 'iris' ? parts.filter((p) => p.prim.kind === 'cylinder') : []
      const rest = parts.filter((p) => !discs.includes(p))
      if (rest.length) g.add(...bakedMeshes({ ...def, parts: rest }, material, undefined, paint))
      const iris = discs.map((part) => {
        const shader = part.shader === 'unlit' ? 'unlit' : 'toon'
        const mesh = new Mesh(irisGeometry(part, 0), material(shader))
        mesh.name = `iris.${part.name}`
        mesh.userData.forgeShader = shader
        mesh.userData.parts = [part.name]
        mesh.matrixAutoUpdate = false
        mesh.matrix.copy(partLocal(part))
        g.add(mesh)
        return { mesh, part, open: 0 }
      })
      g.traverse((o) => void (o.userData.forgeLeaf = true)) // x-ray fades a leaf whatever its shader (L59)
      group.add(g)
      leaves.push({ name: d.name, slide: d.open === 'iris' ? new Vector3() : new Vector3(...d.slide), group: g, iris })
    }
  }
  const lod0 = asset.lods[0]?.parts ?? []
  return {
    group,
    lod,
    leaves,
    posed,
    setDoors(openOf) {
      for (const l of leaves) {
        const open = openOf(l.name)
        l.group.position.copy(l.slide).multiplyScalar(open)
        for (const i of l.iris) {
          if (i.open === open) continue
          i.open = open
          i.mesh.geometry.dispose()
          i.mesh.geometry = irisGeometry(i.part, open)
        }
      }
    },
    applyPoses(clock, now) {
      if (!posed.size) return
      for (const set of sets) {
        const p = clock.progress(set, now)
        for (const [name, at] of pose(set, lod0, p.from, p.to, p.t)) {
          const g = posed.get(name)
          if (!g) continue
          g.position.set(...at.at)
          g.rotation.set(at.rot[0], at.rot[1], at.rot[2], 'XYZ')
        }
      }
    },
    dispose() {
      disposeTree(group)
    },
  }
}

// ─── what a mount draws (the contract test's measure) ─────────────────────────────────────────────────────────────

export interface MountCounts {
  /** Draw calls: one per mesh or line set. */
  draws: number
  /** Triangles of every mesh (lines draw none). */
  triangles: number
  /** Every part drawn, by name, as many times as it is drawn. */
  parts: string[]
}

/** What a mounted group draws, measured on its objects (no renderer needed). */
export function mountCounts(root: Object3D): MountCounts {
  const out: MountCounts = { draws: 0, triangles: 0, parts: [] }
  root.traverse((o) => {
    const m = o as Mesh
    if ((m as unknown as LineSegments).isLineSegments) out.draws++
    else if (m.isMesh) {
      out.draws++
      // an iris leaf is drawn as its ring (its count changes as it opens); the bake counts the disc it stands for
      out.triangles += triangleCount(m.geometry)
    } else return
    out.parts.push(...((m.userData.parts as string[] | undefined) ?? []))
  })
  return out
}

/** Def-space bounds of the parts that stand on the stage (all below 8 m, none over 40 m): what the figure walks round. */
export function assetFootprint(def: EntityDef | undefined): Box3 {
  const box = new Box3()
  for (const p of def?.parts ?? []) {
    const g = partGeometry(p)
    g.computeBoundingBox()
    const b = g.boundingBox!
    g.dispose()
    if (b.max.y <= 8 && Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) <= 40) box.union(b)
  }
  return box
}
