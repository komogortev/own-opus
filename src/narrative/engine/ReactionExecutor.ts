/**
 * ReactionExecutor — runs reaction definitions and manages active sequences.
 *
 * Source: copied from three-dreams/src/reaction/ReactionExecutor.ts (f86eade), extended:
 * the switch became REACTION_HANDLERS, a record keyed by every ReactionDef kind (a new kind
 * without a handler fails the typecheck), and the SCENARIO §5.3 reactions write the store.
 * Sequences are still driven by tick(delta). No three / Rapier coupling.
 */

import type {
  ChoiceOption,
  ChoicePresentedPayload,
  ChoiceReactionDef,
  DialogStartPayload,
  PlayAnimationPayload,
  ReactionContext,
  ReactionDef,
  SequenceStep,
} from './types'
import { NARRATIVE_EVENTS, REACTION_EVENTS } from './types'
import type { ModeRules } from '../modes'
import { logBranch } from '../branchLog'
import type { BranchKey } from '../content/branches'
import { COUNTERS, FLAGS, appendLog, npc } from '../store'

interface SequenceRunner {
  steps: SequenceStep[]
  currentStep: number
  waitRemaining: number
}

type Handler<R> = (r: R, ctx: ReactionContext, exec: ReactionExecutor) => void

const PROTECTED_ENUMS = new Set(['mode', 'substrate'])

export const REACTION_HANDLERS: { [K in ReactionDef['kind']]: Handler<Extract<ReactionDef, { kind: K }>> } = {
  dialog: (r, ctx) => {
    ctx.emit(REACTION_EVENTS.DIALOG_START, { speakerId: r.speakerId, lines: r.lines } satisfies DialogStartPayload)
  },
  animation: (r, ctx) => {
    ctx.emit(REACTION_EVENTS.PLAY_ANIMATION, {
      entityId: r.entityId, clipName: r.clipName, clipIndex: r.clipIndex,
      loop: r.loop ?? false, transient: r.transient ?? false,
    } satisfies PlayAnimationPayload)
  },
  set_flag: (r, ctx) => { ctx.state.flags[r.key] = r.value },
  emit: (r, ctx) => ctx.emit(r.event, r.payload),
  sequence: (r, ctx, exec) => exec.startSequence(r.steps, ctx),
  wait: () => { /* meaningful only inside a sequence */ },
  choice: (r, ctx) => {
    ctx.state.pendingChoice = { choiceId: r.id, speakerId: r.speakerId }
    ctx.emit(NARRATIVE_EVENTS.CHOICE_PRESENTED, presentChoice(r, ctx.rules))
  },
  add_counter: (r, ctx) => { ctx.state.counters[r.key] = (ctx.state.counters[r.key] ?? 0) + r.delta },
  set_counter: (r, ctx) => { ctx.state.counters[r.key] = r.value },
  set_enum: (r, ctx) => {
    if (PROTECTED_ENUMS.has(r.key)) throw new Error(`set_enum: "${r.key}" is not story-writable`)
    ;(ctx.state.enums as Record<string, string>)[r.key] = r.value
  },
  grant_motif: (r, ctx) => {
    const def = ctx.motifs.get(r.motifId)
    if (!def) throw new Error(`grant_motif: unknown motif "${r.motifId}"`)
    if (ctx.state.motifs.includes(r.motifId)) return
    ctx.state.motifs.push(r.motifId)
    appendLog(ctx.state, { kind: 'motif', motifId: r.motifId, npcId: r.from ?? def.from })
    ctx.emit(NARRATIVE_EVENTS.MOTIF_GRANTED, { motifId: r.motifId })
  },
  advance_thread: (r, ctx) => {
    const m = npc(ctx.state, r.npcId)
    if (r.to <= m.threadStage) return
    m.threadStage = r.to
    appendLog(ctx.state, { kind: 'stage', npcId: r.npcId, stage: r.to })
  },
  npc_memory: (r, ctx) => {
    const m = npc(ctx.state, r.npcId)
    if (r.set?.met !== undefined) m.met = r.set.met
    if (r.set?.knowsAi !== undefined) m.knowsAi = r.set.knowsAi
    if (r.set?.relationship !== undefined) m.relationship = r.set.relationship
    if (r.add?.relationship !== undefined) m.relationship += r.add.relationship
  },
  log_event: (r, ctx) => { if (r.branch) logBranch(ctx.state, r.label as BranchKey, { npcId: r.npcId }); else appendLog(ctx.state, { kind: 'custom', label: r.label, npcId: r.npcId }) },
  open_view: (r, ctx) => {
    const key = FLAGS.view(r.viewId)
    if (ctx.state.flags[key]) return
    ctx.state.flags[key] = true
    appendLog(ctx.state, { kind: 'view', label: r.viewId })
    ctx.emit(NARRATIVE_EVENTS.OPEN_VIEW, { viewId: r.viewId })
  },
}

