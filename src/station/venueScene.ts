/**
 * Venue runtime, scene side (EPISODES §3e): the `VenueStage` the EpisodeDirector drives, inside
 * `StationLayer`. Gates: colliders by id (`VenueColliders`) + a drawn panel per gate (closed = red,
 * open = faint green). Dressings: one InstancedMesh per dressing set, shown while its slot wears it,
 * its colliding props added to the interior world.
 */
import type { DetailGrade } from './rooms/types'
import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshBasicMaterial, MeshToonMaterial, Quaternion, Vector3, type Material, type Scene, type Texture } from 'three'
import type { StationPhysics } from './StationPhysics'
import { SECTOR_BOXES, boxQuat, type SectorBox } from './sectorLayout'
import { DRESSINGS, DRESSING_DEFAULTS, type DressingBox } from './venueDressings'
import type { VenueStage } from './venueDirector'
import { GATE_SETS, VenueColliders, gateBoxes, type GateSetId } from './venueGates'

const m4 = new Matrix4()
const q = new Quaternion()
const p = new Vector3()
const s = new Vector3()

function writeBoxes(mesh: InstancedMesh, boxes: readonly SectorBox[]): void {
  boxes.forEach((b, i) => {
    p.set(...b.center)
    const bq = boxQuat(b)
    q.set(bq.x, bq.y, bq.z, bq.w)
    s.set(b.half[0] * 2, b.half[1] * 2, b.half[2] * 2)
    mesh.setMatrixAt(i, m4.compose(p, q, s))
  })
  mesh.count = boxes.length
  mesh.instanceMatrix.needsUpdate = true
  mesh.computeBoundingSphere()
}

/** A body's capsule: its centre, feet height and centre-to-feet distance (a `StationWalker`). */
export interface Occupant {
  position: { x: number; z: number }
  feetY: number
  footOffset: number
}

/** Horizontal clearance kept round his capsule's axis: the capsule's radius and a small margin, m. */
const BODY_CLEAR = 0.4

/** The (axis-aligned) box reaches into his capsule: nearer than `BODY_CLEAR` in plan, and between head and feet. */
function overlaps(b: SectorBox, him: Occupant): boolean {
  const dx = Math.max(Math.abs(him.position.x - b.center[0]) - b.half[0], 0)
  const dz = Math.max(Math.abs(him.position.z - b.center[2]) - b.half[2], 0)
  return Math.hypot(dx, dz) < BODY_CLEAR && b.center[1] + b.half[1] > him.feetY + 0.05 && b.center[1] - b.half[1] < him.feetY + 2 * him.footOffset
}

export class VenueScene implements VenueStage {
  readonly colliders: VenueColliders
  gateSet: GateSetId | null = null
  /** Slot volume → dressing id worn (null = bare). */
  readonly worn: Record<string, string | null> = {}
  /** His body, when the scene has one: the street never turns solid inside it (playtest C3). */
  occupant?: () => Occupant
  private readonly geo = new BoxGeometry(1, 1, 1)
  private readonly materials: Material[] = []
  private readonly dressingMeshes = new Map<string, InstancedMesh[]>()
  private readonly closedMesh: InstancedMesh
  private readonly openMesh: InstancedMesh
  private readonly gates: Map<string, SectorBox>

