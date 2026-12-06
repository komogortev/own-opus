/**
 * The cassette player, headless half (SCENARIO §3: "a cassette player, one device", owner 2026-12-02; EPISODES §4i).
 * The tape's medium is the narrative opus: the melody keyboard's commit writes `state.opus.userMelody`, and the
 * transport reads the opus each time it starts to play, so a commit IS a recording onto this cassette.
 *
 * `CassetteTransport` turns notes `{pitch, t, dur}` + play / stop / rewind into scheduled note events on a
 * `NoteSink`. It owns no clock of its own: time is the sink's (`now()`, seconds; the AudioContext clock in the
 * browser, a number in tests). The WebAudio sink lives in `cassetteAudio.ts`, loaded lazily on a user gesture.
 *
 * Scheduling: a look-ahead window (default 0.2 s, ticked once per frame) — notes whose start falls inside it are
 * handed to the sink with exact start/stop times. Stop cancels everything not yet finished (pending and
 * sounding); rewind stops and returns the tape to 0. End of tape (content end + a short tail) stops the
 * transport and emits `end`.
 */
import type { NarrativeState, Note } from '@/narrative/store'
import { assembleOpus } from '@/narrative/concert'

/**
 * Cassette character `[proposal]`: subtle, parameterised; the owner's ear decides. Wow = slow pitch drift,
 * flutter = fast pitch wobble (both in cents), a low-pass for the tape's dull top, a faint hiss while the tape runs.
 */
export const CASSETTE_CHARACTER = {
  wave: 'triangle' as OscillatorType,
  voiceGain: 0.14,
  attackS: 0.008,
  releaseS: 0.12,
  wowHz: 0.55,
  wowCents: 5,
  flutterHz: 6.5,
  flutterCents: 1.5,
  lowpassHz: 3800,
  hissGain: 0.006,
  hissHighpassHz: 4000,
}
export type CassetteCharacter = typeof CASSETTE_CHARACTER

/** Where scheduled notes go. Times are seconds on the sink's clock. */
export interface NoteSink {
  now(): number
  /** Schedules one note; returns a handle for `cancel`. */
  schedule(pitch: number, at: number, until: number): number
  /** Cancels a scheduled note: never starts if pending, released at `at` if sounding. */
  cancel(handle: number, at: number): void
  /** The tape runs / stops (hiss on/off). Optional. */
  running?(on: boolean, at: number): void
}

export type CassetteEvent =
  | { type: 'play'; at: number; position: number; notes: number }
  | { type: 'stop'; at: number; position: number; cancelled: number }
  | { type: 'rewind'; at: number }
  | { type: 'end'; at: number; position: number }
  | { type: 'scheduled'; pitch: number; at: number; until: number; tapeT: number }

export interface TransportOptions {
  /** The tape's contents, read at each `play()` (default: none). */
  medium: () => readonly Note[]
  /** Look-ahead window, s. Default 0.2. */
  lookahead?: number
  /** Silence after the last note before the end-of-tape event, s. Default 0.5. */
  tailS?: number
  /** How long a tape with no notes runs, s, read at each `play()` (`tapeSilenceS`). Default `SILENT_TAPE_S`. */
  silenceS?: () => number
  onEvent?: (e: CassetteEvent) => void
}

/** A silent recording of unknown length runs this long, s (4′33″'s first movement). */
export const SILENT_TAPE_S = 33
/** A tape never recorded on hisses this long, s `[assumed]`. */
export const BLANK_TAPE_S = 6

/** How long the tape runs when it has no notes: the silent take's length, or a blank tape's hiss. */
export function tapeSilenceS(state: NarrativeState | undefined): number {
  const take = state?.opus.userMelody
  return take ? (take.silenceS ?? SILENT_TAPE_S) : BLANK_TAPE_S
}

interface Scheduled { handle: number; at: number; until: number }

export class CassetteTransport {
  state: 'stopped' | 'playing' = 'stopped'
  /** Tape position while stopped, s. While playing see `position()`. */
  protected pos = 0
  protected startedAt = 0
  protected startedPos = 0
  protected tape: Note[] = []
  protected cursor = 0
  protected length = 0
  protected scheduled: Scheduled[] = []
  private readonly lookahead: number
  private readonly tailS: number

  constructor(protected readonly sink: NoteSink, protected readonly o: TransportOptions) {
    this.lookahead = o.lookahead ?? 0.2
    this.tailS = o.tailS ?? 0.5
  }

  /** Tape position, s. */
  position(now = this.sink.now()): number {
    return this.state === 'playing' ? this.startedPos + (now - this.startedAt) : this.pos
  }

  /** Notes on the tape as of the last `play()`. */
  get notes(): readonly Note[] {
    return this.tape
  }

  /** Scheduled notes not yet finished (pending or sounding) at `now`. */
  pending(now = this.sink.now()): number {
    return this.scheduled.filter((s) => s.until > now).length
  }

  play(): void {
    if (this.state === 'playing') return
    const now = this.sink.now()
    this.tape = [...this.o.medium()].sort((a, b) => a.t - b.t || a.pitch - b.pitch)
    this.length = this.tape.length ? this.tape.reduce((m, n) => Math.max(m, n.t + n.dur), 0) + this.tailS : (this.o.silenceS?.() ?? SILENT_TAPE_S)
    if (this.pos >= this.length) this.pos = 0 // a run-out tape plays from the start [proposal]: auto-rewind
    this.state = 'playing'
    this.startedAt = now
    this.startedPos = this.pos
    this.scheduled = []
    // A note already sounding at the resume point plays its remainder; notes before it are skipped.
    this.cursor = 0
    while (this.cursor < this.tape.length && this.tape[this.cursor].t < this.pos) {
      const n = this.tape[this.cursor++]
      if (n.t + n.dur > this.pos) this.put(n, now, now + (n.t + n.dur - this.pos))
    }
    this.sink.running?.(true, now)
    this.emit({ type: 'play', at: now, position: this.pos, notes: this.tape.length })
    this.tick()
  }