/**
 * The UI payload for a choice. Stance labels are included only when the rules show hints
 * (easy [stated]; normal [proposal: off]; hard [stated: off]).
 */
export function presentChoice(r: ChoiceReactionDef, rules: ModeRules): ChoicePresentedPayload {
  return {
    choiceId: r.id,
    speakerId: r.speakerId,
    prompt: r.prompt,
    options: r.options.map((o, index) => (rules.stanceHints
      ? { index, text: o.text, stance: o.stance }
      : { index, text: o.text })),
  }
}

/** Apply the chosen option: stance counters (global + speaker), log, effects. */
export function applyChoice(
  def: ChoiceReactionDef,
  option: ChoiceOption,
  optionIndex: number,
  ctx: ReactionContext,
  exec: ReactionExecutor,
): void {
  const s = ctx.state
  const key = COUNTERS.stance(option.stance)
  s.counters[key] = (s.counters[key] ?? 0) + 1
  npc(s, def.speakerId).stances[option.stance]++
  appendLog(s, { kind: 'choice', npcId: def.speakerId, stance: option.stance, choiceId: def.id, option: optionIndex })
  s.pendingChoice = null
  for (const e of option.effects ?? []) exec.execute(e, ctx)
  ctx.emit(NARRATIVE_EVENTS.CHOICE_RESOLVED, { choiceId: def.id, option: optionIndex, stance: option.stance })
}

export class ReactionExecutor {
  private activeSequences: SequenceRunner[] = []

  execute(reaction: ReactionDef, ctx: ReactionContext): void {
    const fn = REACTION_HANDLERS[reaction.kind] as Handler<ReactionDef>
    fn(reaction, ctx, this)
  }

  /** Advance active sequence runners; call once per frame with delta seconds. */
  tick(delta: number, ctx: ReactionContext): void {
    for (let i = this.activeSequences.length - 1; i >= 0; i--) {
      const runner = this.activeSequences[i]
      runner.waitRemaining -= delta

      while (runner.waitRemaining <= 0 && runner.currentStep < runner.steps.length) {
        const step = runner.steps[runner.currentStep]
        runner.currentStep++
        this.execute(step.reaction, ctx)

        if (runner.currentStep >= runner.steps.length) {
          ctx.emit(REACTION_EVENTS.SEQUENCE_END, {})
          this.activeSequences.splice(i, 1)
          break
        }
        runner.waitRemaining += runner.steps[runner.currentStep].delaySeconds ?? 0
      }
    }
  }

  hasActiveSequences(): boolean {
    return this.activeSequences.length > 0
  }

  clearAll(): void {
    this.activeSequences = []
  }

  startSequence(steps: SequenceStep[], ctx: ReactionContext): void {
    if (steps.length === 0) return
    ctx.emit(REACTION_EVENTS.SEQUENCE_START, {})
    this.activeSequences.push({ steps, currentStep: 0, waitRemaining: steps[0].delaySeconds ?? 0 })
  }
}
