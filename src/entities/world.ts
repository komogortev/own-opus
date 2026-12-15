/**
 * EntityWorld (Spec B §4): descriptors → instanced meshes + colliders + live behaviours, with one id per instance.
 *
 * Contract (written before use, agent-conduct R8):
 * - `build(placements)` validates everything first and throws before touching the scene (an unknown behaviour,
 *   slot, shader, def, frame, an undeclared signal, a bad or duplicate id); an empty list adds nothing.
 * - Batching per (set, primitive, shader, opacity, ramp): one `InstancedMesh` each, colour per instance; a set toggles
 *   with `show(set, on)` (as `venueScene.ts` toggles a dressing). `unique` defs get one `Group` named by the id.
 * - Colliders are cuboids at the base pose (behaviour motion never moves them), sent per group through the
 *   `ColliderPort` (`VenueColliders` fits it), and removed while their set is hidden.
 * - `pose(id, anchor)` reads the CPU record, never the GPU buffer (Spec A's resolver).
 * - `tick(dtFrame)` runs motion behaviours that are live and whose signal is on; only batches holding a moved part are
 *   re-uploaded.
 */
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  MeshToonMaterial,
  Quaternion,
  Vector3,
  BufferGeometry,
  InstancedBufferAttribute,
  type Material,
  type Object3D,
  type Scene,
} from 'three'
import { chamferBoxGeometry, patchPropMaterial, lookIsOff, type PropLook } from '@/render/propLook'
import { bakeCornerAo } from './cornerAo'
import { kitGeometry, kitKey } from './kit'
import { defaultBehaviours, seedOf, type BehaviourRegistry, type MotionTarget, type Runner } from './behaviours'
import type { Palette } from './palette'
import { defProblems } from './validate'
import {
  ID_PATTERN,
  type BehaviourDecl,
  type ColliderBox,
  type ColliderPort,
  type EntityDef,
  type FrameResolver,
  type Part,
  type Placement,
  type Pose,
  type Primitive,
  type Vec3,
} from './types'

/** The `gloss` shader's highlight colour slot (the star's key light) and its sharpness. */
const GLINT_SLOT = 'tmpl.ext.light.key'
const GLOSS_SHININESS = 60

export interface EntityWorldOptions {
  scene: Scene
  palette: Palette
  defs: readonly EntityDef[]
  colliders?: ColliderPort
  /** Default: only 'station' (identity). Yaw in three's convention (rotation about +y). */
  frames?: FrameResolver
  behaviours?: BehaviourRegistry
  /** Declared signals (all start false). `when` may name only these. */
  signals?: readonly string[]
  /**
   * The prop look (`render/propLook.ts`, slice asset-quality) for every toon part of this world: chamfered boxes,
   * faceted shading, contact darkening, rim light. Default: none (the materials as before).
   */
  look?: PropLook
}

export interface Interactable {
  handle: string
  /** The prompt id ('bed'), as `PromptPoint.id`. */
  id: string
  x: number
  y: number
  z: number
  r: number
  speaker: string
  prompt: string
}

export interface ZoneEvent {
  entity: string
  zone: string
  type: 'enter' | 'exit'
}

export interface WorldStats {
  /** InstancedMeshes. */
  batches: number
  /** GPU instances across batches. */
  instances: number
  /** Entity instances (batched + unique). */
  entities: number
  uniques: number
  /** Collider cuboids currently sent. */
  colliders: number
  /** Declared behaviours currently live (motion + gameplay; a `when` signal does not count here). */
  liveBehaviours: number
}

interface PartRec {
  part: Part
  local: Matrix4
  motion: Matrix4 | null
  batch?: Batch
  index?: number
  mesh?: Mesh
}

interface RunnerRec {
  handle: string
  when?: string
  runner: Runner
}

interface Inst {
  id: string
  def: EntityDef
  set: string
  colliderGroup: string
  position: Vector3
  yaw: number
  base: Matrix4
  motion: Matrix4 | null
  parts: PartRec[]
  runners: RunnerRec[]
  root?: Group
  pivot?: Group
  ownMaterials: Material[]
}

interface Batch {
  key: string
  set: string
  mesh: InstancedMesh
  material: Material
  owners: PartRec[]
  cullBeyond: number
  culled: boolean
  /** Corner AO (look `ao`): the batch owns its geometry, which carries `plAoLo` / `plAoHi` per instance. */
  ao: boolean
}

