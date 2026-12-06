/**
 * Narrative store (SCENARIO §5.1) — ONE plain, JSON-serialisable object holding the whole story
 * state: flags, enums, counters, motifs held, per-NPC memory, the append-only event log, the opus,
 * and the once/cooldown state of every reaction entry (§5.5). Save = JSON; load validates shape.
 *
 * Headless: no three / Rapier imports.
 */

import type { EpisodeKind, Mode, Stance, Substrate } from './engine/types'
import { STANCES } from './engine/types'

export const STORE_VERSION = 1

export interface NpcMemory {
  met: boolean
  relationship: number
  threadStage: number
  stances: Record<Stance, number>
  knowsAi: boolean
  lastSeenVisit: number | null
  /** Longest continuous stay near this NPC, seconds (from `dwell` stimuli). */
  dwellSeconds: number
}

export type NarrativeEventKind =
  | 'visit' | 'visit_end' | 'choice' | 'play' | 'motif' | 'stage' | 'view' | 'melody' | 'concert' | 'custom'
  /** A scenario branch resolved: `label` = `<branch>:<resolution>` (`content/branches.ts`, `branchLog.ts`). */
  | 'branch'

/** One line of the path the true scale will read. Append-only; must survive save/load. */
export interface NarrativeEvent {
  seq: number
  t: number
  visit: number
  episode: EpisodeKind | null
  kind: NarrativeEventKind
  npcId?: string
  stance?: Stance
  motifId?: string
  choiceId?: string
  option?: number
  stage?: number
  label?: string
}

export interface Note { pitch: number; t: number; dur: number }
/** A committed take. No notes = silence (SCENARIO § The silent concert): `silenceS` is how long the take ran, s. */
export interface UserMelody { notes: Note[]; mode: 'add' | 'replace'; silenceS?: number }
export interface Opus { motifIds: string[]; userMelody?: UserMelody }

export interface EntryState { firedCount: number; lastFiredAt: number | null }
export interface PendingChoice { choiceId: string; speakerId: string }

export interface FactionVerdict { id: string; label: string; confirms: boolean }

/** Declared outcome (SCENARIO §3). `screen` = verdict × disclosure, one screen each. */
export interface Outcome {
  verdict: 'confirm' | 'defy'
  rule: 'threshold' | 'faction_vote'
  /** clone draw: 'n/a'; ai draw: did the public know? */
  disclosure: 'n/a' | 'hidden' | 'known'
  /** The secret draw, revealed on the end card (D2-A). */
  substrate: Substrate
  /** He never recorded: the blank-tape defeat (`verdict` is `defy` whatever the rule's working says). */
  empty?: true
  /** The recording holds no notes: a held silence, judged by `liked`. */
  silent?: true
  /** silent only: the relationship sum the verdict read, and the silence's length, s. */
  liked?: number
  silentS?: number
  screen: string
  /** threshold: expected − himself. */
  score?: number
  /** faction vote: each faction's verdict (the split stays visible). */
  factions?: FactionVerdict[]
  /**
   * Deny slice 1 (Q64, Q65): the game was lost before the Concert: he was disabled. `verdict` is then `defy` by
   * construction and nobody judged anything: readers branch on `ending` first (the end card, `narrative/deny.ts`).
   */
  ending?: 'disabled'
  /** `ending` only: where it happened and the line he refused last. */
  cause?: { episode: string; line: string }
}

export interface NarrativeState {
  version: typeof STORE_VERSION
  /** Story time, seconds (advanced by engine.tick). */
  time: number
  flags: Record<string, boolean>
  /** `substrate` is drawn in secret at creation; `mode` is the difficulty. Others are story enums. */
  enums: { substrate: Substrate; mode: Mode } & Record<string, string>
  /** The current episode: `index` counts public visits begun so far (0 before the first). */
  visit: { index: number; type: EpisodeKind | null }
  counters: Record<string, number>
  /** Motif ids held, in the order they were gained. */
  motifs: string[]
  npcs: Record<string, NpcMemory>
  log: NarrativeEvent[]
  opus: Opus
  entries: Record<string, EntryState>
  pendingChoice: PendingChoice | null
  outcome: Outcome | null
}

export const COUNTERS = {
  stance: (s: Stance) => `stance.${s}`,
  publicMood: 'public_mood',
  visitsLeft: 'visits_left',
} as const

export const FLAGS = {
  introDone: 'intro_done',
  disclosureBroken: 'disclosure_broken',
  concertRequested: 'concert_requested',
  view: (id: string) => `view.${id}`,
} as const

export interface CreateStateOptions {
  mode: Mode
  /** Source of the secret substrate draw; injectable for tests. */
  rng?: () => number
  /** Force the draw (tests, debug). Normal play leaves it undefined. */
  substrate?: Substrate
}

