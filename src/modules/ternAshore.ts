/**
 * PLAN S4 H4.5 (`docs/plans/s4-handover.md`): out of the landed Tern and back in. Owner 2026-12-12, after flying
 * touchdown: "it seems i landed but cannot leave the ship".
 *
 * Landed, leaving the helm puts him on the ground at the foot of her starboard board (the one up to the starboard iris,
 * the door that mates with dock 3), on the surface layer's walker: point gravity, up radial. Her decks and both boards
 * become fixed boxes in the surface physics at her landed pose (`ternDeckBoxes`, the berth's walk boxes without the
 * collar), so he walks round her, up the board, in through the iris and on to the bed, where the interact key retakes
 * the helm (`TernHelm.take`). The station's rig holds this slot: the surface chase (`SurfacePawn`), its mount taken
 * from the planet's body frame into station metres, so the station scene's passes draw it as at the helm.
 *
 * While he is out she stays landed: each fixed step her pilot steps with no input (her ground hold), as at the helm.
 */
import { Quaternion, Vector3 } from 'three'
import type { EntityDef } from '@/entities/types'
import type { BenchPilot } from '@/forge/pilot'
import { makeMount, type CameraMount, type RigInput, type Slottable } from '@/player/CameraRig'
import { partObb, ternDeckBoxes, ternLandedSkip, ternSparBoxes } from '@/station/ternWalk'
import type { DescentView } from './descentView'
import type { ClosePass } from '@/station/outsideView'
import type { SurfacePawn } from '@/layers/surface/SurfacePawn'

type V3 = [number, number, number]

/** Her landed decks' key in the surface physics. */
export const TERN_DECKS_KEY = 'tern-decks'
/** Her sail spars' boxes in the surface physics while he is out (owner 2026-12-14: "Add colliders to them"). */
export const TERN_SPARS_KEY = 'tern-spars'
/** The board he steps out by: the starboard one, up to the starboard iris (`discR`). */
export const STEP_OUT_BOARD = 'rampR'
/** How far out from the board's foot he stands, m (along her starboard, on the ground) [proposal]. */
export const STEP_OUT_M = 0.4

/**
 * Ground under the step-out point no higher than this above sea level is water, m: he may not step out (owner
 * 2026-12-13, "Yes, both": refuse leaving the helm over water; no standing on it, swimming out of scope). The surface
 * reads sea level where the sea covers the ground.
 */
export const WATER_EPS_M = 0.05

const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }

/** The board's foot (the low end of its top face, centred across it) and its outward way, def metres. */
export function boardFoot(def: EntityDef, board = STEP_OUT_BOARD): { foot: Vector3; out: Vector3 } {
  const part = def.parts.find((p) => p.name === board)
  if (!part) throw new Error(`tern ashore: no board ${board}`)
  const b = partObb(part)
  const ax = new Vector3(1, 0, 0).applyQuaternion(b.quat)
  const ay = new Vector3(0, 1, 0).applyQuaternion(b.quat)
  const end1 = b.center.clone().addScaledVector(ax, b.half.x)
  const end2 = b.center.clone().addScaledVector(ax, -b.half.x)
  const low = end1.y < end2.y ? end1 : end2
  const top = ay.y >= 0 ? ay : ay.negate()
  const foot = low.addScaledVector(top, b.half.y)
  const out = new Vector3(foot.x - b.center.x, 0, foot.z - b.center.z).normalize()
  return { foot, out }
}

/** The surface chase is a slot holder by shape (layers cannot import the rig's types): held to it here. */
export const surfacePawnSlot = (p: SurfacePawn): Slottable => p

export class TernAshore implements Slottable {
  readonly slotId = 'tern-ashore'
  /** He is out of her (this holds the slot). */
  on = false
  /** Her body-frame pose when he stepped out (her decks are placed there). */
  readonly herPosition = new Vector3()
  readonly herQuaternion = new Quaternion()
  private readonly mount = makeMount()
  /** His claim on the surface physics' origin while he is out (PLAN shared-frame A1). */
  private releaseOrigin: (() => void) | undefined
  private readonly ashoreOrigin = () => this.surface.walker.position
  private readonly tmp = new Vector3()
  private readonly inv = new Quaternion()

  constructor(
    readonly view: DescentView,
    private readonly pilot: BenchPilot,
    private readonly def: EntityDef,
    private readonly doors: readonly { name: string }[],
    /** The sails as posed now (`TernBerthMount.sparPose`); none: the def's own (folded). */
    private readonly sparPose?: () => { key: string; placement: ReadonlyMap<string, { at: readonly number[]; rot: readonly number[] }> } | undefined,
  ) {}

  /** The pose key her spar boxes were last built at. */
  private sparKey: string | undefined

  /** Her spars' boxes at her landed pose and the sails' pose now; rebuilt only when the sails moved. */
  private placeSpars(): void {
    const sp = this.sparPose?.()
    const key = sp?.key ?? 'def'
    if (key === this.sparKey) return
    const physics = this.surface.physics
    if (this.sparKey !== undefined) physics.removeBoxes(TERN_SPARS_KEY)
    physics.addBoxes(TERN_SPARS_KEY, ternSparBoxes(this.def, { position: this.herPosition.toArray(), quaternion: this.herQuaternion.toArray() }, sp?.placement))
    this.sparKey = key
  }

  private get surface() {
    return this.view.surface
  }

  /** A def point at her landed pose, planet-body metres (into `out`). */
  fromDef(p: readonly number[], out = new Vector3()): Vector3 {
    return out.set(p[0]!, p[1]!, p[2]!).applyQuaternion(this.herQuaternion).add(this.herPosition)
  }