const IDENTITY = new Matrix4()
const AO_ATTRS = ['plAoLo', 'plAoHi'] as const
const UNIT_CORNERS: Vec3[] = [-0.5, 0.5].flatMap((x) => [0, 1].flatMap((y) => [-0.5, 0.5].map((z) => [x, y, z] as Vec3)))
const stationOnly: FrameResolver = (f) => {
  if (f === 'station') return { origin: [0, 0, 0], yaw: 0 }
  throw new Error(`unknown frame '${f}' (this world resolves only 'station')`)
}

function primKey(p: Primitive): string {
  switch (p.kind) {
    case 'box':
      return 'box'
    case 'cylinder':
      return `cylinder:${p.segments}`
    case 'cone':
      return `cone:${p.segments}`
    case 'ico':
      return `ico:${p.detail}`
    case 'jitter':
      return `jitter:${p.base}:${p.variant}`
    default:
      return kitKey(p)
  }
}

/** A fresh unit geometry for a primitive, base at y = 0 (exported for the forge's bake, `src/forge/bake.ts`). */
export function makeGeometry(p: Primitive): BufferGeometry {
  switch (p.kind) {
    case 'box':
      return new BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    case 'cylinder':
      return new CylinderGeometry(0.5, 0.5, 1, p.segments).translate(0, 0.5, 0)
    case 'cone':
      return new ConeGeometry(0.5, 1, p.segments).translate(0, 0.5, 0)
    case 'ico':
      return new IcosahedronGeometry(0.5, p.detail).translate(0, 0.5, 0)
    case 'jitter':
      throw new Error('jitter geometry comes from a theme (slice E5)')
    default:
      return kitGeometry(p)
  }
}

/** A part's local matrix: `at`, Euler XYZ `rot`, `size` (exported for the forge's bake). */
export function partLocal(p: Part): Matrix4 {
  const q = new Quaternion().setFromEuler(new Euler(...(p.rot ?? [0, 0, 0])))
  return new Matrix4().compose(new Vector3(...p.at), q, new Vector3(...p.size))
}

const entityMatrix = (pos: Vector3, yaw: number) => new Matrix4().makeRotationY(yaw).setPosition(pos)

function localBounds(def: EntityDef, only?: (p: Part) => boolean): { min: Vector3; max: Vector3 } {
  const min = new Vector3(Infinity, Infinity, Infinity)
  const max = new Vector3(-Infinity, -Infinity, -Infinity)
  const v = new Vector3()
  for (const p of def.parts) {
    if (only && !only(p)) continue
    const m = partLocal(p)
    for (const c of UNIT_CORNERS) {
      v.set(...c).applyMatrix4(m)
      min.min(v)
      max.max(v)
    }
  }
  return { min, max }
}

const collides = (def: EntityDef) => (p: Part) => (p.collide ?? def.collider.mode !== 'none') && def.collider.mode !== 'none'

export class EntityWorld {
  private readonly scene: Scene
  private readonly palette: Palette
  private readonly colliders?: ColliderPort
  private readonly frames: FrameResolver
  private readonly behaviours: BehaviourRegistry
  private readonly look: PropLook | null
  private readonly defs = new Map<string, EntityDef>()
  private readonly validDefs = new Set<string>()
  private readonly signals = new Map<string, boolean>()
  private readonly insts = new Map<string, Inst>()
  private readonly batches = new Map<string, Batch>()
  private readonly geometries = new Map<string, BufferGeometry>()
  /** Baked corner AO per def (`cornerAo.ts`), 8 values per part. */
  private readonly aoByDef = new Map<string, Float32Array>()
  private readonly uniqueMaterials = new Map<string, Material>()
  private readonly groups = new Map<string, Set<Inst>>()
  private readonly groupBoxes = new Map<string, number>()
  private readonly hidden = new Set<string>()
  private readonly sets = new Set<string>()
  private readonly zoneInside = new Map<string, boolean>()
  private live: Set<string> | 'all' = 'all'
  private readonly dirty = new Set<Batch>()

  constructor(o: EntityWorldOptions) {
    this.scene = o.scene
    this.palette = o.palette
    this.colliders = o.colliders
    this.frames = o.frames ?? stationOnly
    this.behaviours = o.behaviours ?? defaultBehaviours()
    this.look = o.look && !lookIsOff(o.look) ? o.look : null
    for (const s of o.signals ?? []) this.signals.set(s, false)
    for (const d of o.defs) {
      if (this.defs.has(d.def)) throw new Error(`entity def '${d.def}' defined twice`)
      this.defs.set(d.def, d)
    }
  }

