/**
 * The music room's play (owner order O97, playthrough 2026-12-05 round 3: "each instrument on interaction plays one of a
 * couple of tunes, and it can be recorded onto the cassette; simple interaction, no keyboard input"). Ledger Q52
 * `[assumed]` (its Recommended, built while open): the melody keyboard (K) stays as it is; the instruments are a second
 * source of motifs.
 *
 * Headless: which instrument is in reach (where he stands to play is the room's, `station/rooms/musicRoom.ts`), what the
 * interact key does there, and what a recording writes. The sound is `musicRoomAudio.ts`, behind `play`.
 *
 * The key, at an instrument: plays its next tune. For `RECORD_WINDOW_S` after, the same key at the same instrument
 * records that tune onto the cassette instead (the hint says so); after a recording, or once the window closes, the key
 * plays the next tune again. Walking to another instrument drops the pending recording.
 *
 * The recording: the cassette's medium is the opus (`cassette.ts`): the tune's notes go onto `opus.userMelody` after the
 * notes already there (a keyboard take is kept, with its mode; a silent take gives way to the notes), and the narrative
 * state holds the tune as a motif (`room.<instrument>.<tune>`, gained once, logged as a `motif` event). Motif ids the
 * registry does not know are skipped by every reader (`narrative/motifs.ts`), so these change no verdict until the
 * owner's motif list names them `[proposal]`.
 */
import { worldNowS } from '@/universe/pause'
import type { PromptPoint } from './dayCycle'
import { appendLog, type NarrativeState, type Note } from '@/narrative/store'
import { logBranch } from '@/narrative/branchLog'
import { instrumentSpots, type InstrumentId, type InstrumentSpot } from '@/station/rooms/musicRoom'

export { instrumentSpots, type InstrumentSpot }

export type Voice = 'piano' | 'chimes' | 'strings' | 'drum'

export interface Tune {
  id: string
  title: string
  notes: readonly Note[]
}

export interface Instrument {
  id: InstrumentId
  label: string
  voice: Voice
  tunes: readonly Tune[]
}

/** Notes from [pitch, beats] pairs at `bpm`; pitch 0 = a rest. Each note sounds 90 % of its length. */
function seq(bpm: number, steps: readonly (readonly [number, number])[]): Note[] {
  const beat = 60 / bpm
  const out: Note[] = []
  let t = 0
  for (const [pitch, beats] of steps) {
    if (pitch) out.push({ pitch, t: +t.toFixed(3), dur: +(beats * beat * 0.9).toFixed(3) })
    t += beats * beat
  }
  return out
}

/**
 * The tunes `[proposal]`: short, public-domain openings a composer's room would offer; the owner's ear decides. MIDI
 * pitches (60 = C4). The drum's pitches pick its tone (low = the shell, high = the rim).
 */
export const INSTRUMENTS: readonly Instrument[] = [
  {
    id: 'piano',
    label: 'Piano',
    voice: 'piano',
    tunes: [
      // Mozart, Variations on "Ah vous dirai-je, Maman" (K. 265): the theme.
      { id: 'maman', title: 'Ah vous dirai-je, Maman', notes: seq(120, [[60, 1], [60, 1], [67, 1], [67, 1], [69, 1], [69, 1], [67, 2], [65, 1], [65, 1], [64, 1], [64, 1], [62, 1], [62, 1], [60, 2]]) },
      // Mozart, Sonata in C (K. 545): the opening phrase.
      { id: 'facile', title: 'Sonata facile', notes: seq(132, [[72, 2], [76, 1], [79, 1], [71, 3], [72, 0.5], [74, 0.5], [72, 2], [0, 1], [81, 2], [79, 1], [84, 1], [79, 1], [77, 1], [76, 2]]) },
    ],
  },
  {
    id: 'chimes',
    label: 'Chimes',
    voice: 'chimes',
    tunes: [
      // The Westminster quarters, the first two changes.
      { id: 'quarters', title: 'Westminster quarters', notes: seq(84, [[76, 1], [72, 1], [74, 1], [67, 2], [67, 1], [74, 1], [76, 1], [72, 2]]) },
      { id: 'cascade', title: 'Falling bells', notes: seq(150, [[84, 1], [83, 1], [81, 1], [79, 1], [77, 1], [76, 1], [74, 1], [72, 3]]) },
    ],
  },
  {
    id: 'violin',
    label: 'Violin',
    voice: 'strings',
    tunes: [
      // Mozart, Eine kleine Nachtmusik (K. 525): the opening call.
      { id: 'nachtmusik', title: 'Eine kleine Nachtmusik', notes: seq(132, [[67, 1.5], [0, 0.5], [62, 0.5], [67, 1.5], [0, 0.5], [62, 0.5], [67, 0.5], [62, 0.5], [67, 0.5], [71, 0.5], [74, 2]]) },
      // Mozart, Rondo alla turca (K. 331): the turn.
      { id: 'turca', title: 'Rondo alla turca', notes: seq(140, [[71, 0.5], [69, 0.5], [68, 0.5], [69, 0.5], [72, 2], [74, 0.5], [72, 0.5], [71, 0.5], [72, 0.5], [76, 2], [77, 0.5], [76, 0.5], [75, 0.5], [76, 0.5], [83, 1], [81, 1]]) },
    ],
  },
  {
    id: 'drum',
    label: 'Drum',
    voice: 'drum',
    tunes: [
      { id: 'march', title: 'March', notes: seq(112, [[50, 1], [50, 0.5], [50, 0.5], [50, 1], [50, 1], [50, 0.5], [50, 0.5], [50, 0.5], [50, 0.5], [45, 2]]) },
      { id: 'waltz', title: 'Waltz', notes: seq(150, [[45, 1], [57, 1], [57, 1], [45, 1], [57, 1], [57, 1], [45, 1], [57, 1], [57, 1], [45, 3]]) },
    ],
  },
]

