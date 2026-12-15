/**
 * Draws the crowd and the lift (station slice 2). Bodies are the profiled figures of `src/characters` (figures v2),
 * instanced: one `FigureBatch` holds every pawn, one draw call per part kind (torso, pelvis, limbs, sleeve and hem
 * flares, head, hair, hands, shoes, hat crown and brim, the boxy details), all per-instance tinted. What a body looks
 * like is its pawn's generated `look`; where its parts sit is `bodyParts`, the layout the player's figure uses too.
 * Motion lives in the render loop (theme: no clips): a walk bob and lean, legs and arms swinging about their joints,
 * a sitter's legs folded. Close up (≤ `TAG_RANGE` of the viewer) the nearest people carry a name tag. The lift: the car
 * floor and two sliding door leaves per deck. [proposal 2026-12-02] proportions and colours; owner's eye pending.
 */
import { BoxGeometry, Group, Matrix4, Mesh, MeshToonMaterial, type Texture, type Vector3 } from 'three'
import type { CharacterLook } from '@/characters/generate'
import { FigureBatch, bodyParts, limbPose, walkPose, bowLean, SEAT_SINK, type JointAngles, type PartPlacement } from '@/characters/figure'
import { NameTags } from '@/characters/NameTags'
import { LIFT_CAR, LIFT_DOOR_Z, LIFT_REAR_DOOR_Z } from '../Lift'
import { LIFT_DOOR, LIFT_REAR_DECKS, deckFloorY } from '../sectorLayout'
import type { StationCrowd } from './crowd'

const CAPACITY = 256

export class CrowdView {
  readonly group = new Group()
  private readonly bodies = new FigureBatch(CAPACITY)
  private readonly tags = new NameTags()
  private readonly car: Mesh
  private readonly leaves: Mesh[] = []
  private readonly box = new BoxGeometry(1, 1, 1)
  /** A pawn's look never changes: its part list is worked out once. */
  private readonly parts = new WeakMap<CharacterLook, PartPlacement[]>()
  private readonly mats: MeshToonMaterial[]
  private readonly root = new Matrix4()
  private readonly tip = new Matrix4()
  private readonly angles = {} as JointAngles

  constructor(
    readonly crowd: StationCrowd,
    gradient: Texture,
  ) {
    const toon = (color: number) => new MeshToonMaterial({ color, gradientMap: gradient })
    this.mats = [toon(0x94a3b8), toon(0xb8c2cf)]
    this.group.add(this.bodies.group)
    this.group.add(this.tags.group)
    const c = LIFT_CAR
    this.car = new Mesh(this.box, this.mats[0])
    this.car.name = 'lift:car'
    this.car.scale.set(c.x1 - c.x0, 0.3, c.z1 - c.z0)
    this.group.add(this.car)
    for (const d of crowd.lift.opts.decks)
      for (const z of LIFT_REAR_DECKS.includes(d) ? [LIFT_DOOR_Z, LIFT_REAR_DOOR_Z] : [LIFT_DOOR_Z])
        for (const side of [-1, 1]) {
          const leaf = new Mesh(this.box, this.mats[1])
          leaf.name = z === LIFT_DOOR_Z ? `lift:door-${d}` : `lift:door-${d}-south`
          leaf.scale.set(LIFT_DOOR / 2, 3, 0.08)
          leaf.userData = { deck: d, side, z }
          this.leaves.push(leaf)
          this.group.add(leaf)
        }
  }

  /** Once per rendered frame; `viewer` (his position) decides who gets a name tag. */
  update(viewer?: Vector3, camera?: Vector3): void {
    const pawns = this.crowd.pawns
    const n = Math.min(pawns.length, CAPACITY)
    this.bodies.begin()
    for (let i = 0; i < n; i++) {
      const pw = pawns[i]
      const w = pw.walker
      const look = pw.look
      let parts = this.parts.get(look)
      if (!parts) this.parts.set(look, (parts = bodyParts(look)))
      const speed = Math.hypot(w.velocity.x, w.velocity.z)
      const { bob, lean } = walkPose(speed, w.distanceWalked)
      const sink = pw.seated ? SEAT_SINK * look.height : 0
      const q = w.orientation
      this.root.makeRotationFromQuaternion(q).setPosition(w.position.x, w.position.y - w.footOffset + bob * look.height - sink, w.position.z)
      this.root.multiply(this.tip.makeRotationX(lean + bowLean(pw.age - pw.bowAt)))
      this.bodies.add(look, parts, this.root, limbPose(speed, w.distanceWalked, pw.seated, this.angles))
    }
    this.bodies.end()
    this.tags.update(pawns, viewer, camera)
    // The lift.
    const lift = this.crowd.lift
    const c = LIFT_CAR
    this.car.position.set((c.x0 + c.x1) / 2, lift.carY - 0.15, (c.z0 + c.z1) / 2)
    for (const leaf of this.leaves) {
      const { deck, side, z } = leaf.userData as { deck: number; side: number; z: number }
      const open = deck === lift.deck && lift.phase !== 'moving' ? lift.door : 0
      leaf.position.set(side * (LIFT_DOOR / 4 + (open * LIFT_DOOR) / 2), deckFloorY(deck) + 1.5, z)
    }
  }

  /** Draw calls this frame: the bodies' part kinds in use, the car and the door leaves. */
  get drawCalls(): number {
    return this.bodies.drawCalls + 1 + this.leaves.length
  }

  /** The bodies' triangles this frame (all instances, one pass). */
  get bodyTriangles(): number {
    return this.bodies.triangles
  }

  dispose(): void {
    this.bodies.dispose()
    this.tags.dispose()
    this.box.dispose()
    for (const m of this.mats) m.dispose()
    this.group.clear()
  }
}