  stop(): void {
    if (this.state !== 'playing') return
    const now = this.sink.now()
    this.pos = Math.min(this.length, this.position(now))
    this.state = 'stopped'
    let cancelled = 0
    for (const s of this.scheduled) {
      if (s.until > now) {
        this.sink.cancel(s.handle, now)
        cancelled++
      }
    }
    this.scheduled = []
    this.sink.running?.(false, now)
    this.emit({ type: 'stop', at: now, position: this.pos, cancelled })
  }

  rewind(): void {
    this.stop()
    this.pos = 0
    this.emit({ type: 'rewind', at: this.sink.now() })
  }

  /** Call once per frame: schedules the look-ahead window, runs the end-of-tape check. */
  tick(): void {
    if (this.state !== 'playing') return
    const now = this.sink.now()
    const p = this.position(now)
    if (p >= this.length) {
      this.state = 'stopped'
      this.pos = this.length
      this.scheduled = []
      this.sink.running?.(false, now)
      this.emit({ type: 'end', at: now, position: this.pos })
      return
    }
    const horizon = p + this.lookahead
    while (this.cursor < this.tape.length && this.tape[this.cursor].t < horizon) {
      const n = this.tape[this.cursor++]
      const at = this.startedAt + (n.t - this.startedPos)
      this.put(n, at, at + n.dur)
    }
    this.scheduled = this.scheduled.filter((s) => s.until > now)
  }

  protected put(n: Note, at: number, until: number): void {
    const handle = this.sink.schedule(n.pitch, at, until)
    this.scheduled.push({ handle, at, until })
    this.emit({ type: 'scheduled', pitch: n.pitch, at, until, tapeT: n.t })
  }

  protected emit(e: CassetteEvent): void {
    this.o.onEvent?.(e)
  }
}

/**
 * The opus as the tape holds it: the user's melody (the only part with notes today). Motifs are ids without
 * notes, so they are not heard yet `[proposal]`: re-entry when the owner's motif list carries music.
 */
export function opusNotes(state: NarrativeState | undefined): Note[] {
  if (!state) return []
  return assembleOpus(state).userMelody?.notes ?? []
}

/** A sink that also plays live notes (the keyboard's monitor while recording). */
export interface CassetteAudio extends NoteSink {
  live(pitch: number, on: boolean): void
  dispose(): void
}

/**
 * The deck: one transport over the opus plus the live monitor, with the audio sink created lazily (the first
 * call that needs sound, which comes from a key press: the user gesture an AudioContext wants).
 * Before the sink exists, play/stop/rewind wait for it; live notes released meanwhile are dropped.
 */
export class CassetteDeck {
  transport?: CassetteTransport
  audio?: CassetteAudio
  private loading?: Promise<CassetteAudio>
  private readonly held = new Set<number>()
  readonly log: CassetteEvent[] = []

  constructor(
    private readonly o: {
      medium: () => readonly Note[]
      createAudio: () => Promise<CassetteAudio>
      onEvent?: (e: CassetteEvent) => void
      transport?: Omit<TransportOptions, 'medium' | 'onEvent'>
    },
  ) {}

  private disposed = false

  ready(): Promise<CassetteAudio> {
    return (this.loading ??= this.o.createAudio().then((audio) => {
      if (this.disposed) {
        audio.dispose() // the scene left while the sound was loading
        throw new Error('cassette deck disposed')
      }
      this.audio = audio
      this.transport = new CassetteTransport(audio, {
        ...this.o.transport,
        medium: this.o.medium,
        onEvent: (e) => {
          this.log.push(e)
          if (this.log.length > 400) this.log.splice(0, this.log.length - 400)
          this.o.onEvent?.(e)
        },
      })
      for (const p of this.held) audio.live(p, true)
      return audio
    }))
  }

  get playing(): boolean {
    return this.transport?.state === 'playing'
  }

  async play(): Promise<void> {
    await this.ready()
    this.transport!.play()
  }

  async stop(): Promise<void> {
    await this.ready()
    this.transport!.stop()
  }

  async toggle(): Promise<void> {
    await this.ready()
    if (this.playing) this.transport!.stop()
    else this.transport!.play()
  }

  async rewind(): Promise<void> {
    await this.ready()
    this.transport!.rewind()
  }

  /** Rewind and play from the top (the concert). */
  async playFromTop(): Promise<void> {
    await this.ready()
    this.transport!.rewind()
    this.transport!.play()
  }

  /** The keyboard's live tone while recording. */
  live(pitch: number, on: boolean): void {
    if (on) this.held.add(pitch)
    else this.held.delete(pitch)
    if (this.audio) this.audio.live(pitch, on)
    else if (on) void this.ready()
  }

  tick(): void {
    this.transport?.tick()
  }

  dispose(): void {
    this.disposed = true
    this.loading?.catch(() => {})
    this.transport?.stop()
    this.audio?.dispose()
    this.held.clear()
  }
}

/** The music room records onto this cassette (O97): its scene wiring rides on this module's lazy chunk. */
export { mountMusicRoom, withMusicRoom } from './musicRoom'
