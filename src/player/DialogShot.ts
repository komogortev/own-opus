/**
 * The dialog camera (INBOX 5e9a1c37; track P spec P5, polish pass 2026-12-04). A conversation takes the camera slot
 * (`docs/ENTITIES.md` §2a: the rig has one slot, the pawn fills it by default) and frames the speaker and him: an
 * over-the-shoulder two-shot from behind his shoulder, looking at the speaker's head, eased in by the rig; on close
 * the slot goes back to the pawn and the rig eases back to the chase camera. The player stands still while a dialog is
 * open (the module clears input), so this holder takes no input. Framing numbers `[proposal]`: tuned by eye in the pane.
 *
 * Dialogue pass 2026-12-05 (owner: "cinematic camera approach"): shot / reverse-shot. A question opens on the speaker,
 * over his shoulder (`SHOTS.over`), for as long as the caller says her line takes to read; then a quick cut to the
 * reverse (`SHOTS.reverse`: over her shoulder onto him) while his options are up; the next question in a chain cuts back
 * to her. Both shots keep the two heads apart and in the upper part of the frame, clear of the dialogue bar at the
 * bottom, and stay on one side of the line between them (the 180° rule). Shots are data; Spec A's CameraDirector
 * (`docs/specs/camera-control.md`) is not built.
 */
import { Vector3 } from 'three'
import type { CameraMount, RigInput, Slottable } from './CameraRig'

/**
 * A shot over one person's shoulder onto the other, m: `back` behind the near one, `side` out to the right of the line
 * from near to far, `up` from the near one's feet; the aim is `lookMix` of the way from the near head to the far one,
 * `aim` to the right and `drop` down (the heads ride above the frame's centre, clear of the bar). `eye`: head height.
 */
export interface ShotSpec { back: number; side: number; up: number; eye: number; lookMix: number; aim: number; drop: number }

/**
 * The two shots (tuned 2026-12-05 by projecting both heads at 1.2–4 m apart, fov 65°, 16:9: his head in the left third,
 * hers right of centre, both 0–0.25 above the centre line `[proposal]`). The reverse mirrors `side` and `aim`, so the
 * camera stays on the same side of the line between them.
 */
export const SHOTS = {
  over: { back: 0.9, side: 1.3, up: 1.7, eye: 1.55, lookMix: 0.6, aim: -0.4, drop: 0.35 },
  reverse: { back: 0.9, side: -1.3, up: 1.7, eye: 1.55, lookMix: 0.6, aim: 0.4, drop: 0.35 },
} as const satisfies Record<string, ShotSpec>
export type ShotKind = keyof typeof SHOTS
/** The over-the-shoulder shot onto the speaker (the name the first dialog camera used). */
export const TWO_SHOT = SHOTS.over
/** The rig's ease into and out of the conversation, s. */
export const DIALOG_EASE_S = 0.6
/** A cut between the shot and the reverse: a quick ease, s (0 would be a hard cut) `[proposal]`. */
export const CUT_EASE_S = 0.3
/** The longest a question stays on the speaker before the reverse, s (a long line is read on the reverse too). */
export const SPEAKER_MAX_S = 4
/** Letterbox bars while the conversation holds the camera (off: no bars) `[proposal]`. */
export const LETTERBOX = true

export type Feet = readonly [number, number, number] | { x: number; y: number; z: number }
const at = (f: Feet, out: Vector3) => (Array.isArray(f) ? out.set(f[0], f[1], f[2]) : out.copy(f as Vector3))

/** The shot over `near`'s shoulder onto `far` (both feet, station-local, +y up). */
export function shotFrom(near: Feet, far: Feet, spec: ShotSpec, out: CameraMount): CameraMount {
  const a = at(near, new Vector3())
  const b = at(far, new Vector3())
  const fwd = new Vector3(b.x - a.x, 0, b.z - a.z)
  if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, 1)
  fwd.normalize()
  const right = new Vector3(-fwd.z, 0, fwd.x)
  out.position.copy(a).addScaledVector(fwd, -spec.back).addScaledVector(right, spec.side)
  out.position.y = a.y + spec.up
  const nearHead = a.clone().setY(a.y + spec.eye)
  const farHead = b.clone().setY(b.y + spec.eye)
  out.target.lerpVectors(nearHead, farHead, spec.lookMix).addScaledVector(right, spec.aim)
  out.target.y -= spec.drop
  out.up.set(0, 1, 0)
  return out
}

/** Over his shoulder onto the speaker: him at `me` talking to `them`. */
export const twoShot = (me: Feet, them: Feet, out: CameraMount): CameraMount => shotFrom(me, them, SHOTS.over, out)
/** Over the speaker's shoulder onto him. */
export const reverseShot = (me: Feet, them: Feet, out: CameraMount): CameraMount => shotFrom(them, me, SHOTS.reverse, out)