  constructor(
    physics: StationPhysics,
    private readonly scene: Scene,
    gradient: Texture,
    /** The detail grade: at 'base' the boxes a room skin covers are not drawn (they still collide). Tests default to all drawn. */
    private readonly grade: DetailGrade = 'prototype',
  ) {
    this.colliders = new VenueColliders(physics)
    this.gates = gateBoxes(SECTOR_BOXES)
    const closedMat = new MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.6, depthWrite: false })
    const openMat = new MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.12, depthWrite: false })
    this.materials.push(closedMat, openMat)
    this.closedMesh = new InstancedMesh(this.geo, closedMat, this.gates.size)
    this.openMesh = new InstancedMesh(this.geo, openMat, this.gates.size)
    this.closedMesh.name = 'venue:gates-closed'
    this.openMesh.name = 'venue:gates-open'
    this.closedMesh.renderOrder = this.openMesh.renderOrder = 1
    scene.add(this.closedMesh, this.openMesh)

    const c = new Color()
    for (const d of Object.values(DRESSINGS)) {
      // Solid boxes in one toon mesh; glass boxes (with `opacity`) in one translucent mesh drawn after.
      const meshes: InstancedMesh[] = []
      const drawn = this.grade === 'base' ? d.boxes.filter((b) => !b.skinned) : d.boxes
      const solid = drawn.filter((b) => b.opacity === undefined)
      const glass = drawn.filter((b) => b.opacity !== undefined)
      for (const [boxes, isGlass] of [[solid, false], [glass, true]] as const) {
        if (!boxes.length) continue
        const mat = isGlass
          ? new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: boxes[0].opacity!, depthWrite: false })
          : new MeshToonMaterial({ color: 0xffffff, gradientMap: gradient })
        this.materials.push(mat)
        const mesh = new InstancedMesh(this.geo, mat, boxes.length)
        mesh.name = `venue:dressing:${d.id}${isGlass ? ':glass' : ''}`
        writeBoxes(mesh, boxes)
        boxes.forEach((b: DressingBox, i) => mesh.setColorAt(i, c.set(b.color)))
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
        if (isGlass) mesh.renderOrder = 1
        mesh.visible = false
        meshes.push(mesh)
        scene.add(mesh)
      }
      this.dressingMeshes.set(d.id, meshes)
    }
    // Before any episode: every gate open, the default dressings.
    this.applyGateSet('open')
    for (const [slot, id] of Object.entries(DRESSING_DEFAULTS)) this.setDressing(slot, id)
  }

  applyGateSet(set: GateSetId): void {
    this.gateSet = set
    this.colliders.setClosedGates(GATE_SETS[set])
    const closed = new Set(GATE_SETS[set])
    writeBoxes(this.closedMesh, [...this.gates.entries()].filter(([id]) => closed.has(id)).map(([, b]) => b))
    writeBoxes(this.openMesh, [...this.gates.entries()].filter(([id]) => !closed.has(id)).map(([, b]) => b))
  }

  /** Repaints one of a dressing's solid boxes (index among its solid boxes): the Zoo's button cap lights on yes. */
  paintBox(dressingId: string, index: number, color: number): void {
    const m = this.dressingMeshes.get(dressingId)?.find((x) => !x.name.endsWith(':glass'))
    if (!m || index < 0 || index >= m.count) return
    m.setColorAt(index, new Color(color))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }

  /** Lowers a worn dressing's drawing by `depth` m (the Zoo's walls rolling into the floor); colliders are unchanged. */
  sinkDressing(dressingId: string, depth: number): void {
    for (const m of this.dressingMeshes.get(dressingId) ?? []) m.position.y = -depth
  }

  setDressing(volumeId: string, dressingId: string | null): void {
    const d = dressingId ? DRESSINGS[dressingId] : null
    if (d && d.volume !== volumeId) throw new Error(`dressing '${dressingId}' belongs to ${d.volume}, not ${volumeId}`)
    const prev = this.worn[volumeId]
    if (prev === dressingId) return
    if (prev) for (const m of this.dressingMeshes.get(prev)!) (m.visible = false), (m.position.y = 0)
    if (d) for (const m of this.dressingMeshes.get(d.id)!) (m.visible = true), (m.position.y = 0)
    this.worn[volumeId] = dressingId
    // The street comes back round him after the Zoo: a prop that would turn solid inside him stays walk-through until
    // the street is next put up. Only the street: the Zoo's walls hold him wherever he stands.
    const him = d?.id === 'street' ? this.occupant?.() : undefined
    this.colliders.setGroup(`dressing:${volumeId}`, d ? (him ? d.boxes.filter((b) => !overlaps(b, him)) : d.boxes) : null)
    this.colliders.commit()
  }

  /** Instances drawn by the venue layer (dressings worn + gate panels). */
  get drawnBoxes(): number {
    let n = this.closedMesh.count + this.openMesh.count
    for (const m of [...this.dressingMeshes.values()].flat()) if (m.visible) n += m.count
    return n
  }

  dispose(): void {
    for (const m of [this.closedMesh, this.openMesh, ...[...this.dressingMeshes.values()].flat()]) {
      this.scene.remove(m)
      m.dispose()
    }
    this.geo.dispose()
    for (const m of this.materials) m.dispose()
  }
}