  // ─── Build ──────────────────────────────────────────────────────────────────

  /** Validates every placement, then adds them. Throws before changing anything. */
  build(placements: readonly Placement[]): void {
    const seen = new Set<string>()
    for (const pl of placements) {
      this.checkPlacement(pl, seen)
      seen.add(pl.id)
    }
    if (!placements.length) return
    const touched = new Set<string>()
    for (const pl of placements) touched.add(this.add(pl).colliderGroup)
    this.refreshColliders(touched)
    this.flush()
  }

  /** Adds one instance at run time (Zoo drops). `set` default `spawn:<def>`. */
  spawn(def: string, id: string, pose: Pose, o: { set?: string; colliderGroup?: string } = {}): void {
    const pl: Placement = { id, def, at: pose.position, yaw: pose.yaw, set: o.set ?? `spawn:${def}`, colliderGroup: o.colliderGroup }
    this.checkPlacement(pl, new Set())
    const inst = this.add(pl)
    this.refreshColliders(new Set([inst.colliderGroup]))
    this.flush()
  }

  despawn(id: string): void {
    const inst = this.get(id)
    for (const pr of inst.parts) if (pr.batch) this.removeFromBatch(pr)
    if (inst.root) this.scene.remove(inst.root)
    for (const m of inst.ownMaterials) m.dispose()
    this.groups.get(inst.colliderGroup)?.delete(inst)
    this.insts.delete(id)
    if (this.live !== 'all') for (const h of [...this.live]) if (h.startsWith(`${id}/`)) this.live.delete(h)
    this.refreshColliders(new Set([inst.colliderGroup]))
    this.flush()
  }

  private checkPlacement(pl: Placement, seen: ReadonlySet<string>): void {
    const where = `entity '${pl.id}' (${pl.def})`
    if (!ID_PATTERN.test(pl.id)) throw new Error(`${where}: id does not match ${ID_PATTERN}`)
    if (this.insts.has(pl.id) || seen.has(pl.id)) throw new Error(`${where}: duplicate id`)
    const def = this.defs.get(pl.def)
    if (!def) throw new Error(`${where}: unknown def (known: ${[...this.defs.keys()].join(', ')})`)
    if (!this.validDefs.has(def.def)) {
      const problems = defProblems(def, { palette: this.palette, behaviours: this.behaviours, signals: new Set(this.signals.keys()) })
      if (problems.length) throw new Error(`${where}: ${problems.join('; ')}`)
      this.validDefs.add(def.def)
    }
    if (!pl.at.every(Number.isFinite) || (pl.yaw !== undefined && !Number.isFinite(pl.yaw))) throw new Error(`${where}: at/yaw must be finite`)
    this.frames(pl.frame ?? 'station') // throws on an unknown frame
  }

