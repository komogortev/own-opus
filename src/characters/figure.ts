/**
 * The body, one layout for everyone (figures v2, 2026-12-04; v1 replaced "the player is still an orange pill").
 * Profiled, faceted parts in code (`shapes.ts`), laid out per look (`layout.ts`), posed in the render loop
 * (`pose.ts`), drawn instanced per part kind (`batch.ts`). The crowd fills one batch with every pawn
 * (`station/npc/CrowdView.ts`); the player is a batch of one built from the same parts, so the two cannot drift apart.
 */
import { Group, Matrix4, type Texture } from 'three'
import { lookOf, type CharacterLook } from './generate'
import { NAMED_CAST } from './cast'
import { bodyParts, type PartPlacement } from './layout'
import { FigureBatch } from './batch'
import { limbPose, walkPose, type JointAngles } from './pose'

export { HEAD_Y, HAIR, bodyParts, type PartPlacement } from './layout'
export { STRIDE, walkPose, limbPose, type JointAngles } from './pose'
export { FigureBatch, bodyTriangles } from './batch'

/** A seated body sinks by this fraction of its height (a bench at the Concert): the hips come down to the seat `[proposal]`. */
export const SEAT_SINK = 0.22
/** The maker's bow, s: down and back up. */
export const BOW_S = 1.8

/** The bow's lean (radians about x, forward negative) `t` s after it began; 0 outside the bow. */
export function bowLean(t: number): number {
  return t > 0 && t < BOW_S ? -0.65 * Math.sin((Math.PI * t) / BOW_S) : 0
}

/**
 * His body: the subject's generated look (`cast.ts`), as the station and the surface draw him. The scene hands in its
 * toon ramp (the layers' `body` signature); figures draw with their own two-step ramp, so it is not used.
 */
export function subjectFigure(_sceneRamp: Texture, footOffset: number): Figure {
  return new Figure(lookOf(NAMED_CAST.subject), footOffset, 'player')
}

/** What a figure reads from its walker each frame. */
export interface FigureWalker {
  readonly velocity: { x: number; z: number }
  readonly distanceWalked: number
}

/**
 * One body, a batch of one. `group` is placed where the walker's capsule centre is, oriented like the walker; the body
 * inside stands `footOffset` below it, on the feet.
 */
export class Figure {
  readonly group = new Group()
  readonly parts: readonly PartPlacement[]
  /** The body's last pose: its feet's height in the group (−footOffset + bob) and its lean. */
  bodyY: number
  lean = 0
  private readonly batch: FigureBatch
  private readonly root = new Matrix4()
  private readonly tip = new Matrix4()
  private readonly angles = {} as JointAngles

  constructor(
    readonly look: CharacterLook,
    private readonly footOffset: number,
    name = 'figure',
  ) {
    this.group.name = name
    this.parts = bodyParts(look)
    this.batch = new FigureBatch(1, name)
    this.group.add(this.batch.group)
    this.bodyY = -footOffset
    this.update({ velocity: { x: 0, z: 0 }, distanceWalked: 0 })
  }

  /** Draw calls the figure costs (one per part kind it wears). */
  get drawCalls(): number {
    return this.batch.drawCalls
  }

  get triangles(): number {
    return this.batch.triangles
  }

  /** Once per rendered frame, after the group took the walker's position and orientation. */
  update(w: FigureWalker): void {
    const speed = Math.hypot(w.velocity.x, w.velocity.z)
    const { bob, lean } = walkPose(speed, w.distanceWalked)
    this.bodyY = -this.footOffset + bob * this.look.height
    this.lean = lean
    this.root.makeTranslation(0, this.bodyY, 0).multiply(this.tip.makeRotationX(lean))
    this.batch.begin()
    this.batch.add(this.look, this.parts, this.root, limbPose(speed, w.distanceWalked, false, this.angles))
    this.batch.end()
  }

  /** How solid the body is drawn, 0..1; at 0 it is not drawn at all. */
  setOpacity(a: number): void {
    this.group.visible = a > 0
    if (a > 0) this.batch.setOpacity(a)
  }

  dispose(): void {
    this.batch.dispose()
    this.group.clear()
  }
}
