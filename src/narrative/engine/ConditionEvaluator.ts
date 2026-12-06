/**
 * Condition evaluation — registry-driven, pure apart from reading the store.
 *
 * Source: copied from three-dreams/src/reaction/ConditionEvaluator.ts (f86eade), extended:
 * the switch became CONDITION_EVALUATORS, a record keyed by every ConditionDef kind, so adding a
 * kind to the union without an evaluator fails the typecheck. Per-entry once/cooldown state now
 * lives in NarrativeState.entries (keyed by entry id) instead of a WeakMap, so it survives reload.
 */

import type { Cmp, ConditionDef, NpcNumericField, ReactionContext } from './types'
import type { EntryState, NpcMemory } from '../store'
import { counter } from '../store'
import { countMotifs, countTape } from '../motifs'

// ─── Per-entry runtime state (in the store) ───────────────────────────────────

export type ConditionState = EntryState

export function newConditionState(): ConditionState {
  return { firedCount: 0, lastFiredAt: null }
}

export function entryState(ctx: ReactionContext, entryId: string): ConditionState {
  return (ctx.state.entries[entryId] ??= newConditionState())
}

export function recordFired(state: ConditionState, now: number): void {
  state.firedCount++
  state.lastFiredAt = now
}

// ─── Evaluation ───────────────────────────────────────────────────────────────

/** True if all conditions pass. Empty array always passes. */
export function evaluateConditions(
  conditions: ConditionDef[],
  ctx: ReactionContext,
  state: ConditionState,
): boolean {
  return conditions.every(c => evaluateOne(c, ctx, state))
}

export function evaluateOne(c: ConditionDef, ctx: ReactionContext, state: ConditionState): boolean {
  const fn = CONDITION_EVALUATORS[c.kind] as Evaluator<ConditionDef>
  return fn(c, ctx, state)
}

type Evaluator<C> = (c: C, ctx: ReactionContext, state: ConditionState) => boolean

export const CONDITION_EVALUATORS: { [K in ConditionDef['kind']]: Evaluator<Extract<ConditionDef, { kind: K }>> } = {
  flag_is:      (c, ctx) => (ctx.state.flags[c.key] ?? false) === c.value,
  once:         (_c, _ctx, s) => s.firedCount === 0,
  cooldown:     (c, ctx, s) => s.lastFiredAt === null || (ctx.now - s.lastFiredAt) >= c.seconds,
  not:          (c, ctx, s) => !evaluateOne(c.condition, ctx, s),
  any:          (c, ctx, s) => c.conditions.some(x => evaluateOne(x, ctx, s)),
  all:          (c, ctx, s) => c.conditions.every(x => evaluateOne(x, ctx, s)),
  counter_cmp:  (c, ctx) => compare(counter(ctx.state, c.key), c.cmp),
  counter_diff: (c, ctx) => compare(counter(ctx.state, c.a) - counter(ctx.state, c.b), c.cmp),
  enum_is:      (c, ctx) => (ctx.state.enums as Record<string, string>)[c.key] === c.value,
  has_motif:    (c, ctx) => ctx.state.motifs.includes(c.id),
  motif_count:  (c, ctx) => compare(countMotifs(ctx.state, ctx.motifs, { source: c.source, tag: c.tag }), c.cmp),
  tape_count:   (c, ctx) =>
    compare(countTape(ctx.state.opus, ctx.motifs, c.source) - (c.minus ? countTape(ctx.state.opus, ctx.motifs, c.minus) : 0), c.cmp),
  npc_cmp:      (c, ctx) => compare(npcNumber(ctx.state.npcs[c.npcId], c.field), c.cmp),
  npc_is:       (c, ctx) => (ctx.state.npcs[c.npcId]?.[c.field] ?? false) === c.value,
  thread_stage: (c, ctx) => compare(ctx.state.npcs[c.npcId]?.threadStage ?? 0, c.cmp),
  visit_is:     (c, ctx) =>
    (c.type === undefined || ctx.state.visit.type === c.type) &&
    (c.index === undefined || ctx.state.visit.index === c.index),
  payload_is:   (c, ctx) => payloadField(ctx, c.key) === c.value,
  payload_cmp:  (c, ctx) => {
    const v = payloadField(ctx, c.key)
    return typeof v === 'number' && compare(v, c.cmp)
  },
}

export function compare(v: number, cmp: Cmp): boolean {
  switch (cmp.op) {
    case 'gte': return v >= cmp.value
    case 'lte': return v <= cmp.value
    case 'eq': return v === cmp.value
    case 'between': return v >= cmp.min && v <= cmp.max
  }
}

function npcNumber(m: NpcMemory | undefined, field: NpcNumericField): number {
  if (!m) return 0
  switch (field) {
    case 'relationship': return m.relationship
    case 'threadStage': return m.threadStage
    case 'dwellSeconds': return m.dwellSeconds
    case 'lastSeenVisit': return m.lastSeenVisit ?? -1
    case 'stance.expected': return m.stances.expected
    case 'stance.himself': return m.stances.himself
    case 'stance.evasive': return m.stances.evasive
  }
}

function payloadField(ctx: ReactionContext, key: string): unknown {
  const p = ctx.stimulus?.payload as Record<string, unknown> | undefined
  return p?.[key]
}
