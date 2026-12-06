/**
 * Episode music (owner 2026-12-04, all Recommended picks of the polish pass: source S-A, built in code). The music
 * follows the episode mood (`render/episodeMood.ts`), so one hook covers every episode: each `MoodRig.set` names a cue.
 *
 *  - Opening: no music, no hum (owner 2026-12-04: the hum removed; light music open). After his first answer (`opening.lab`) a music box plays one phrase of the record
 *    (Mozart, Piano Sonata K. 545, opening, public domain), once per run.
 *  - Zoo: the society's space music on the station speakers (SCENARIO §7 proposal: the era's cliché), under the murmur.
 *  - Reception: a salon piece in the wrong era's sound: the opening of K. 525 on an electric piano (the epoch muddle).
 *  - Concert: no score. The opus on the tape is the only music; the hall's murmur, hush and applause stay.
 *  - Roam: the space music near the lobby and bar speakers, by distance; no drone (owner 2026-12-04).
 *
 * The drone and the hum are no scene's sound now (owner 2026-12-04 playthrough: "sounds like station energy sector
 * overload, save it as such and remove from scenes"): `OVERLOAD_LAYERS` keeps them for that incident, unused until then.
 *
 * This file is the headless half (cues, note data, levels, when notes fall); the WebAudio half is `musicAudio.ts`,
 * loaded lazily (own chunk) like the cassette's and the hall's. Levels and tempi are `[proposal]`: the owner's ear decides.
 * It lives in `station/` because it reads the station's places (the speakers) and is wired beside the mood rig.
 */
import type { MoodId } from '@/render/episodeMood'
import { PAVILIONS } from './pavilions'
import { deckFloorY } from './sectorLayout'

export type MusicCue = 'roam' | 'lab' | 'zoo' | 'reception' | 'silence'
export type MusicLayer = 'drone' | 'hum' | 'space' | 'salon'
export const MUSIC_LAYERS: readonly MusicLayer[] = ['drone', 'hum', 'space', 'salon']
/** The station's energy-sector overload (owner 2026-12-04): drone + hum together; no cue plays them yet. */
export const OVERLOAD_LAYERS: readonly MusicLayer[] = ['drone', 'hum']

/** The cue each mood carries. */
export function cueForMood(id: MoodId): MusicCue {
  switch (id) {
    case 'street':
      return 'roam'
    case 'opening.wake':
    case 'opening.lab':
      return 'lab'
    case 'zoo.exhibit':
      return 'zoo'
    case 'reception.evening':
      return 'reception'
    case 'concert.house':
    case 'concert.confirm':
    case 'concert.defy':
      return 'silence'
  }
}

/** Layer levels (0..1) for a cue; `speaker` = how close he is to a station speaker (roam only). */
export function layerTargets(cue: MusicCue, speaker: number): Record<MusicLayer, number> {
  const t: Record<MusicLayer, number> = { drone: 0, hum: 0, space: 0, salon: 0 }
  if (cue === 'roam') t.space = 0.8 * speaker
  // 'lab': nothing (owner 2026-12-04 playthrough: the hum removed; light music there is open). The music box still plays.
  else if (cue === 'zoo') t.space = 1
  else if (cue === 'reception') t.salon = 1
  return t
}

export interface Vec3 { x: number; y: number; z: number }

/** The station speakers that play the space music on a roam: the hotel reception (lobby) and the bar, deck 1. */
export const MUSIC_SPEAKERS: readonly Vec3[] = ['rec', 'bar'].map((id) => {
  const p = PAVILIONS.find((q) => q.id === id)!
  return { x: p.x, y: deckFloorY(p.deck) + 1.6, z: p.z }
})

/** Full level inside `inner` m of a speaker, nothing past `outer`; the nearest speaker wins. */
export const SPEAKER_REACH = { inner: 6, outer: 22 } as const

export function speakerLevel(at: Vec3, speakers: readonly Vec3[] = MUSIC_SPEAKERS, reach = SPEAKER_REACH): number {
  let best = 0
  for (const s of speakers) {
    const d = Math.hypot(at.x - s.x, at.y - s.y, at.z - s.z)
    best = Math.max(best, Math.min(1, Math.max(0, (reach.outer - d) / (reach.outer - reach.inner))))
  }
  return best
}

// ─── Note data ───────────────────────────────────────────────────────────────

/** One note: MIDI pitch, start and length in beats. */
export interface Note { p: number; at: number; d: number }
/** A looping (or one-shot) part. */
export interface Part { notes: readonly Note[]; loopBeats: number; bpm: number }

const n = (p: number, at: number, d: number): Note => ({ p, at, d })

/** K. 545, I, bars 1–4, right hand (simplified ornament), for the music box. One-shot. */
export const MUSIC_BOX: Part = {
  bpm: 76,
  loopBeats: 16,
  notes: [n(72, 0, 2), n(76, 2, 1), n(79, 3, 1), n(71, 4, 1.5), n(72, 5.5, 0.25), n(74, 5.75, 0.25), n(72, 6, 2),
    n(81, 8, 2), n(79, 10, 1), n(84, 11, 1), n(79, 12, 0.5), n(77, 12.5, 0.5), n(76, 13, 0.5), n(77, 13.5, 0.5), n(76, 14, 2)],
}

