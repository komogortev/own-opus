/**
 * A conversation's people (dialogue pass 2026-12-05; owner: "characters properly slowing down and stopping when we start
 * talking to them if they are on the run"). Pressing the interact key at a person, or a line put to him by a person (the
 * lab interview, the roam's talk, the threads, the Reception), holds that body (`NpcPawn.hold`): it slows to a stop,
 * turns to him and waits until the dialog, and the chain of questions after it (`REOPEN_GRACE_S`), has closed; then it
 * goes on with its plan where it was. A walk-up that opens no dialog (a bark said to him) holds for `APPROACH_HOLD_S`.
 *
 * The dialog camera hears the same events (`DialogCamera`): this is the one place the scene reports them. Bodies are
 * looked up by id on every step, so a body that left (a shift change) is simply let go of; the lab interview's `rebind`
 * reaches a new body through its next `asked`. Headless: the scene gives the bodies, his position and the clock.
 */
import { worldNowS } from '@/universe/pause'
import { LETTERBOX, REOPEN_GRACE_S } from '@/player/DialogShot'
import { readingS } from '@/episodes/lineQueue'

/** A walk-up that opens no dialog holds the body this long (time to read the line it said), s `[proposal]`. */
export const APPROACH_HOLD_S = 4

export interface Holdable {
  hold(him: (() => { x: number; z: number }) | null): void
  /** A body riding the lift (`lift-*`) is let go of: held after the ride it would stand in the lift's door. */
  readonly state?: string
}

export interface ConversationOptions {
  /** The dialog camera (`StationLayer.dialogCam`). */
  cam?: { talkTo(id: string): void; dialog(open: boolean, speakerS?: number): void; capture?(id: string): void }
  /** A body by NPC id, if it is still on board. */
  body(id: string): Holdable | undefined
  /** Where he stands. */
  him(): { x: number; z: number }
  /** Seconds. */
  now?(): number
}

export class Conversation {
  /** Held bodies by id: held at least until `until`, s, and while a dialog is open or just closed. */
  private readonly held = new Map<string, { until: number }>()
  private open = false
  private closedAt = -Infinity
  private readonly him = () => this.o.him()

  constructor(private readonly o: ConversationOptions) {}

  /** Ids held now (debug, tests). */
  get holding(): string[] {
    return [...this.held.keys()]
  }

  /** He pressed the interact key at `id`. */
  approach(id: string): void {
    this.o.cam?.talkTo(id)
    this.hold(id, this.now() + APPROACH_HOLD_S)
  }

  /** `id` put a line to him (a question opens): held for as long as the dialog stays open. */
  asked(id: string): void {
    if (id) this.hold(id, this.now())
  }

  /**
   * The choice dialog opened, moved on to its next question, or closed. `prompt`: the line on screen; the camera holds
   * the speaker while it is read (`readingS`), then cuts to the reverse on him.
   */
  dialog(open: boolean, prompt?: string): void {
    this.o.cam?.dialog(open, open && prompt !== undefined ? readingS(prompt) : undefined)
    if (open === this.open) return
    this.open = open
    if (!open) this.closedAt = this.now()
  }

  /** Every step: lets go of bodies once the conversation is over (and of those no longer on board). */
  step(): void {
    const now = this.now()
    const over = !this.open && now - this.closedAt >= REOPEN_GRACE_S
    for (const [id, h] of this.held) {
      const b = this.o.body(id)
      if (!b) this.held.delete(id)
      else if (b.state?.startsWith('lift')) (b.hold(null), this.held.delete(id))
      else if (over && now >= h.until) (b.hold(null), this.held.delete(id))
      else b.hold(this.him) // a rebound body (a shift change) is held too
    }
  }

  /**
   * The capture beat (deny slice 1, Q65): `id` disabled him. Her body stays stopped and turned to him for the rest of
   * the scene, and the camera holds the shot on her (`DialogCamera.capture`).
   */
  capture(id: string): void {
    this.o.cam?.capture?.(id)
    this.hold(id, Infinity)
  }

  /** Lets go of everyone (the scene goes). */
  release(): void {
    for (const id of this.held.keys()) this.o.body(id)?.hold(null)
    this.held.clear()
  }

  private hold(id: string, until: number): void {
    const h = this.held.get(id)
    this.held.set(id, { until: Math.max(until, h?.until ?? -Infinity) })
    this.o.body(id)?.hold(this.him)
  }

  private now(): number {
    return this.o.now?.() ?? worldNowS() // the world clock: a hold does not run out during a pause
  }
}

/**
 * The scene's conversation: the layer's dialog camera, its crowd's bodies by id, his feet. `letterbox`: the bars on or
 * off as the conversation takes and gives back the camera (when `LETTERBOX`).
 */
export function conversationFor(
  layer: { dialogCam: NonNullable<ConversationOptions['cam']> & { onActive?: (on: boolean) => void }; crowd: { pawns: readonly (Holdable & { id: string })[] }; walker: { position: { x: number; z: number } } },
  letterbox?: (on: boolean) => void,
): Conversation {
  if (LETTERBOX && letterbox) layer.dialogCam.onActive = letterbox
  return new Conversation({ cam: layer.dialogCam, body: (id) => layer.crowd.pawns.find((p) => p.id === id), him: () => layer.walker.position })
}