  private add(pl: Placement): Inst {
    const def = this.defs.get(pl.def)!
    const f = this.frames(pl.frame ?? 'station')
    const local = new Vector3(...pl.at).applyAxisAngle(new Vector3(0, 1, 0), f.yaw)
    const position = new Vector3(...f.origin).add(local)
    const yaw = (pl.turnWithFrame === false ? 0 : f.yaw) + (pl.yaw ?? 0)
    const set = pl.set ?? pl.id
    const inst: Inst = {
      id: pl.id,
      def,
      set,
      colliderGroup: pl.colliderGroup ?? pl.id,
      position,
      yaw,
      base: entityMatrix(position, yaw),
      motion: null,
      parts: def.parts.map((part) => ({ part, local: partLocal(part), motion: null })),
      runners: [],
      ownMaterials: [],
    }
    this.sets.add(set)
    const pulses = (def.behaviours ?? []).some((b) => b.kind === 'emissive-pulse')
    if (def.instancing === 'unique') {
      const root = new Group()
      root.name = inst.id
      root.position.copy(position)
      root.rotation.set(0, yaw, 0)
      const pivot = new Group()
      pivot.matrixAutoUpdate = false
      root.add(pivot)
      for (const pr of inst.parts) {
        const mat = this.uniqueMaterial(def, pr.part, pulses ? inst : null)
        const mesh = new Mesh(this.geometry(pr.part), mat)
        mesh.name = pr.part.name
        mesh.matrixAutoUpdate = false
        if ((pr.part.shader ?? 'toon') === 'glass') mesh.renderOrder = 1
        pr.mesh = mesh
        pivot.add(mesh)
      }
      root.visible = !this.hidden.has(set)
      inst.root = root
      inst.pivot = pivot
      this.scene.add(root)
    } else {
      const c = new Color()
      for (const pr of inst.parts) {
        const b = this.batchFor(set, def, pr.part)
        this.reserve(b, 1)
        pr.batch = b
        pr.index = b.mesh.count++
        b.owners[pr.index] = pr
        b.mesh.setColorAt(pr.index, c.set(this.palette.color(pr.part.slot)))
        if (b.mesh.instanceColor) b.mesh.instanceColor.needsUpdate = true
        if (b.ao) this.writeAo(b, pr.index, this.cornerAo(def), def.parts.indexOf(pr.part))
        b.cullBeyond = Math.max(b.cullBeyond === -1 ? 0 : b.cullBeyond, def.lod?.cullBeyond ?? Infinity)
      }
    }
    for (const pr of inst.parts) this.writePart(inst, pr)
    let g = this.groups.get(inst.colliderGroup)
    if (!g) this.groups.set(inst.colliderGroup, (g = new Set()))
    g.add(inst)
    ;(def.behaviours ?? []).forEach((d, i) => {
      const kind = this.behaviours.get(d.kind)!
      if (kind.cadence !== 'motion' || !kind.create) return
      inst.runners.push({ handle: `${inst.id}/${d.kind}`, when: (d as { when?: string }).when, runner: kind.create(d, this.target(inst), seedOf(inst.id, i)) })
    })
    this.insts.set(inst.id, inst)
    return inst
  }

  // ─── Batches, materials, geometry ───────────────────────────────────────────

  /** Toon boxes draw the chamfered box when the look cuts edges (its offsets need the patched toon shader). */
  private chamfered(part: Part): boolean {
    return part.prim.kind === 'box' && (part.shader ?? 'toon') === 'toon' && (this.look?.chamfer ?? 0) > 0
  }

  private geometry(part: Part): BufferGeometry {
    const chamfer = this.chamfered(part)
    const k = chamfer ? 'box:chamfer' : primKey(part.prim)
    let g = this.geometries.get(k)
    if (!g) this.geometries.set(k, (g = chamfer ? chamferBoxGeometry() : makeGeometry(part.prim)))
    return g
  }

  /**
   * A batch's own geometry for corner AO: copies of the primitive's attributes (copies: disposing a geometry frees its
   * attributes' GPU buffers, and a vertex-array cache elsewhere would keep pointing at them) plus the
   * batch's `plAoLo` / `plAoHi` instanced attributes for `capacity` instances (copied from `from` when it grows).
   */
  private aoGeometry(part: Part, capacity: number, from?: BufferGeometry): BufferGeometry {
    const base = this.geometry(part)
    const g = new BufferGeometry()
    for (const [name, a] of Object.entries(base.attributes)) g.setAttribute(name, a.clone())
    if (base.index) g.setIndex(base.index.clone())
    for (const name of AO_ATTRS) {
      const a = new InstancedBufferAttribute(new Float32Array(capacity * 4).fill(1), 4)
      const old = from?.getAttribute(name)
      if (old) a.array.set((old.array as Float32Array).subarray(0, Math.min(old.array.length, a.array.length)))
      g.setAttribute(name, a)
    }
    return g
  }

  private cornerAo(def: EntityDef): Float32Array {
    let ao = this.aoByDef.get(def.def)
    if (!ao) {
      const o = this.look!.ao!
      ao = bakeCornerAo(
        def.parts.map((p) => ({ at: p.at, size: p.size, rot: p.rot, opaque: (p.shader ?? 'toon') !== 'glass' })),
        { probe: o.probe, keep: o.keep, floor: o.floor },
      )
      this.aoByDef.set(def.def, ao)
    }
    return ao
  }

  /** Corners 0–3 (x = 0) to `plAoLo`, 4–7 to `plAoHi`. */
  private writeAo(b: Batch, index: number, ao: Float32Array, part: number): void {
    AO_ATTRS.forEach((name, half) => {
      const a = b.mesh.geometry.getAttribute(name) as InstancedBufferAttribute
      a.array.set(ao.subarray(part * 8 + half * 4, part * 8 + half * 4 + 4), index * 4)
      a.needsUpdate = true
    })
  }