  /** A planet-body point in her def frame (into `out`). */
  toDef(p: Vector3, out = new Vector3()): Vector3 {
    return out.copy(p).sub(this.herPosition).applyQuaternion(this.inv.copy(this.herQuaternion).invert())
  }

  /** His feet, planet-body metres. */
  feet(out = new Vector3()): Vector3 {
    const w = this.surface.walker
    return out.copy(w.position).addScaledVector(w.up, -w.footOffset)
  }

  /** Where he stands stepping out, planet-body metres: the board's foot, `STEP_OUT_M` out from it. */
  stepOutPoint(out = new Vector3()): Vector3 {
    const { foot, out: way } = boardFoot(this.def)
    return this.fromDef(foot.addScaledVector(way, STEP_OUT_M).toArray(), out)
  }

  /** Refuse stepping out over water (owner 2026-12-13). Off = the known positive: the first build stood him on the sea. */
  refuseWater = true

  /** Landed on the sea: the ground under where he would stand is the sea's surface (an airless body has none, H4.6b). */
  overWater(): boolean {
    if (this.surface.spec?.airless) return false
    if (!this.on) this.view.herPose(this.herPosition, this.herQuaternion)
    const d = this.stepOutPoint().normalize()
    const desc = this.surface.desc
    return desc.surfaceRadiusAt(d) - desc.radius <= WATER_EPS_M
  }

  /** Out of her: only landed, and not over water. Returns whether he stepped out. */
  out(): boolean {
    if (this.on || !this.pilot.ship.landed) return false
    if (this.refuseWater && this.overWater()) return false
    const s = this.surface
    this.view.herPose(this.herPosition, this.herQuaternion)
    const at = this.stepOutPoint()
    const { out: way } = boardFoot(this.def)
    const heading = way.applyQuaternion(this.herQuaternion) // out from her, to see the ground ahead
    s.walker.placeAt(at.clone().normalize(), heading, 0.05)
    // the origin's one owner (PLAN shared-frame A1): him, out; on him now (0.4 m off her board), so her decks' float32
    // offsets stay small (before A1: rebased on her here, then followed him in `applyInput`)
    this.releaseOrigin = s.physics.claimOrigin('ashore', this.ashoreOrigin)
    s.physics.settleOrigin(0)
    s.physics.addBoxes(TERN_DECKS_KEY, ternDeckBoxes(this.def, { position: this.herPosition.toArray(), quaternion: this.herQuaternion.toArray() }, ternLandedSkip(this.doors)))
    this.sparKey = undefined
    this.placeSpars()
    s.pawn.snapCamera()
    s.pawn.heldSteps = 0
    this.view.focus = () => s.walker.position
    this.on = true // his body is drawn in the station's close pass, with her (`closePass`), not in the near pass
    return true
  }

  /** Back aboard (the helm retaken): her decks leave the surface physics, his body the near pass. */
  back(): void {
    if (!this.on) return
    this.surface.physics.removeBoxes(TERN_DECKS_KEY)
    if (this.sparKey !== undefined) this.surface.physics.removeBoxes(TERN_SPARS_KEY)
    this.sparKey = undefined
    this.releaseOrigin?.()
    this.releaseOrigin = undefined
    this.view.focus = undefined
    this.on = false
  }

  /** One fixed step: she holds her ground, he walks (held until full-detail ground is under him). */
  applyInput(input: RigInput, dt: number): void {
    this.pilot.applyInput(IDLE, dt)
    const s = this.surface
    s.physics.settleOrigin() // his claim rules (PLAN shared-frame A1); her sweep in the step above asked the same
    if (this.on) this.placeSpars() // the sails still moving as he stepped out
    s.pawn.applyInput(input, dt)
  }

  look(dx: number, dy: number): void {
    this.surface.pawn.look(dx, dy)
  }

  zoom(): void {}

  /** The surface chase in station metres (the station's rig writes its camera; the near pass takes it back). */
  cameraMount(out: CameraMount, dtFrame: number): CameraMount {
    const s = this.surface
    s.syncFigure() // once per rendered frame: his body where the walker is
    const m = s.pawn.cameraMount(this.mount, dtFrame)
    this.view.bodyToStation(out.position.copy(m.position))
    this.view.bodyToStation(out.target.copy(m.target))
    this.view.bodyToStation(out.up.copy(m.up), true)
    return out
  }

  /**
   * The station's close pass (`OutsideView.close`): his body, moved for the draw from the surface scene into the pass's
   * scene at its place in station metres, so her hull and he share one depth buffer (review of H4.5: drawn in the near
   * pass, under her outside pass, her hull painted over him).
   */
  readonly closePass: ClosePass = {
    extras: (scene) => {
      const fig = this.surface.figure?.group
      if (!fig) return () => {}
      const parent = fig.parent
      const p = this.tmp.copy(fig.position)
      const q = this.qKeep.copy(fig.quaternion)
      const shown = fig.visible
      scene.add(fig)
      this.view.bodyToStation(fig.position)
      this.view.bodyToStationQ(fig.quaternion)
      fig.visible = true
      fig.updateMatrixWorld(true)
      return () => {
        fig.position.copy(p)
        fig.quaternion.copy(q)
        fig.visible = shown
        parent?.add(fig)
        fig.updateMatrixWorld(true)
      }
    },
  }
  private readonly qKeep = new Quaternion()

  /** His feet in her def frame (the helm's reach and her doors read it as at the berth). */
  feetInDef(out = new Vector3()): Vector3 {
    return this.toDef(this.feet(this.tmp), out)
  }
}

export type { V3 }
