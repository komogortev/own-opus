/**
 * Melody input — model only (SCENARIO §3, §5.5): keyboard key down/up → notes {pitch, t, dur},
 * lightly quantised, stored in the opus. No audio, no UI, no playing animation.
 */

import type { NarrativeState, Note } from './store'
import { appendLog } from './store'
import { logBranch } from './branchLog'

/**
 * [proposal] QWERTY → MIDI pitch, two octaves (SCENARIO: "one or two octaves").
 * Lower row from C4 (60): z s x d c v g b h n j m; upper row from C5 (72): q 2 w 3 e r 5 t 6 y 7 u.
 */
export const QWERTY_TWO_OCTAVES: Readonly<Record<string, number>> = (() => {
  const map: Record<string, number> = {}
  'zsxdcvgbhnjm'.split('').forEach((k, i) => { map[k] = 60 + i })
  'q2w3er5t6y7u'.split('').forEach((k, i) => { map[k] = 72 + i })
  return map
})()

export interface QuantiseOptions {
  /** Grid step in seconds. Default 0.125 (an eighth at 120 bpm). */
  grid?: number
  /** Shortest note after quantising. Default = grid. */
  minDur?: number
}

/**
 * Light quantisation: start times are taken relative to the first note and snapped to the grid;
 * durations snap to the grid with a floor of minDur; output is sorted by (t, pitch).
 */
export function quantise(notes: readonly Note[], opts: QuantiseOptions = {}): Note[] {
  const grid = opts.grid ?? 0.125
  const minDur = opts.minDur ?? grid
  if (!(grid > 0)) throw new Error('quantise: grid must be > 0')
  if (notes.length === 0) return []
  const t0 = Math.min(...notes.map(n => n.t))
  const snap = (x: number) => Math.round(x / grid) * grid
  return notes
    .map(n => {
      if (!Number.isInteger(n.pitch) || n.pitch < 0 || n.pitch > 127) {
        throw new Error(`quantise: pitch ${n.pitch} is not a MIDI note`)
      }
      return { pitch: n.pitch, t: snap(n.t - t0), dur: Math.max(minDur, snap(n.dur)) }
    })
    .sort((a, b) => a.t - b.t || a.pitch - b.pitch)
}

/** Collects key down/up events (seconds) into raw notes. Unmapped keys are ignored. */
export class MelodyRecorder {
  private readonly open = new Map<string, number>()
  private readonly done: Note[] = []

  constructor(private readonly keymap: Readonly<Record<string, number>> = QWERTY_TWO_OCTAVES) {}

  down(key: string, t: number): void {
    const k = key.toLowerCase()
    if (this.keymap[k] === undefined || this.open.has(k)) return   // key repeat → ignored
    this.open.set(k, t)
  }

  up(key: string, t: number): void {
    const k = key.toLowerCase()
    const start = this.open.get(k)
    if (start === undefined) return
    this.open.delete(k)
    this.done.push({ pitch: this.keymap[k], t: start, dur: Math.max(0, t - start) })
  }

  /** Keys currently held (lower case), in press order. */
  held(): string[] {
    return [...this.open.keys()]
  }

  /** Ends every held key at `t`, as if each were released then (the key-ups will be ignored). */
  release(t: number): void {
    for (const k of [...this.open.keys()]) this.up(k, t)
  }

  /** Drops the take: finished notes and held keys. */
  clear(): void {
    this.open.clear()
    this.done.length = 0
  }

  /** Raw notes so far; keys still held are closed at `now` if given, else left out. */
  notes(now?: number): Note[] {
    const out = [...this.done]
    if (now !== undefined) {
      for (const [k, start] of this.open) out.push({ pitch: this.keymap[k], t: start, dur: Math.max(0, now - start) })
    }
    return out
  }
}

/** A silence on the tape runs as long as the take did, within these bounds, s (the upper one is 4′33″) `[assumed]`. */
export const SILENCE_S = { min: 1, max: 273 }

/** Store the user's melody in the opus (add to the motifs, or replace them) and log it. */
export function recordMelody(
  state: NarrativeState,
  notes: readonly Note[],
  mode: 'add' | 'replace',
  opts: QuantiseOptions & { takeS?: number } = {},
): void {
  const kept = quantise(notes, opts)
  // A take with no notes is a recording too: silence, as long as the take ran.
  const silenceS = Math.round(Math.min(SILENCE_S.max, Math.max(SILENCE_S.min, opts.takeS ?? 0)))
  state.opus.userMelody = { notes: kept, mode, ...(kept.length ? {} : { silenceS }) }
  appendLog(state, { kind: 'melody', label: mode })
  logBranch(state, kept.length ? 'B14:melody' : 'B14:silence')
}