  private material(def: EntityDef, part: Part, color: number, ao = false): Material {
    const shader = part.shader ?? 'toon'
    if (shader === 'glass') return new MeshBasicMaterial({ color, transparent: true, opacity: part.opacity!, depthWrite: false })
    if (shader === 'unlit') return new MeshBasicMaterial({ color })
    // the star's glint (owner 2026-12-08: "black reflective to sun"): the highlight in the key light's colour
    if (shader === 'gloss') return new MeshPhongMaterial({ color, specular: this.palette.color(GLINT_SLOT), shininess: GLOSS_SHININESS })
    const m = new MeshToonMaterial({ color, gradientMap: def.ramp === 'none' ? null : this.palette.ramp() })
    if (this.look) patchPropMaterial(m, this.look, { chamfered: this.chamfered(part), ao })
    return m
  }

  private uniqueMaterial(def: EntityDef, part: Part, own: Inst | null): Material {
    const color = this.palette.color(part.slot)
    if (own) {
      const m = this.material(def, part, color)
      own.ownMaterials.push(m)
      return m
    }
    const k = `${part.shader ?? 'toon'}|${part.slot}|${part.opacity ?? ''}|${def.ramp ?? 'toon3'}|${+this.chamfered(part)}`
    let m = this.uniqueMaterials.get(k)
    if (!m) this.uniqueMaterials.set(k, (m = this.material(def, part, color)))
    return m
  }

  private batchFor(set: string, def: EntityDef, part: Part): Batch {
    const shader = part.shader ?? 'toon'
    const key = `${set}|${primKey(part.prim)}|${shader}|${part.opacity ?? ''}|${def.ramp ?? 'toon3'}`
    let b = this.batches.get(key)
    if (b) return b
    const ao = shader === 'toon' && !!this.look?.ao
    const material = this.material(def, part, 0xffffff, ao)
    const mesh = new InstancedMesh(ao ? this.aoGeometry(part, 4) : this.geometry(part), material, 4)
    mesh.count = 0
    mesh.name = `entities:${key}`
    if (shader === 'glass') mesh.renderOrder = 1
    mesh.visible = !this.hidden.has(set)
    b = { key, set, mesh, material, owners: [], cullBeyond: -1, culled: false, ao }
    this.batches.set(key, b)
    this.scene.add(mesh)
    return b
  }

  /** Grows a batch (doubling) so `n` more instances fit; copies matrices and colours. */
  private reserve(b: Batch, n: number): void {
    const cap = b.mesh.instanceMatrix.count
    if (b.mesh.count + n <= cap) return
    const old = b.mesh
    const size = Math.max(cap * 2, old.count + n)
    const next = new InstancedMesh(b.ao ? this.aoGeometry(b.owners[0]!.part, size, old.geometry) : old.geometry, b.material, size)
    next.count = old.count
    next.name = old.name
    next.renderOrder = old.renderOrder
    next.visible = old.visible
    next.instanceMatrix.array.set(old.instanceMatrix.array)
    if (old.instanceColor) {
      next.setColorAt(0, new Color()) // allocates instanceColor
      next.instanceColor!.array.set(old.instanceColor.array)
    }
    this.scene.remove(old)
    old.dispose()
    if (b.ao) old.geometry.dispose()
    this.scene.add(next)
    b.mesh = next
  }

  /** Swap-remove: the last instance moves into the freed slot. */
  private removeFromBatch(pr: PartRec): void {
    const b = pr.batch!
    const i = pr.index!
    const last = b.mesh.count - 1
    if (i !== last) {
      const moved = b.owners[last]
      const m = new Matrix4()
      const c = new Color()
      b.mesh.getMatrixAt(last, m)
      b.mesh.setMatrixAt(i, m)
      if (b.mesh.instanceColor) {
        b.mesh.getColorAt(last, c)
        b.mesh.setColorAt(i, c)
        b.mesh.instanceColor.needsUpdate = true
      }
      if (b.ao) for (const name of AO_ATTRS) {
        const a = b.mesh.geometry.getAttribute(name) as InstancedBufferAttribute
        a.array.copyWithin(i * 4, last * 4, last * 4 + 4)
        a.needsUpdate = true
      }
      b.owners[i] = moved
      moved.index = i
    }
    b.owners.length = last
    b.mesh.count = last
    this.dirty.add(b)
  }