export function createState(opts: CreateStateOptions): NarrativeState {
  const rng = opts.rng ?? Math.random
  const substrate: Substrate = opts.substrate ?? (rng() < 0.5 ? 'clone' : 'ai')
  const counters: Record<string, number> = { [COUNTERS.publicMood]: 0, [COUNTERS.visitsLeft]: 0 }
  for (const s of STANCES) counters[COUNTERS.stance(s)] = 0
  return {
    version: STORE_VERSION,
    time: 0,
    flags: {},
    enums: { substrate, mode: opts.mode },
    visit: { index: 0, type: null },
    counters,
    motifs: [],
    npcs: {},
    log: [],
    opus: { motifIds: [] },
    entries: {},
    pendingChoice: null,
    outcome: null,
  }
}

export function newNpcMemory(): NpcMemory {
  return {
    met: false, relationship: 0, threadStage: 0,
    stances: { expected: 0, himself: 0, evasive: 0 },
    knowsAi: false, lastSeenVisit: null, dwellSeconds: 0,
  }
}

/** The NPC's memory, created on first touch. */
export function npc(state: NarrativeState, id: string): NpcMemory {
  return (state.npcs[id] ??= newNpcMemory())
}

export function counter(state: NarrativeState, key: string): number {
  return state.counters[key] ?? 0
}

export function appendLog(
  state: NarrativeState,
  e: Omit<NarrativeEvent, 'seq' | 't' | 'visit' | 'episode'>,
): NarrativeEvent {
  const ev: NarrativeEvent = {
    seq: state.log.length, t: state.time, visit: state.visit.index, episode: state.visit.type, ...e,
  }
  state.log.push(ev)
  return ev
}

// ─── Save / load ──────────────────────────────────────────────────────────────

/**
 * JSON save. Throws on non-finite numbers: JSON.stringify would silently turn
 * Infinity / NaN into null and the load would not be the state that was saved.
 */
export function save(state: NarrativeState): string {
  return JSON.stringify(state, (key, value) => {
    if (typeof value === 'number' && !Number.isFinite(value)) {
      throw new Error(`narrative save: non-finite number at "${key}"`)
    }
    return value
  })
}

export function load(json: string): NarrativeState {
  const raw = JSON.parse(json) as unknown
  const problems = validateState(raw)
  if (problems.length) throw new Error(`narrative load: ${problems.join('; ')}`)
  return raw as NarrativeState
}

/** Shape check for a loaded object. Returns the problems found (empty = valid). */
export function validateState(raw: unknown): string[] {
  const p: string[] = []
  if (!isObj(raw)) return ['not an object']
  if (raw.version !== STORE_VERSION) p.push(`version ${String(raw.version)} ≠ ${STORE_VERSION}`)
  if (typeof raw.time !== 'number') p.push('time')
  for (const k of ['flags', 'enums', 'visit', 'counters', 'npcs', 'opus', 'entries'] as const) {
    if (!isObj(raw[k])) p.push(k)
  }
  if (!Array.isArray(raw.motifs)) p.push('motifs')
  if (!Array.isArray(raw.log)) p.push('log')
  if (isObj(raw.enums)) {
    if (raw.enums.substrate !== 'clone' && raw.enums.substrate !== 'ai') p.push('enums.substrate')
    if (!['easy', 'normal', 'hard'].includes(raw.enums.mode as string)) p.push('enums.mode')
  }
  if (isObj(raw.opus) && !Array.isArray(raw.opus.motifIds)) p.push('opus.motifIds')
  if (Array.isArray(raw.log)) {
    raw.log.forEach((e, i) => { if (!isObj(e) || e.seq !== i) p.push(`log[${i}].seq`) })
  }
  if (!('pendingChoice' in raw)) p.push('pendingChoice')
  if (!('outcome' in raw)) p.push('outcome')
  return p
}

/**
 * Round-trip check: returns the paths where load(save(state)) differs from state.
 * Empty = lossless. The save/load pair is injectable so a planted defect can be shown to fail.
 */
export function roundTripDiff(
  state: NarrativeState,
  saveFn: (s: NarrativeState) => string = save,
  loadFn: (j: string) => NarrativeState = load,
): string[] {
  const out: string[] = []
  deepDiff(state, loadFn(saveFn(state)), '', out)
  return out
}

function deepDiff(a: unknown, b: unknown, path: string, out: string[]): void {
  if (Object.is(a, b)) return
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) out.push(`${path}.length`)
    for (let i = 0; i < Math.max(a.length, b.length); i++) deepDiff(a[i], b[i], `${path}[${i}]`, out)
    return
  }
  if (isObj(a) && isObj(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    for (const k of keys) deepDiff(a[k], b[k], path ? `${path}.${k}` : k, out)
    return
  }
  out.push(path || '(root)')
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}