/** How long after a tune the interact key records it instead of playing the next, s `[proposal]`. */
export const RECORD_WINDOW_S = 8
/** He plays an instrument from within this distance of its play spot, m `[proposal]` (shorter than a person's 2.5 m). */
export const PLAY_REACH_M = 1.3
/** Silence left between what is on the tape and a recorded tune, s. */
export const RECORD_GAP_S = 0.6

export const POINT_PREFIX_MUSIC = 'music:'

/** A tune's length, s (end of its last note). */
export function tuneLength(t: Tune): number {
  return t.notes.reduce((m, n) => Math.max(m, n.t + n.dur), 0)
}

export function motifId(instrument: string, tune: string): string {
  return `room.${instrument}.${tune}`
}

/** Records `tune` onto the cassette (the opus) and into the motifs held (see the file header). */
export function recordTune(state: NarrativeState, instrument: string, tune: Tune): void {
  const take = state.opus.userMelody
  const kept = take?.notes ?? []
  const start = kept.length ? kept.reduce((m, n) => Math.max(m, n.t + n.dur), 0) + RECORD_GAP_S : 0
  const notes = [...kept, ...tune.notes.map((n) => ({ pitch: n.pitch, t: +(start + n.t).toFixed(3), dur: n.dur }))]
  state.opus.userMelody = { notes, mode: take?.mode ?? 'add' }
  const id = motifId(instrument, tune.id)
  if (!state.motifs.includes(id)) state.motifs.push(id)
  appendLog(state, { kind: 'motif', motifId: id, label: `recorded: ${tune.title}` })
  logBranch(state, 'B14:tune')
}

export type MusicAction = { kind: 'play' | 'record'; instrument: InstrumentId; tune: string; title: string }

export interface MusicRoomOptions {
  /** Where he stands to play each instrument (the dressed room's; none at the prototype grade). */
  spots: () => readonly InstrumentSpot[]
  /** The narrative state the recording writes; undefined: plays only. */
  state: () => NarrativeState | undefined
  /** Sound a tune (`musicRoomAudio.ts`). */
  play: (voice: Voice, notes: readonly Note[]) => void
  /** Clock, s. Default the world clock (`worldNowS`, pause world). */
  now?: () => number
  /** One line for the story log / a toast. */
  say?: (text: string) => void
}

export class MusicRoom {
  private reachNow?: PromptPoint & { d: number }
  /** The next tune per instrument (index). */
  private readonly next = new Map<string, number>()
  /** The last tune played and until when its recording is offered. */
  private pending?: { instrument: InstrumentId; tune: Tune; until: number }

  constructor(private readonly o: MusicRoomOptions) {}

  private now(): number {
    return this.o.now ? this.o.now() : worldNowS() // the world clock: the record window waits out a pause
  }

  /** The instrument in reach as a prompt point (`interact.ts` picks it against people and other points). */
  get reach(): (PromptPoint & { d: number }) | undefined {
    return this.reachNow
  }

  owns(id: string): boolean {
    return id.startsWith(POINT_PREFIX_MUSIC)
  }