  private writePart(inst: Inst, pr: PartRec): void {
    if (pr.mesh) {
      inst.pivot!.matrix.copy(inst.motion ?? IDENTITY)
      pr.mesh.matrix.copy(pr.local)
      if (pr.motion) pr.mesh.matrix.multiply(pr.motion)
      return
    }
    const m = new Matrix4().copy(inst.base)
    if (inst.motion) m.multiply(inst.motion)
    m.multiply(pr.local)
    if (pr.motion) m.multiply(pr.motion)
    pr.batch!.mesh.setMatrixAt(pr.index!, m)
    this.dirty.add(pr.batch!)
  }

  private flush(): void {
    for (const b of this.dirty) {
      b.mesh.instanceMatrix.needsUpdate = true
      b.mesh.boundingSphere = null // three recomputes it lazily for culling
    }
    this.dirty.clear()
  }

  private target(inst: Inst): MotionTarget {
    return {
      setMotion: (part, m) => {
        if (part === undefined) {
          inst.motion = (inst.motion ?? new Matrix4()).copy(m)
          for (const pr of inst.parts) this.writePart(inst, pr)
          return
        }
        const pr = inst.parts.find((p) => p.part.name === part)!
        pr.motion = (pr.motion ?? new Matrix4()).copy(m)
        this.writePart(inst, pr)
      },
      setEmissive: (color, intensity) => {
        const mats = inst.root ? inst.ownMaterials : [...new Set(inst.parts.map((p) => p.batch!.material))]
        for (const mat of mats) if (mat instanceof MeshToonMaterial) mat.emissive.set(color).multiplyScalar(intensity)
      },
      color: (slot) => this.palette.color(slot),
    }
  }

  // ─── Colliders ──────────────────────────────────────────────────────────────

  private boxesOf(inst: Inst): ColliderBox[] {
    const def = inst.def
    if (def.collider.mode === 'none') return []
    const walkable = def.collider.walkable ?? false
    const isColliding = collides(def)
    if (def.collider.mode === 'bounds') {
      const { min, max } = localBounds(def, isColliding)
      if (!Number.isFinite(min.x)) return []
      const c = min.clone().add(max).multiplyScalar(0.5).applyMatrix4(inst.base)
      const h = max.clone().sub(min).multiplyScalar(0.5)
      return [{ kind: 'prop', center: [c.x, c.y, c.z], half: [h.x, h.y, h.z], ...(inst.yaw ? { rotY: inst.yaw } : {}), collide: true, walkable }]
    }
    const out: ColliderBox[] = []
    for (const pr of inst.parts) {
      if (!isColliding(pr.part)) continue
      const w = new Matrix4().multiplyMatrices(inst.base, pr.local)
      const q = new Quaternion()
      w.decompose(new Vector3(), q, new Vector3())
      const c = new Vector3(0, 0.5, 0).applyMatrix4(w)
      const half: Vec3 = [pr.part.size[0] / 2, pr.part.size[1] / 2, pr.part.size[2] / 2]
      if (Math.abs(q.x) < 1e-9 && Math.abs(q.z) < 1e-9) {
        const rotY = 2 * Math.atan2(q.y, q.w)
        out.push({ kind: 'prop', center: [c.x, c.y, c.z], half, ...(Math.abs(rotY) > 1e-9 ? { rotY } : {}), collide: true, walkable })
      } else {
        // Tilted part: the axis-aligned box round it (conservative; props only).
        const min = new Vector3(Infinity, Infinity, Infinity)
        const max = new Vector3(-Infinity, -Infinity, -Infinity)
        const v = new Vector3()
        for (const k of UNIT_CORNERS) {
          v.set(...k).applyMatrix4(w)
          min.min(v)
          max.max(v)
        }
        const mc = min.clone().add(max).multiplyScalar(0.5)
        const mh = max.clone().sub(min).multiplyScalar(0.5)
        out.push({ kind: 'prop', center: [mc.x, mc.y, mc.z], half: [mh.x, mh.y, mh.z], collide: true, walkable })
      }
    }
    return out
  }

  /** The cuboids the shown instances collide with (what the `ColliderPort` holds). */
  colliderBoxes(): ColliderBox[] {
    return [...this.insts.values()].filter((i) => !this.hidden.has(i.set)).flatMap((i) => this.boxesOf(i))
  }

  private refreshColliders(keys: ReadonlySet<string>): void {
    if (!this.colliders) return
    for (const k of keys) {
      const boxes = [...(this.groups.get(k) ?? [])].filter((i) => !this.hidden.has(i.set)).flatMap((i) => this.boxesOf(i))
      this.colliders.setGroup(k, boxes.length ? boxes : null)
      if (boxes.length) this.groupBoxes.set(k, boxes.length)
      else this.groupBoxes.delete(k)
    }
    this.colliders.commit()
  }

