/**
 * Interaction by key (owner 2026-12-03): dialogs and buttons no longer open when he walks up; he presses the interact
 * key (default E, `src/input/keyBindings.ts`) at what is in reach. People who have something to say for him carry a
 * marker, people with nothing do not.
 *
 * Headless: picks the target in reach from the scene's candidates and words the hint. The scene draws the marker and
 * the hint and routes the key press.
 */
import type { PromptPoint } from './dayCycle'

/** Talk reach, m: the crowd's personal-space radius (`near:<npcId>`, `stimuli.ts` nearR). */
export const TALK_REACH_M = 2.5
/** Markers show on people with a dialog within this distance on his deck `[proposal]`. */
export const MARKER_RANGE_M = 30

export interface Person {
  id: string
  label: string
  x: number
  y: number
  z: number
}

export type Target =
  | { kind: 'npc'; id: string; label: string; d: number; dialog: boolean }
  | { kind: 'point'; id: string; label: string; d: number }

export interface ReachQuery {
  feet: { x: number; y: number; z: number }
  people: readonly Person[]
  /** A dialog waits for him with this person (interview line, staff line, tone choice). */
  hasDialog: (id: string) => boolean
  /** The person can at least bark. */
  canChat: (id: string) => boolean
  /** The live prompt point in reach, if any (`PromptPoints.reach`). */
  point?: (PromptPoint & { d: number }) | undefined
}

const sameDeck = (a: { y: number }, b: { y: number }) => Math.abs(a.y - b.y) < 2

/** A person with a dialog counts this much nearer when targets compete (m) `[proposal]`. */
const DIALOG_BONUS_M = 0.5

/**
 * The target of the interact key: among the people in reach, anyone with a dialog before anyone who can only bark
 * (Reception pass S-A, 2026-12-04: a bark-only guest 0.5 m away took E from the marked guest 1.8 m away), then the
 * nearest. That person against the prompt point in reach: the nearer, a person with a dialog counting 0.5 m nearer.
 * People with nothing to say are never targets.
 */
export function pickTarget(q: ReachQuery): Target | undefined {
  let best: Extract<Target, { kind: 'npc' }> | undefined
  for (const p of q.people) {
    if (!sameDeck(p, q.feet)) continue
    const d = Math.hypot(p.x - q.feet.x, p.z - q.feet.z)
    if (d > TALK_REACH_M) continue
    const dialog = q.hasDialog(p.id)
    if (!dialog && !q.canChat(p.id)) continue
    if (!best || (dialog && !best.dialog) || (dialog === best.dialog && d < best.d)) best = { kind: 'npc', id: p.id, label: p.label, d, dialog }
  }
  const score = best ? best.d - (best.dialog ? DIALOG_BONUS_M : 0) : Infinity
  if (q.point && q.point.d < score) return { kind: 'point', id: q.point.id, label: q.point.prompt, d: q.point.d }
  return best
}

/** The hint under the crosshair: "E  Talk to the Doctor" / "E  Go to sleep?". */
export function hintText(t: Target, key: string): string {
  if (t.kind === 'point') return `${key}  ${t.label}`
  return t.dialog ? `${key}  Talk to ${t.label}` : `${key}  Chat with ${t.label}`
}

/** People to mark: a dialog waits, on his deck, within `range`. */
export function markedPeople(q: Pick<ReachQuery, 'feet' | 'people' | 'hasDialog'>, range = MARKER_RANGE_M): Person[] {
  return q.people.filter((p) => sameDeck(p, q.feet) && Math.hypot(p.x - q.feet.x, p.z - q.feet.z) <= range && q.hasDialog(p.id))
}