  /** His feet, every refresh: the nearest play spot in reach, and its prompt. */
  update(feet: { x: number; y: number; z: number }): void {
    let best: { spot: InstrumentSpot; d: number } | undefined
    for (const s of this.o.spots()) {
      if (Math.abs(feet.y - s.y) > 1.5) continue
      const d = Math.hypot(feet.x - s.x, feet.z - s.z)
      if (d <= PLAY_REACH_M && (!best || d < best.d)) best = { spot: s, d }
    }
    const inst = best && INSTRUMENTS.find((i) => i.id === best!.spot.id)
    if (!best || !inst) return void (this.reachNow = undefined)
    if (this.pending && this.pending.instrument !== inst.id) this.pending = undefined
    const rec = this.recordable()
    const prompt = rec ? `Record “${rec.tune.title}” onto the cassette` : `Play the ${inst.label.toLowerCase()}`
    this.reachNow = { id: `${POINT_PREFIX_MUSIC}${inst.id}`, x: best.spot.x, y: best.spot.y, z: best.spot.z, r: PLAY_REACH_M, speaker: inst.label, prompt, d: best.d }
  }

  private recordable(): { instrument: InstrumentId; tune: Tune } | undefined {
    const p = this.pending
    return p && this.now() <= p.until && this.o.state() ? p : undefined
  }

  /** The interact key at the instrument in reach: play its next tune, or record the one just played. */
  use(): MusicAction | undefined {
    const pt = this.reachNow
    const inst = pt && INSTRUMENTS.find((i) => `${POINT_PREFIX_MUSIC}${i.id}` === pt.id)
    if (!inst) return undefined
    const rec = this.recordable()
    const state = this.o.state()
    if (rec && rec.instrument === inst.id && state) {
      recordTune(state, inst.id, rec.tune)
      this.pending = undefined
      this.o.say?.(`Recorded onto the cassette: ${inst.label}, “${rec.tune.title}”`)
      return { kind: 'record', instrument: inst.id, tune: rec.tune.id, title: rec.tune.title }
    }
    const i = this.next.get(inst.id) ?? 0
    const tune = inst.tunes[i % inst.tunes.length]
    this.next.set(inst.id, i + 1)
    this.o.play(inst.voice, tune.notes)
    this.pending = { instrument: inst.id, tune, until: this.now() + RECORD_WINDOW_S }
    this.o.say?.(`${inst.label}: “${tune.title}”`)
    return { kind: 'play', instrument: inst.id, tune: tune.id, title: tune.title }
  }
}

/** Of two prompt points in reach, the nearer (either may be absent). */
export function nearerPoint<P extends { d: number }>(a: P | undefined, b: P | undefined): P | undefined {
  return !a ? b : !b ? a : b.d < a.d ? b : a
}

/**
 * The scene's music room: the instruments' play spots from the dressed rooms' placements, the sound loaded on the first
 * tune (its own chunk; the AudioContext needs the key press's gesture), `say` for the toast and the story log.
 */
export function mountMusicRoom(
  placements: readonly import('@/entities').Placement[],
  state: () => NarrativeState | undefined,
  say: (speaker: string, text: string) => void,
): { room: MusicRoom; dispose: () => void } {
  const spots = instrumentSpots(placements)
  let audio: Promise<import('./musicRoomAudio').MusicAudio> | undefined
  let disposed = false
  const room = new MusicRoom({
    spots: () => spots,
    state,
    play: (voice, notes) =>
      void (audio ??= import('./musicRoomAudio').then((m) => m.createMusicAudio())).then((a) => {
        if (!disposed) a.play(voice, notes)
      }),
    say: (text) => say('Music room', text),
  })
  return {
    room,
    dispose: () => {
      disposed = true
      void audio?.then((a) => a.dispose())
    },
  }
}

/**
 * The interact key's options with the music room in them (`game/interaction.ts`): the point in reach is the nearer of
 * the scene's prompt point and the instrument at his feet; using it plays / records when it is the instrument.
 */
export function withMusicRoom<P extends { id: string; d: number }, O extends { feet(): { x: number; y: number; z: number }; point(): P | undefined; usePoint(): void }>(
  music: { room: MusicRoom },
  o: O,
): O {
  let last: { id: string } | undefined
  return {
    ...o,
    point: () => {
      music.room.update(o.feet())
      last = nearerPoint<{ id: string; d: number }>(o.point(), music.room.reach)
      return last as P | undefined
    },
    usePoint: () => void (last && music.room.owns(last.id) ? music.room.use() : o.usePoint()),
  }
}