  // ─── Run time ───────────────────────────────────────────────────────────────

  /** Motion behaviours, once per render frame. */
  tick(dtFrame: number): void {
    for (const inst of this.insts.values()) {
      if (this.hidden.has(inst.set)) continue
      for (const r of inst.runners) {
        if (!this.isLive(r.handle)) continue
        if (r.when !== undefined && !this.signals.get(r.when)) continue
        r.runner.tick(dtFrame)
      }
    }
    this.flush()
  }

  setSignal(name: string, on: boolean): void {
    if (!this.signals.has(name)) throw new Error(`undeclared signal '${name}' (declared: ${[...this.signals.keys()].join(', ') || 'none'})`)
    this.signals.set(name, on)
  }

  /** Which behaviour handles (`<id>/<kind>`) are live; 'all' (the default) = every declared one. */
  setLive(handles: readonly string[] | 'all'): void {
    if (handles === 'all') {
      this.live = 'all'
      return
    }
    const known = new Set(this.handles())
    for (const h of handles) if (!known.has(h)) throw new Error(`unknown behaviour handle '${h}'`)
    this.live = new Set(handles)
  }

  handles(): string[] {
    const out = new Set<string>()
    for (const i of this.insts.values()) for (const d of i.def.behaviours ?? []) out.add(`${i.id}/${d.kind}`)
    return [...out]
  }

  private isLive(handle: string): boolean {
    return this.live === 'all' || this.live.has(handle)
  }

  /** Toggles a set (a dressing): its meshes and its colliders. Unknown set → throws. */
  show(set: string, on: boolean): void {
    if (!this.sets.has(set)) throw new Error(`unknown set '${set}' (known: ${[...this.sets].join(', ')})`)
    if (on) this.hidden.delete(set)
    else this.hidden.add(set)
    for (const b of this.batches.values()) if (b.set === set) b.mesh.visible = on && !b.culled
    const touched = new Set<string>()
    for (const i of this.insts.values()) {
      if (i.set !== set) continue
      if (i.root) i.root.visible = on
      touched.add(i.colliderGroup)
    }
    this.refreshColliders(touched)
  }

  /** Hides batches/uniques whose every member is past its `lod.cullBeyond` from `camera` (station m). */
  cull(camera: Vec3): void {
    const cam = new Vector3(...camera)
    for (const b of this.batches.values()) {
      if (!Number.isFinite(b.cullBeyond) || b.cullBeyond < 0 || !b.mesh.count) continue
      if (!b.mesh.boundingSphere) b.mesh.computeBoundingSphere()
      const s = b.mesh.boundingSphere!
      b.culled = s.center.distanceTo(cam) - s.radius > b.cullBeyond
      b.mesh.visible = !this.hidden.has(b.set) && !b.culled
    }
    for (const i of this.insts.values()) if (i.root && i.def.lod) i.root.visible = !this.hidden.has(i.set) && i.position.distanceTo(cam) <= i.def.lod.cullBeyond
  }

  interactables(): Interactable[] {
    const out: Interactable[] = []
    for (const i of this.insts.values()) {
      if (this.hidden.has(i.set)) continue
      for (const d of i.def.behaviours ?? []) {
        if (d.kind !== 'interactable') continue
        const handle = `${i.id}/interactable`
        if (!this.isLive(handle)) continue
        const p = this.pose(i.id, d.anchor).position
        out.push({ handle, id: d.prompt, x: p[0], y: p[1], z: p[2], r: d.reach, speaker: d.speaker, prompt: d.text })
      }
    }
    return out
  }

  /** The player's feet (station m): enter/exit events of live trigger zones since the last call. */
  updateZones(feet: Vec3): ZoneEvent[] {
    const out: ZoneEvent[] = []
    const inv = new Matrix4()
    const p = new Vector3()
    for (const i of this.insts.values()) {
      const zones = (i.def.behaviours ?? []).filter((d): d is Extract<BehaviourDecl, { kind: 'trigger-zone' }> => d.kind === 'trigger-zone')
      if (!zones.length) continue
      const live = !this.hidden.has(i.set) && this.isLive(`${i.id}/trigger-zone`)
      p.set(...feet).applyMatrix4(inv.copy(i.base).invert())
      for (const z of zones) {
        const key = `${i.id}/${z.zone}`
        const [ax, ay, az] = z.box.at
        const [sx, sy, sz] = z.box.size
        const inside = live && Math.abs(p.x - ax) <= sx / 2 && Math.abs(p.z - az) <= sz / 2 && p.y >= ay && p.y <= ay + sy
        const was = this.zoneInside.get(key) ?? false
        if (inside === was) continue
        this.zoneInside.set(key, inside)
        const type = inside ? 'enter' : 'exit'
        if (z.on === 'both' || z.on === type) out.push({ entity: i.id, zone: z.zone, type })
      }
    }
    return out
  }

