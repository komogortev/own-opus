/**
 * Draws bodies (figures v2): one `InstancedMesh` per part kind (`shapes.ts` `PART`), so the draw calls stay the same
 * whatever the head count. The crowd fills one batch with every pawn each frame; the player's figure is a batch of
 * one, so the two cannot drift apart. Colour per instance on a white toon material with the figures' two-step ramp
 * (ART-PROFILE P4; the ramp is the palette's, `FIGURE_RAMP_STEPS`); open parts (sleeves, hems, hair, brim) two-sided.
 */
import { Color, DoubleSide, Euler, Group, InstancedMesh, Matrix4, MeshToonMaterial, Quaternion, Vector3, type BufferGeometry, type DataTexture } from 'three'
import { createToonRamp, FIGURE_RAMP_STEPS } from '@/render/palette'
import type { CharacterLook } from './generate'
import { JOINT_ORDER, JOINTS, MAX_PER_BODY, type Joint, type PartPlacement } from './layout'
import type { JointAngles } from './pose'
import { OPEN_PARTS, PART_NAMES, partGeometries, triangles, type PartKind } from './shapes'

export class FigureBatch {
  readonly group = new Group()
  readonly meshes: readonly InstancedMesh[]
  private readonly geos: BufferGeometry[] = partGeometries()
  private readonly ramp: DataTexture = createToonRamp(FIGURE_RAMP_STEPS)
  private readonly mats: MeshToonMaterial[]
  private readonly counts: number[]
  private readonly limits: number[]
  /** The colour each instance slot last got: a slot is re-tinted only when its colour changes (most frames, none). */
  private readonly tints: Int32Array[]
  private readonly tinted: boolean[]
  /** A look's part list never changes: its parts' rest matrices are worked out once. */
  private readonly rest = new WeakMap<readonly PartPlacement[], Matrix4[]>()
  private readonly joint = Object.fromEntries(JOINT_ORDER.map((j) => [j, new Matrix4()])) as Record<Joint, Matrix4>
  private readonly m = new Matrix4()
  private readonly t = new Matrix4()
  private readonly c = new Color()

  constructor(
    readonly capacity: number,
    name = 'npc',
  ) {
    const solid = new MeshToonMaterial({ gradientMap: this.ramp })
    const open = new MeshToonMaterial({ gradientMap: this.ramp, side: DoubleSide })
    this.mats = [solid, open]
    this.limits = this.geos.map((_, k) => capacity * MAX_PER_BODY[k as PartKind])
    this.counts = this.geos.map(() => 0)
    this.tints = this.limits.map((n) => new Int32Array(n).fill(-1))
    this.tinted = this.geos.map(() => false)
    this.meshes = this.geos.map((geo, k) => {
      const x = new InstancedMesh(geo, OPEN_PARTS.includes(k as PartKind) ? open : solid, this.limits[k])
      x.name = `${name}:${PART_NAMES[k]}`
      x.count = 0
      x.frustumCulled = false
      x.setColorAt(0, this.c.setRGB(1, 1, 1)) // allocates the colour buffer; every slot is tinted on first use
      this.group.add(x)
      return x
    })
  }

  /** See-through the whole batch (the player's body at a close camera); 1 = solid, as built. */
  setOpacity(a: number): void {
    for (const m of this.mats) {
      if (m.transparent !== a < 1) {
        m.transparent = a < 1
        m.needsUpdate = true
      }
      m.opacity = a
    }
  }

  /** Start a frame: no bodies yet. */
  begin(): void {
    this.counts.fill(0)
    this.tinted.fill(false)
  }

  /**
   * One body: `parts` laid out for `look` (`bodyParts`), placed by `root` (the feet's origin, oriented, with the body's
   * bob and lean) and posed by `angles`. A body past the batch's capacity is dropped part by part, never mis-drawn.
   */
  add(look: CharacterLook, parts: readonly PartPlacement[], root: Matrix4, angles: JointAngles): void {
    const { width: w, height: h } = look
    // Each joint's transform with the root already applied (parent first): one multiply per part below.
    for (const j of JOINT_ORDER) {
      const p = JOINTS[j]
      const a = angles[j] ?? 0
      const out = this.joint[j].copy(p.parent ? this.joint[p.parent] : root)
      if (a === 0) continue
      // turn about the x axis through the pivot: T(p) · Rx(a) · T(−p)
      const py = p.y * h
      const pz = p.z * w
      const c = Math.cos(a)
      const s = Math.sin(a)
      this.t.set(1, 0, 0, 0, 0, c, -s, py - c * py + s * pz, 0, s, c, pz - s * py - c * pz, 0, 0, 0, 1)
      out.multiply(this.t)
    }
    let rest = this.rest.get(parts)
    if (!rest) this.rest.set(parts, (rest = restMatrices(parts, w, h)))
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]
      const k = p.part
      const n = this.counts[k]
      if (n >= this.limits[k]) continue
      this.m.multiplyMatrices(p.joint ? this.joint[p.joint] : root, rest[i])
      this.meshes[k].setMatrixAt(n, this.m)
      if (this.tints[k][n] !== p.color) {
        this.tints[k][n] = p.color
        this.meshes[k].setColorAt(n, this.c.setHex(p.color))
        this.tinted[k] = true
      }
      this.counts[k] = n + 1
    }
  }

  /** End a frame: publish the counts and the changed buffers. */
  end(): void {
    this.meshes.forEach((mesh, k) => {
      mesh.count = this.counts[k]
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor && this.tinted[k]) mesh.instanceColor.needsUpdate = true
      // Bounds are computed lazily when asked (a test, a raycast); culling is off, so nothing asks each frame.
      mesh.boundingBox = null
      mesh.boundingSphere = null
    })
  }

  /** Draw calls this frame (kinds with at least one instance). */
  get drawCalls(): number {
    return this.meshes.reduce((n, m) => n + (m.count > 0 ? 1 : 0), 0)
  }

  /** Triangles this frame, all instances. */
  get triangles(): number {
    return this.meshes.reduce((n, m) => n + triangles(m.geometry) * m.count, 0)
  }

  dispose(): void {
    for (const m of this.meshes) m.dispose()
    for (const g of this.geos) g.dispose()
    for (const m of this.mats) m.dispose()
    this.ramp.dispose()
    this.group.clear()
  }
}

const _p = new Vector3()
const _q = new Quaternion()
const _s = new Vector3()
const _e = new Euler()

/** Each part's matrix at rest in body space, the look's girth and height applied. */
function restMatrices(parts: readonly PartPlacement[], w: number, h: number): Matrix4[] {
  return parts.map((p) =>
    new Matrix4().compose(_p.set(p.x * w, p.y * h, p.z * w), _q.setFromEuler(_e.set(p.tilt, 0, p.roll)), _s.set(p.sx * w, p.sy * h, p.sz * w)),
  )
}

/** Triangles one body with these parts costs. */
export function bodyTriangles(parts: readonly PartPlacement[]): number {
  const geos = partGeometries()
  const n = parts.reduce((sum, p) => sum + triangles(geos[p.part]), 0)
  for (const g of geos) g.dispose()
  return n
}
