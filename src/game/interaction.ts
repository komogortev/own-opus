/**
 * The interact key's target (M4.5, moved out of `StationModule`). Owner 2026-12-03: markers over people with a dialog,
 * a hint for what is in reach, and one key that talks to the person or uses the point in reach. The marker and hint
 * drawing stay in `ui/`; this file picks and acts, and hands the result to `render`.
 */
import { markedPeople, pickTarget, type Person, type ReachQuery, type Target } from '@/episodes/interact'
import { tagLabel } from '@/characters/NameTags'
import type { NpcPawn } from '@/station/npc/NpcPawn'
import type { StoryLog } from './storyLog'

export { withCeilingStand } from './ceilingStand'

export interface InteractionOptions {
  /** Everyone on board (the crowd's pawns). */
  pawns(): readonly NpcPawn[]
  /** His feet. */
  feet(): { x: number; y: number; z: number }
  /** A choice dialog is open: no target, and the key does nothing. */
  dialogOpen(): boolean
  /** The stage is busy (the Concert performs): no target, no markers; the key does nothing. Absent = never. */
  stageBusy?(): boolean
  /** A dialog waits with this person (the lab interview's line, a staff line, a tone choice). */
  hasDialog(id: string): boolean
  /** The person can at least bark. */
  canChat(id: string): boolean
  /** The live prompt point in reach, if any. */
  point(): ReachQuery['point']
  /** Use the prompt point in reach (it asks its question). */
  usePoint(): void
  /** Walk up to a person: the lab interview first, else the phase's talk. */
  approach(id: string): void
  /** After every pick: the target (or none) and the people to mark. */
  render(target: Target | undefined, marked: NpcPawn[]): void
  story: StoryLog
}

export class Interaction {
  /** What the interact key acts on now (refreshed by `refresh`). */
  target?: Target

  constructor(private readonly o: InteractionOptions) {}

  /** People on board as interact candidates (feet height, label). */
  private people(): { person: Person; pawn: NpcPawn }[] {
    return this.o.pawns().map((b) => ({ person: { id: b.id, label: tagLabel(b), x: b.feet[0], y: b.feet[1], z: b.feet[2] }, pawn: b }))
  }

  /** Re-picks the target and the marked people, then renders them. No target while a dialog is open. */
  refresh(): void {
    const { o } = this
    const feet = o.feet()
    const all = this.people()
    const people = all.map((p) => p.person)
    const busy = !!o.stageBusy?.()
    this.target = o.dialogOpen() || busy ? undefined : pickTarget({ feet, people, hasDialog: o.hasDialog, canChat: o.canChat, point: o.point() })
    const marked = new Set(busy ? [] : markedPeople({ feet, people, hasDialog: o.hasDialog }).map((p) => p.id))
    o.render(this.target, all.filter((p) => marked.has(p.person.id)).map((p) => p.pawn))
  }

  /** The interact key: talk to the person in reach, or use the point in reach. Nothing while a dialog is open. */
  interact(): void {
    if (this.o.dialogOpen() || this.o.stageBusy?.()) return
    this.refresh()
    const t = this.target
    if (!t) return void this.o.story.say('interact: nothing in reach')
    if (t.kind === 'point') this.o.usePoint()
    else this.o.approach(t.id)
    this.refresh()
  }
}