  // ─── Queries ────────────────────────────────────────────────────────────────

  private get(id: string): Inst {
    const i = this.insts.get(id)
    if (!i) throw new Error(`unknown entity '${id}'`)
    return i
  }

  /** World pose of an anchor ('base' default, 'top', 'front', or a declared one), at the base pose. */
  pose(id: string, anchor = 'base'): Pose {
    const i = this.get(id)
    let a: Vec3
    if (anchor === 'base') a = [0, 0, 0]
    else if (anchor === 'top' || anchor === 'front') {
      const { min, max } = localBounds(i.def)
      const cx = (min.x + max.x) / 2
      const cz = (min.z + max.z) / 2
      a = anchor === 'top' ? [cx, max.y, cz] : [cx, (min.y + max.y) / 2, min.z]
    } else {
      const d = i.def.anchors?.[anchor]
      if (!d) throw new Error(`entity '${id}' (${i.def.def}): unknown anchor '${anchor}'`)
      a = d
    }
    const v = new Vector3(...a).applyMatrix4(i.base)
    return { position: [v.x, v.y, v.z], yaw: i.yaw }
  }

  /** Moves an instance (every part, its colliders). */
  setPose(id: string, pose: Pose): void {
    const i = this.get(id)
    i.position.set(...pose.position)
    i.yaw = pose.yaw
    i.base = entityMatrix(i.position, i.yaw)
    if (i.root) {
      i.root.position.copy(i.position)
      i.root.rotation.set(0, i.yaw, 0)
    }
    for (const pr of i.parts) this.writePart(i, pr)
    this.refreshColliders(new Set([i.colliderGroup]))
    this.flush()
  }

  /** The current world matrix of one part (CPU record, includes motion). */
  partMatrix(id: string, part: string): Matrix4 {
    const i = this.get(id)
    const pr = i.parts.find((p) => p.part.name === part)
    if (!pr) throw new Error(`entity '${id}': unknown part '${part}'`)
    const m = new Matrix4().copy(i.base)
    if (i.motion) m.multiply(i.motion)
    m.multiply(pr.local)
    if (pr.motion) m.multiply(pr.motion)
    return m
  }

  /** A unique entity's Group (named by its id); undefined for batched ones. */
  object(id: string): Object3D | undefined {
    return this.get(id).root
  }

  ids(): string[] {
    return [...this.insts.keys()]
  }

  stats(): WorldStats {
    let instances = 0
    for (const b of this.batches.values()) instances += b.mesh.count
    let uniques = 0
    let liveBehaviours = 0
    for (const i of this.insts.values()) {
      if (i.root) uniques++
      for (const d of i.def.behaviours ?? []) if (this.isLive(`${i.id}/${d.kind}`)) liveBehaviours++
    }
    let colliders = 0
    for (const n of this.groupBoxes.values()) colliders += n
    return { batches: this.batches.size, instances, entities: this.insts.size, uniques, colliders, liveBehaviours }
  }

  dispose(): void {
    for (const b of this.batches.values()) {
      this.scene.remove(b.mesh)
      b.mesh.dispose()
      b.material.dispose()
      if (b.ao) b.mesh.geometry.dispose()
    }
    for (const i of this.insts.values()) {
      if (i.root) this.scene.remove(i.root)
      for (const m of i.ownMaterials) m.dispose()
    }
    for (const m of this.uniqueMaterials.values()) m.dispose()
    for (const g of this.geometries.values()) g.dispose()
    if (this.colliders) {
      for (const k of this.groupBoxes.keys()) this.colliders.setGroup(k, null)
      this.colliders.commit()
    }
    this.batches.clear()
    this.insts.clear()
    this.uniqueMaterials.clear()
    this.geometries.clear()
    this.groups.clear()
    this.groupBoxes.clear()
  }
}
