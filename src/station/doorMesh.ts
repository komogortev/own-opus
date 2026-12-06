/**
 * The sliding doors' look, in their dresses (door roll-out 2026-12-05, Q84 / Q89): each door wears the dress of the
 * space it opens into (`doorDress.ts`): the station template, the 1920s dressing, or the public hall's glass.
 *
 *  - The frames are static: one `EntityWorld` (set `doors`, no colliders: the wall gaps and their colliders are the
 *    layout's), batched like every prop (one draw call per primitive × shader, colour per instance).
 *  - The leaves slide: their parts (boxes) are instances in one `InstancedMesh` per shader, rewritten only when a door
 *    moved (`SlidingDoors.version`). A sliding leaf is clipped to the part still in the opening, as before the roll-out
 *    (the doors stand in glass walls: there is no wall pocket to hide a leaf in): a part carried past the jamb is cut
 *    there or hidden.
 *  - The status lamp on the access panel is the one part that changes colour: green while the door opens to all who
 *    walk up, red while it admits no one or keyholders only (`DoorState.light`).
 */
import { BoxGeometry, BufferGeometry, Color, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshToonMaterial, Quaternion, Vector3, type Material, type Scene, type Texture } from 'three'
import { EntityWorld, createPalette, type Part, type Placement } from '@/entities'
import { clipLeafPart, doorLamp, doorLeaf, frameDef } from '@/entities/defs/doorDress'
import { PALETTE } from '@/render/palette'
import { PROP_LOOK_T2, chamferBoxGeometry, patchPropMaterial } from '@/render/propLook'
import { LEAF_TUCK, type SlidingDoors } from './SlidingDoors'
import { deckFloorY } from './sectorLayout'
import { doorLook, type DoorLook } from './doorDress'
import type { DoorSpec } from './doors'

/** A door's frame basis: the yaw that turns the frame's local x along the opening and its front (−z) out along `n`. */
export function frameYaw(spec: DoorSpec): { yaw: number; flip: boolean } {
  // local x → (cos yaw, −sin yaw); local −z → (−sin yaw, −cos yaw) = (t.z, −t.x) when local x = t
  const flip = spec.t[1] * spec.n[0] - spec.t[0] * spec.n[1] < 0
  const tx = flip ? -spec.t[0] : spec.t[0]
  const tz = flip ? -spec.t[1] : spec.t[1]
  return { yaw: Math.atan2(-tz, tx), flip }
}