/** One of the conversation's camera holders: framed from two live positions each frame. */
export class DialogShot implements Slottable {
  readonly slotId: string
  constructor(
    private readonly me: () => Feet,
    private readonly them: () => Feet | undefined,
    readonly kind: ShotKind = 'over',
  ) {
    this.slotId = kind === 'over' ? 'dialog' : 'dialog-reverse'
  }

  cameraMount(out: CameraMount): CameraMount {
    const them = this.them()
    if (!them) return out // the speaker is gone: hold the last framing until the slot goes back
    return this.kind === 'over' ? twoShot(this.me(), them, out) : reverseShot(this.me(), them, out)
  }

  applyInput(_input: RigInput, _dt: number): void {}
  look(): void {}
  zoom(): void {}
}

/** How long after walking up to someone a dialog that opens counts as theirs, s. */
export const TALK_WINDOW_S = 1.5
/** A dialog that closes and reopens within this keeps the shot (the interview asks its questions in a row), s. */
export const REOPEN_GRACE_S = 0.4

interface RigSlot { readonly slot: Slottable; setSlot(next: Slottable): void; easeS: number }

/**
 * When the slot changes hands: a dialog that opens just after he walked up to someone takes it; it goes back to the
 * pawn once the dialog has stayed closed for `REOPEN_GRACE_S`. A dialog with nobody walked up to (a prompt point, the
 * bed, meditate) keeps the chase camera. Inside the conversation: the shot on the speaker while her line is read
 * (`dialog(true, speakerS)`), then the reverse on him; each new question cuts back to her.
 */
export class DialogCamera {
  readonly shot: DialogShot
  readonly reverse: DialogShot
  private partner?: { id: string; at: number }
  private closedAt: number | null = null
  /** When the reverse comes, s; null: no cut pending. */
  private reverseAt: number | null = null
  /** The conversation took or gave back the camera (the letterbox bars). */
  onActive?: (on: boolean) => void
  /** Deny slice 1 capture beat (Q64, Q65): the shot on her is held for good; dialogs no longer move the camera. */
  private captured = false

  constructor(
    private readonly rig: RigSlot,
    private readonly pawn: Slottable,
    me: () => Feet,
    private readonly feetOf: (id: string) => Feet | undefined,
    private readonly now: () => number = () => performance.now() / 1000,
  ) {
    const them = () => (this.partner ? this.feetOf(this.partner.id) : undefined)
    this.shot = new DialogShot(me, them, 'over')
    this.reverse = new DialogShot(me, them, 'reverse')
  }

  get active(): boolean {
    return this.rig.slot === this.shot || this.rig.slot === this.reverse
  }

  /**
   * The capture beat (deny slice 1, Q65): he was disabled by `id`. The camera takes (or keeps) the shot over his
   * shoulder onto her and holds it for the rest of the scene, behind the end card; nothing gives the slot back.
   */
  capture(id: string): void {
    this.captured = true
    this.partner = { id, at: this.now() }
    this.reverseAt = this.closedAt = null
    if (this.active) return this.cut(this.shot)
    this.rig.easeS = DIALOG_EASE_S
    this.rig.setSlot(this.shot)
    this.onActive?.(true)
  }

  /** He walked up to `id` (the interact key's approach). */
  talkTo(id: string): void {
    this.partner = { id, at: this.now() }
  }

  /**
   * The choice dialog opened or closed. `speakerS`: how long the speaker's line holds the shot on her before the reverse
   * (capped at `SPEAKER_MAX_S`; absent: the reverse never comes, she keeps the frame).
   */
  dialog(open: boolean, speakerS?: number): void {
    if (this.captured) return
    if (!open) {
      if (this.active) this.closedAt = this.now()
      this.reverseAt = null
      return
    }
    this.closedAt = null
    this.reverseAt = speakerS === undefined ? null : this.now() + Math.min(SPEAKER_MAX_S, speakerS)
    if (this.active) return this.cut(this.shot) // the next question: back to her
    const p = this.partner
    if (!p || this.now() - p.at > TALK_WINDOW_S || !this.feetOf(p.id)) return void (this.reverseAt = null)
    this.rig.easeS = DIALOG_EASE_S
    this.rig.setSlot(this.shot)
    this.onActive?.(true)
  }

  /** Once per frame: the cut to the reverse when her line has been read; the slot back after the grace. */
  update(): void {
    if (this.captured) return
    if (this.reverseAt !== null && this.now() >= this.reverseAt) {
      this.reverseAt = null
      if (this.active) this.cut(this.reverse)
    }
    if (this.closedAt === null || this.now() - this.closedAt < REOPEN_GRACE_S) return
    this.closedAt = null
    this.partner = undefined
    if (!this.active) return
    this.rig.easeS = DIALOG_EASE_S
    this.rig.setSlot(this.pawn)
    this.onActive?.(false)
  }

  private cut(to: DialogShot): void {
    if (this.rig.slot === to) return
    this.rig.easeS = CUT_EASE_S
    this.rig.setSlot(to)
  }
}
