/**
 * N4 thread routing (headless): which thread stage a body offers now, and what an answered stage does beyond the
 * stance / motif / mood that `PhaseTalk` already counts. Data: `src/narrative/content/threads.ts`.
 *
 *  - Personnel: the next stage of a person's ladder, in its own break or a later one, while the break's budget
 *    (`STAGES_PER_BREAK`) lasts. Answering raises the stage, moves the relationship, may open the deck.
 *  - The Zoo: the first three visitors of the day play the pilot, the critic and the child (bound for the engine,
 *    which hears the pilot's dwell); any other visitor he speaks to first carries the glass choice.
 *  - The Reception: the pilot's choice joins the guests' choices once his thread has begun.
 */
import { castEntry, type CastId } from '@/characters/cast'
import {
  advanceStage, PERSONNEL_STAGES, PILOT_RECEPTION, RECURRING_THREADS, STAGE_BREAK, STAGES_PER_BREAK, ZOO_GLASS_CHOICE, ZOO_LINES,
  type BreakAfter, type RecurringThread, type ThreadStage,
} from '@/narrative/content/threads'
import type { ToneChoice, ToneOption } from '@/narrative/content/visitContent'
import { logBranch } from '@/narrative/branchLog'
import { appendLog, FLAGS, npc, type NarrativeState } from '@/narrative/store'
import type { PersonnelId } from './personnel'

const BREAK_ORDER: readonly BreakAfter[] = ['Opening', 'Zoo', 'Reception']

export interface ThreadBookOptions {
  state: () => NarrativeState
  /** Cast a body as a narrative character (`EpisodeWiring.bind`), so the engine hears stays near it. */
  bind?: (npcId: string, cast: string) => void
  /** Personnel stages per break (default `STAGES_PER_BREAK`); a test lifts it to prove the scarcity check can fail. */
  perBreak?: number
}

export class ThreadBook {
  /** The break he is in (null in an episode). */
  private breakAfter: BreakAfter | null = null
  private spent = 0
  /** This visit's recurring visitors: body id → thread. */
  private readonly guests = new Map<string, RecurringThread>()
  private readonly heard = new Set<RecurringThread>()
  private glassBody: string | null = null

  constructor(private readonly o: ThreadBookOptions) {}

  breakStarted(after: string): void {
    this.breakAfter = (BREAK_ORDER as readonly string[]).includes(after) ? (after as BreakAfter) : null
    this.spent = 0
    if (after === 'Zoo') this.zooClosed()
  }

  /** The Zoo is over: whoever he never met there closes their branch by time (B7 the stay, B8 the line). */
  private zooClosed(): void {
    const s = this.o.state()
    if (npc(s, 'pilot').threadStage === 0) logBranch(s, 'B7:no-dwell', { npcId: 'pilot' })
    for (const who of ['critic', 'child'] as const) if (npc(s, who).threadStage === 0) logBranch(s, 'B8:missed', { npcId: who })
  }

  episodeStarted(): void {
    this.breakAfter = null
    this.guests.clear()
    this.glassBody = null
  }

  /** The stage `who` offers now, or null (not in a break, budget spent, nothing due). */
  personnelStage(who: PersonnelId): ThreadStage | null {
    if (!this.breakAfter || this.spent >= (this.o.perBreak ?? STAGES_PER_BREAK)) return null
    const at = npc(this.o.state(), who).threadStage
    const next = PERSONNEL_STAGES.find((s) => s.thread === who && s.stage === at + 1)
    if (!next) return null
    return BREAK_ORDER.indexOf(STAGE_BREAK[next.stage]) <= BREAK_ORDER.indexOf(this.breakAfter) ? next : null
  }

  /** The Reception's extra guest choice: the pilot's, once his thread has begun at the glass. */
  receptionExtras(): ToneChoice[] {
    return npc(this.o.state(), 'pilot').threadStage === 1 ? [PILOT_RECEPTION] : []
  }

  /** The Zoo: cast the first three visitors (arrival order) as the recurring visitors. */
  castZoo(visitors: readonly string[]): void {
    for (const id of visitors) {
      if (this.guests.size >= RECURRING_THREADS.length) return
      if (this.guests.has(id)) continue
      const role = RECURRING_THREADS[this.guests.size]
      this.guests.set(id, role)
      this.o.bind?.(id, role)
    }
  }

  /** A recurring visitor's line at the glass, if `npcId` is one he has not heard yet. */
  zooLine(npcId: string): { speaker: string; text: string; role: RecurringThread } | null {
    const role = this.guests.get(npcId)
    if (!role || this.heard.has(role)) return null
    return { speaker: castEntry(role as CastId).title, text: ZOO_LINES[role], role }
  }

  /** He heard the line: the critic's and the child's threads begin (the pilot's begins with the stay). */
  heardZooLine(role: RecurringThread): void {
    this.heard.add(role)
    if (role === 'pilot') return
    advanceStage(this.o.state(), role, 1)
    logBranch(this.o.state(), 'B8:heard', { npcId: role })
  }

  /** The glass choice, carried by the first non-recurring visitor he speaks to, until answered. */
  glassChoice(npcId: string, answered: ReadonlySet<string>): ToneChoice | null {
    if (answered.has(ZOO_GLASS_CHOICE.id) || this.guests.has(npcId)) return null
    if (this.glassBody && this.glassBody !== npcId) return null
    return ZOO_GLASS_CHOICE
  }

  /** Called when the glass choice is presented to `npcId` (it stays with that body). */
  holdGlass(npcId: string): void {
    this.glassBody = npcId
  }

  /** What an answered choice does for its thread: stage, relationship, the deck, the budget. */
  answered(choice: ToneChoice, picked: ToneOption): void {
    const s = this.o.state()
    const m = /^thread:(\w+):(\d)$/.exec(choice.id)
    if (picked.relationship) npc(s, choice.speaker).relationship += picked.relationship
    if (picked.opensView && !s.flags[FLAGS.view(picked.opensView)]) {
      s.flags[FLAGS.view(picked.opensView)] = true
      appendLog(s, { kind: 'view', label: picked.opensView })
    }
    if (m) {
      advanceStage(s, m[1], Number(m[2]))
      if (m[1] !== 'pilot') this.spent++
    }
    // The Reception's existing choices are the critic's and the child's stage 2, when their thread began at the glass.
    for (const who of ['critic', 'child'] as const) {
      if (choice.id === `reception:${who}` && npc(s, who).threadStage === 1) advanceStage(s, who, 2)
    }
  }
}