const placementId = (spec: DoorSpec) => `door:${spec.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
const frameDefId = (look: DoorLook, spec: DoorSpec) => `door.frame.${look.dress}.${look.code?.label.toLowerCase() ?? 'plain'}.${spec.width}${spec.rule === 'locked' ? '.locked' : ''}`

interface LeafRec {
  door: number
  side: -1 | 1
  part: Part
}

const batchKey = (part: Part) => `${part.shader ?? 'toon'}|${part.opacity ?? 1}`

interface LeafBatch {
  mesh: InstancedMesh
  recs: LeafRec[]
}

export class DoorView {
  /** The leaves and the lamps (the frames are batches of `frames`, added to the scene by it). */
  readonly group = new Group()
  readonly frames: EntityWorld
  readonly looks: readonly DoorLook[]
  private readonly batches = new Map<string, LeafBatch>()
  private readonly lamps: InstancedMesh | null
  private readonly lampDoors: number[] = []
  private readonly lit: (string | null)[]
  private readonly yaws: number[]
  private readonly box = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  private readonly chamferBox = chamferBoxGeometry()
  private drawn = -1
  private readonly m = new Matrix4()
  private readonly local = new Matrix4()
  private readonly q = new Quaternion()
  private readonly p = new Vector3()
  private readonly s = new Vector3()
  private readonly up = new Vector3(0, 1, 0)
  private readonly color = new Color()

  constructor(
    readonly doors: SlidingDoors,
    private readonly gradient: Texture,
    scene: Scene,
  ) {
    const specs = doors.doors.map((d) => d.spec)
    this.looks = specs.map((s) => doorLook(s))
    this.yaws = specs.map((s) => frameYaw(s).yaw)
    this.lit = specs.map(() => null)

    // the frames: one def per dress × section label × width × locked
    const defs = new Map<string, ReturnType<typeof frameDef>>()
    const placements: Placement[] = []
    specs.forEach((s, i) => {
      const look = this.looks[i]!
      const id = frameDefId(look, s)
      const locked = s.rule === 'locked'
      if (!defs.has(id)) defs.set(id, frameDef(id, look.dress, { width: s.width, code: look.code, alarm: locked, locked }))
      placements.push({ id: placementId(s), def: id, set: 'doors', at: [s.x, deckFloorY(s.deck), s.z], yaw: this.yaws[i]! })
    })
    this.frames = new EntityWorld({ scene, palette: createPalette({ slots: PALETTE, ramp: gradient }), defs: [...defs.values()], look: PROP_LOOK_T2 })
    this.frames.build(placements)

    // the leaves: every part of both shut leaves, in the frame's coordinates, one batch per shader × opacity
    const recs = new Map<string, LeafRec[]>()
    specs.forEach((s, i) => {
      const look = this.looks[i]!
      for (const side of [-1, 1] as const) {
        for (const part of doorLeaf(look.dress, { side, half: s.width / 2, tuck: LEAF_TUCK, fire: false, code: look.code, locked: s.rule === 'locked' })) {
          if (part.prim.kind !== 'box') throw new Error(`door ${s.id}: leaf part ${part.name} is not a box (the view slides boxes only)`)
          const key = batchKey(part)
          recs.set(key, [...(recs.get(key) ?? []), { door: i, side, part }])
        }
      }
    })
    for (const [key, list] of recs) {
      const b = this.makeBatch(key, list)
      list.forEach((r, k) => b.mesh.setColorAt(k, this.color.set(PALETTE[r.part.slot as keyof typeof PALETTE])))
      b.mesh.instanceColor!.needsUpdate = true
    }

    // the status lamps: one unlit batch, coloured by each door's light
    specs.forEach((s, i) => {
      if (doorLamp(this.looks[i]!.dress, s.width)) this.lampDoors.push(i)
    })
    if (this.lampDoors.length) {
      const lamps = new InstancedMesh(this.box, new MeshBasicMaterial(), this.lampDoors.length) // white material: the colour is per instance
      lamps.name = 'station:door-lamps'
      lamps.frustumCulled = false
      this.lampDoors.forEach((i, k) => {
        const s = specs[i]!
        const l = doorLamp(this.looks[i]!.dress, s.width)!
        lamps.setMatrixAt(k, this.place(s, i, l.at, l.size))
        lamps.setColorAt(k, this.color.set(PALETTE['tmpl.glow.green']))
      })
      this.lamps = lamps
      this.group.add(lamps)
    } else this.lamps = null
    this.update()
  }

  private makeBatch(key: string, recs: LeafRec[]): LeafBatch {
    const part = recs[0]!.part
    const shader = part.shader ?? 'toon'
    let mat: Material
    let geo: BufferGeometry = this.box
    if (shader === 'glass') mat = new MeshBasicMaterial({ transparent: true, opacity: part.opacity ?? 1, depthWrite: false })
    else if (shader === 'unlit') mat = new MeshBasicMaterial() // white: the colour is per instance
    else if ((part.opacity ?? 1) < 1) mat = new MeshToonMaterial({ gradientMap: this.gradient, transparent: true, opacity: part.opacity!, depthWrite: false })
    else {
      // shut leaves read as the gallery's: the prop look's chamfered box
      const toon = new MeshToonMaterial({ gradientMap: this.gradient })
      patchPropMaterial(toon, PROP_LOOK_T2, { chamfered: true })
      mat = toon
      geo = this.chamferBox
    }
    const mesh = new InstancedMesh(geo, mat, recs.length)
    mesh.name = `station:door-leaves:${key}`
    mesh.frustumCulled = false
    mesh.renderOrder = mat.transparent ? 2 : 0
    const b = { mesh, recs }
    this.batches.set(key, b)
    this.group.add(mesh)
    return b
  }

  /** The world matrix of a box `size` with its base centre at `at` in door `i`'s frame coordinates. */
  private place(spec: DoorSpec, i: number, at: readonly [number, number, number], size: readonly [number, number, number]): Matrix4 {
    this.q.setFromAxisAngle(this.up, this.yaws[i]!)
    this.p.set(spec.x, deckFloorY(spec.deck), spec.z)
    this.m.compose(this.p, this.q, this.s.set(1, 1, 1))
    this.local.makeScale(size[0], size[1], size[2]).setPosition(at[0], at[1], at[2])
    return this.m.multiply(this.local)
  }

  /** Redraws the leaves if any door moved since the last call; recolours a lamp whose light changed. */
  update(): void {
    this.doors.doors.forEach((d, i) => {
      if (d.light === this.lit[i] || !this.lamps) return
      this.lit[i] = d.light
      const k = this.lampDoors.indexOf(i)
      if (k < 0) return
      this.lamps.setColorAt(k, this.color.set(PALETTE[d.light === 'locked' || d.light === 'keys' ? 'tmpl.glow.red' : 'tmpl.glow.green']))
      this.lamps.instanceColor!.needsUpdate = true
    })
    if (this.drawn === this.doors.version) return
    this.drawn = this.doors.version
    // a hidden part: a speck, never a zero scale (the chamfer shader divides by the scale: 0 / 0 is NaN)
    const hidden = new Matrix4().makeScale(1e-4, 1e-4, 1e-4)
    for (const b of this.batches.values()) {
      b.recs.forEach((r, k) => {
        const d = this.doors.doors[r.door]!
        const half = d.spec.width / 2
        const span = clipLeafPart(r.part, r.side, half * d.open, half + LEAF_TUCK)
        if (!span) return b.mesh.setMatrixAt(k, hidden)
        const { at, size } = r.part
        b.mesh.setMatrixAt(k, this.place(d.spec, r.door, [(r.side * (span[0] + span[1])) / 2, at[1], at[2]], [span[1] - span[0], size[1], size[2]]))
      })
      b.mesh.instanceMatrix.needsUpdate = true
    }
  }

  dispose(): void {
    this.frames.dispose()
    for (const b of this.batches.values()) {
      ;(b.mesh.material as Material).dispose()
      b.mesh.dispose()
    }
    if (this.lamps) {
      ;(this.lamps.material as Material).dispose()
      this.lamps.dispose()
    }
    this.box.dispose()
    this.chamferBox.dispose()
  }
}