/** K. 525, I, bars 1–4 (melody and a bass per bar), then two bars' rest. Loops. */
export const SALON: Part = {
  bpm: 112,
  loopBeats: 24,
  notes: [
    n(67, 0, 1), n(62, 1.5, 0.5), n(67, 2, 1), n(62, 3.5, 0.5),
    n(67, 4, 0.5), n(62, 4.5, 0.5), n(67, 5, 0.5), n(71, 5.5, 0.5), n(74, 6, 2),
    n(72, 8, 1), n(69, 9.5, 0.5), n(72, 10, 1), n(69, 11.5, 0.5),
    n(72, 12, 0.5), n(69, 12.5, 0.5), n(66, 13, 0.5), n(69, 13.5, 0.5), n(62, 14, 2),
    n(43, 0, 3.5), n(43, 4, 3.5), n(38, 8, 3.5), n(38, 12, 3.5),
  ],
}

/** The space music's chords (Cmaj7, Am9, Fmaj7, Gsus), 8 beats each at 60 bpm. */
const SPACE_CHORDS: readonly (readonly number[])[] = [[48, 55, 59, 64], [45, 52, 59, 60], [41, 53, 57, 64], [43, 50, 57, 62]]
const ARP_ORDER = [0, 2, 1, 3, 2, 1, 3, 2]

/** Pad: each chord held for its 8 beats (the voice's own release overlaps the next). Loops. */
export const SPACE_PAD: Part = { bpm: 60, loopBeats: 32, notes: SPACE_CHORDS.flatMap((c, i) => c.map((p) => n(p, i * 8, 8))) }

/** Arpeggio: the chord's tones two octaves up, in eighths. Loops. */
export const SPACE_ARP: Part = {
  bpm: 60,
  loopBeats: 32,
  notes: SPACE_CHORDS.flatMap((c, i) => Array.from({ length: 16 }, (_, k) => n(c[ARP_ORDER[k % ARP_ORDER.length]] + 24, i * 8 + k * 0.5, 0.45))),
}

/** A note placed in time: start and length in seconds. */
export interface Timed { p: number; t: number; d: number }

/**
 * The notes of `part` that start in [from, to) seconds, for a part started at `origin` (s). Looping parts repeat
 * every `loopBeats`; `once` plays the first pass only.
 */
export function notesBetween(part: Part, origin: number, from: number, to: number, once = false): Timed[] {
  const spb = 60 / part.bpm
  const loopS = part.loopBeats * spb
  const out: Timed[] = []
  if (to <= from) return out
  const first = Math.max(0, Math.floor((from - origin) / loopS))
  const last = once ? 0 : Math.floor((to - origin) / loopS)
  for (let k = first; k <= last; k++) {
    for (const note of part.notes) {
      const t = origin + k * loopS + note.at * spb
      if (t >= from && t < to) out.push({ p: note.p, t, d: note.d * spb })
    }
  }
  return out.sort((a, b) => a.t - b.t)
}

// ─── The director ────────────────────────────────────────────────────────────

/** The WebAudio half (`musicAudio.ts`). */
export interface MusicAudio {
  /** Ease a layer to `level` (0..1) over `rampS` s. */
  level(layer: MusicLayer, level: number, rampS: number): void
  /** Play the music box's phrase once, from now. */
  musicBox(): void
  dispose(): void
}

/** The shortest fade between cues, s (a mood set "at once" still fades the music). */
export const MIN_FADE_S = 1.5
/** How often the speaker level is re-read, s. */
const SPEAKER_POLL_S = 0.25

/** Turns mood changes and his position into layer levels; holds them while the audio loads. */
export class MusicDirector {
  cue: MusicCue = 'silence'
  /** Levels last sent (or to be sent once the audio is there). */
  readonly sent: Record<MusicLayer, number> = { drone: 0, hum: 0, space: 0, salon: 0 }
  private audio?: MusicAudio
  private requested = false
  private disposed = false
  private boxPlayed = false
  private boxPending = false
  private speaker = 0
  private poll = 0

  constructor(
    private readonly create?: () => Promise<MusicAudio>,
    private readonly speakers: readonly Vec3[] = MUSIC_SPEAKERS,
  ) {}

  /** The mood rig's hook: every `MoodRig.set`. */
  mood(id: MoodId, rampS = 2): void {
    if (id === 'opening.wake') this.boxPlayed = false // a new run's Opening
    if (id === 'opening.lab' && !this.boxPlayed) this.boxPlayed = this.boxPending = true
    this.cue = cueForMood(id)
    this.ensure()
    this.push(Math.max(MIN_FADE_S, rampS))
  }

  /** Once per rendered frame with his position (station-local). */
  update(dt: number, at: Vec3): void {
    this.poll += dt
    if (this.poll < SPEAKER_POLL_S) return
    this.poll = 0
    const s = speakerLevel(at, this.speakers)
    if (Math.abs(s - this.speaker) < 0.02 && !(s === 0 && this.speaker > 0)) return
    this.speaker = s
    this.push(0.5)
  }

  private ensure(): void {
    if (this.requested || !this.create) return
    this.requested = true
    void this.create().then((a) => {
      if (this.disposed) return a.dispose()
      this.audio = a
      for (const l of MUSIC_LAYERS) a.level(l, this.sent[l], MIN_FADE_S)
      if (this.boxPending) (this.boxPending = false), a.musicBox()
    })
  }

  private push(rampS: number): void {
    const t = layerTargets(this.cue, this.speaker)
    for (const l of MUSIC_LAYERS) {
      if (t[l] === this.sent[l]) continue
      this.sent[l] = t[l]
      this.audio?.level(l, t[l], rampS)
    }
    if (this.boxPending && this.audio) (this.boxPending = false), this.audio.musicBox()
  }

  dispose(): void {
    this.disposed = true
    this.audio?.dispose()
    this.audio = undefined
  }
}
