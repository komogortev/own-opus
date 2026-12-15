/**
 * The Concert and the cassette player's game side (M4.6d, moved out of `StationModule`). EPISODES §4i: one device; its
 * tape is the opus. At the concert he plays it from the top: his inner lines while it plays (source gap 1), the
 * Doctor's bow on its end (source gap 2), the public's reaction, then the end screen (owner 2026-12-02).
 * N1 (trial merge onto M4): the spoken order is `ConcertFlow` (the verdict resolves at the tape's end, before the
 * bow), and granted motifs show on the same toast (`motifToaster`).
 *
 * Scene pass 2026-12-03 (owner picks S-A, L-A, T-A; `docs/research/concert-assessment-2026-12-03.md`):
 *  - the public sits in rows facing the stage (`CONCERT_SEATS`), the personnel in the front row;
 *  - house lights down when the Concert starts, one light on the plinth (`render/episodeMood.ts`);
 *  - the button starts a hush (`HUSH_S`: the murmur drops), then the tape; after its last note `AFTER_TAPE_S` of
 *    silence, then the hall reacts by the verdict: confirm = everyone stands, the house warms, an ovation; defy = one
 *    in `DEFY_LEAVE_EVERY` gets up and leaves, the hall stays cold, a few hands. The bow's stage direction is acted
 *    (the Doctor stands, turns to the hall and bows) as its line shows;
 *  - the public stays behind the end card, then drifts out (`LEAVE_AFTER_CARD_S`) and the house lights come back.
 * P / R work within reach of the device.
 */
import type { CassetteDeck, CassetteEvent } from '@/episodes/cassette'
import type { CassetteDevice } from '@/episodes/cassetteDevice'
import { LINE_GAP_S, LineQueue, readerGap, type QueuedLine } from '@/episodes/lineQueue'
import { BOW_CUE, ConcertFlow } from '@/episodes/concertResolve'
import type { HallSound } from '@/episodes/hallSound'
import { motifToaster } from '@/episodes/motifToast'
import { modeAnnouncement } from '@/narrative/content/modeLines'
import type { Mode } from '@/narrative/engine/types'
import type { Outcome } from '@/narrative/store'
import type { ReactionEngine } from '@/narrative'
import type { MoodId } from '@/render/episodeMood'
import { castEntry } from '@/characters/cast'
import { CONCERT_SEATS, STAGE_FOCUS } from '@/station/venueDressings'
import type { NpcPawn } from '@/station/npc/NpcPawn'
import { keyBindings, keyLabel } from '@/input/keyBindings'
import type { StoryLog } from './storyLog'
import { ComeUp, type Spot } from './comeUp'
import { END_BEATS } from '@/narrative/content/endBeats'
import type { ToneChoice } from '@/narrative/content/visitContent'

/** The public's reaction after the concert tape ends, s, before the end screen `[proposal]`. */
export const AGITATION_S = 8
/** P / R reach the cassette player from this far, m [proposal]. */
export const DEVICE_REACH_M = 3
/** The hush between the button and the first note, s (T-A) `[proposal]`. */
export const HUSH_S = 2
/** Silence after the last note before anyone reacts, s (T-A) `[proposal]`. */
export const AFTER_TAPE_S = 2
/** The reaction's beat before the first spoken line, s. */
export const REACT_HOLD_S = 1.5
/** On a defy, every this-many-th of the public gets up and leaves (S-A) `[proposal]`. */
export const DEFY_LEAVE_EVERY = 3
/** The public drifts out this long after the end card shows, s: long enough to read the card over the hall `[proposal]`. */
export const LEAVE_AFTER_CARD_S = 20
/** The cue on the silent beat after the tape: the hall reacts by the verdict. */
export const REACT_CUE = 'react'

export { DOCTOR_WALK_CAP_S } from './comeUp'

export interface ConcertOptions {
  /** His feet; the Doctor walks up beside him before the end beats. Absent in older tests: asked where she sits. */
  him?(): Spot | undefined
  story: StoryLog
  /** On the dialogue bar: `kind` 'line' (said to him: waits for his key; `ms` holds it at least so long), else a notice. */
  show(speaker: string, text: string, ms?: number, kind?: 'line' | 'bark'): void
  engine(): Pick<ReactionEngine, 'state' | 'motifs'> | undefined
  /** The episode running now, if any. */
  episode(): string | undefined
  /** End the Concert (the director's `complete`: the last episode, so the sequence is done). */
  complete(): void
  /** Everyone on board (the crowd's pawns). */
  pawns(): readonly NpcPawn[]
  /** N1.1: the verdict, resolved once at the tape's end (`EpisodeWiring.resolveConcert`). */
  resolveConcert(): Outcome | null
  /** The station's light and haze (`StationLayer.mood`); absent in tests. */
  mood?(): { set(id: MoodId, rampS?: number): void } | undefined
  /** The hall's sound, made on first use. Default: the WebAudio one where the page has WebAudio, else none. */
  hall?(): Promise<HallSound>
}

const defaultHall = typeof AudioContext === 'undefined' ? undefined : async () => (await import('@/episodes/hallSoundAudio')).createHallSound()

export class Concert {
  /** He started the tape at the concert (the button). */
  played = false
  /** Seconds into the hush before the tape, or null. */
  hush: number | null = null
  /** Seconds into the public's reaction after the tape, or null. */
  agitation: number | null = null
  /** Seconds since the end card showed, until the public leaves; null otherwise. */
  afterCard: number | null = null
  /** The Concert's spoken lines: his inner lines while the tape plays, then the Doctor's bow. */
  readonly voice: LineQueue
  /** The cassette line's last event. */
  lastCassette = ''
  /** The deck and the device, once the scene has made them. */
  cassette?: { deck: CassetteDeck; device: CassetteDevice }
  /** N1: the spoken order at the stage, made on first use (it needs the engine's motifs); reset per episode. */
  private flow?: ConcertFlow
  /** N5: asks an end beat (T17, T18) and calls back with the answer (`PhaseTalk.ask`, set by `EpisodeFlow`). */
  ask?: (c: ToneChoice, done: (option: number) => void) => void
  /** The end beats are being asked (the end card waits for them). */
  beats = false
  private toaster?: (id: string) => boolean
  private hallSound?: HallSound
  private hallRequested = false
  /** Calls made while the hall's sound loads; run in order once it is there (review 2026-12-04 finding 6). */
  private hallQueued: ((h: HallSound) => void)[] = []
  private disposed = false
  /** The Doctor on her way up to him, before the end beats (playtest B5). */
  private comingUp: ComeUp | null = null

  constructor(private readonly o: ConcertOptions) {
    this.voice = new LineQueue((speaker, text, line) => {
      if (line.cue) this.cue(line.cue)
      if (!text) return // a beat of silence
      o.show(speaker, text, line.ms, 'line')
      o.story.say(`${speaker}: ${text}`)
    }, LINE_GAP_S, readerGap()) // dialogue pass: a long line waits to be read; the bar's advance key presses on
  }

  /**
   * The performance holds the stage: from the button through the hush, the tape, the silence and the hall's reaction
   * until the end card. While it does, the interact key offers no talk (R3 fix 1: once the cassette point was withdrawn
   * the host beside the plinth won the hint, "Talk to Theo Marsh", over the tape).
   */
  get performing(): boolean {
    return this.o.episode() === 'Concert' && (this.played || this.hush !== null || this.agitation !== null)
  }

  /** Every episode start: nothing played, no reaction, no lines queued. The Concert seats its house and dims it. */
  episodeStarted(episode?: string): void {
    this.played = false
    this.hush = null
    this.agitation = null
    this.afterCard = null
    this.comingUp = null
    this.voice.clear()
    this.flow = undefined
    if (episode !== 'Concert') {
      this.o.mood?.()?.set('street', 0)
      this.hallSound?.murmur(0, 0.5)
      return
    }
    this.seatHouse()
    this.o.mood?.()?.set('concert.house', 3)
    this.hall((h) => h.murmur(1, 2))
  }

  /** N1.5: a granted motif shows on the toast, once per motif (engine grants and PhaseTalk grants). */
  motif(id: string): boolean {
    const engine = this.o.engine()
    if (!engine) return false
    this.toaster ??= motifToaster(engine.motifs, (speaker, text) => (this.o.show(speaker, text), this.o.story.say(`${speaker}: ${text}`)))
    return this.toaster(id)
  }

  /** N3: the Opening's last line names the difficulty (spoken after the lab interview), after `before` (Opening pass T-A). */
  announceMode(mode: Mode, before: readonly QueuedLine[] = []): void {
    this.voice.push([...before, modeAnnouncement(mode)])
  }

  /** The concert button: the hall hushes, then the tape plays from the top (`step`). */
  playTape(): void {
    this.played = true
    if (this.o.episode() !== 'Concert') return void this.cassette?.deck.playFromTop()
    this.hush = 0
    this.hallSound?.murmur(0, HUSH_S * 0.8)
    this.o.story.say('the hall falls quiet')
  }

  /** The deck's events (the deck's `onEvent`). */
  onDeckEvent(e: CassetteEvent): void {
    const o = this.o
    this.lastCassette = e.type === 'scheduled' ? `scheduled pitch ${e.pitch} at ${e.at.toFixed(3)}–${e.until.toFixed(3)} s (tape ${e.tapeT})` : `${e.type} ${JSON.stringify(e)}`
    console.info('[cassette]', e.type, JSON.stringify(e))
    const atConcert = this.played && o.episode() === 'Concert'
    const engine = o.engine()
    if (atConcert && engine) this.flow ??= new ConcertFlow({ wiring: { resolveConcert: () => o.resolveConcert() }, state: () => engine.state, motifs: engine.motifs, title: (id) => castEntry(id).title })
    // N1.5 + source gap 1 (T14): what is on the tape, then one inner line per record motif (`ConcertFlow`, once).
    if (e.type === 'play' && atConcert && this.flow) this.voice.push(this.flow.onPlay())
    if (e.type !== 'end' || !atConcert) return
    // The tape has run out at the concert. N1.1: it resolves the verdict, then the bow (source gap 2) and the hall
    // read it (`ConcertFlow`); T-A: a silence first, then the reaction's beat (the cue), then the lines.
    const lines = this.flow?.onEnd() ?? []
    const beats: QueuedLine[] = [
      { speaker: '', text: '', hold: AFTER_TAPE_S },
      { speaker: '', text: '', hold: REACT_HOLD_S, cue: REACT_CUE },
    ]
    this.voice.push([...beats, ...lines])
    this.played = false
    this.agitation = 0
    o.story.say('the tape has ended: the hall is silent')
  }

  /** A cue on a spoken line: the hall's reaction, the Doctor's bow. */
  private cue(cue: string): void {
    if (cue === REACT_CUE) this.react(this.flow?.outcome ?? null)
    else if (cue === BOW_CUE) {
      const doctor = this.o.pawns().find((b) => b.cast?.id === 'director')
      if (!doctor) return
      // He rises in the front row, turns to the hall and bows.
      doctor.seated = false
      const [x, , z] = doctor.feet
      doctor.face(x, z - 10)
      doctor.bow()
      this.o.story.say('the Doctor rises in the front row and bows')
    }
  }

  /** The hall answers the verdict (S-A, L-A, T-A). No outcome reads as a defy. */
  private react(outcome: Outcome | null): void {
    const confirm = outcome?.verdict === 'confirm'
    const visitors = this.o.pawns().filter((b) => b.archetype.id === 'visitor')
    if (confirm) {
      for (const b of visitors) (b.seated = false), b.face(...STAGE_FOCUS)
      this.o.mood?.()?.set('concert.confirm', 2.5)
      this.hall((h) => h.applause('ovation'))
      this.o.story.say('the hall stands and applauds')
    } else {
      visitors.forEach((b, i) => {
        if (i % DEFY_LEAVE_EVERY === DEFY_LEAVE_EVERY - 1) b.reschedule([{ leave: true }])
      })
      this.o.mood?.()?.set('concert.defy', 3)
      this.hall((h) => h.applause('scattered'))
      this.o.story.say('a few hands; some of the hall get up and leave')
    }
  }

  /** The public sits: one seat each, front rows first, facing the plinth; anyone past the last seat stands at the back. */
  private seatHouse(): void {
    const visitors = this.o.pawns().filter((b) => b.archetype.id === 'visitor')
    visitors.forEach((b, i) => {
      const seat = CONCERT_SEATS[i]
      if (!seat) return void b.reschedule([{ volume: 'atrium-hall', zone: ['floor'], dwell: [1e6, 1e6], face: STAGE_FOCUS }])
      b.walker.placeAt({ x: seat[0], y: seat[1], z: seat[2] })
      b.reschedule([{ volume: 'atrium-hall', at: seat, dwell: [1e6, 1e6], face: STAGE_FOCUS, seated: true }])
    })
    this.o.story.say(`the house is seated: ${Math.min(visitors.length, CONCERT_SEATS.length)} of ${visitors.length} in the rows`)
  }

  /**
   * One fixed step: the hush runs out into the tape; the reaction runs and the end card waits for the last spoken
   * line as well; after the card the public leaves and the house lights come back.
   */
  stepAgitation(dt: number): void {
    if (this.hush !== null) {
      this.hush += dt
      if (this.hush >= HUSH_S) {
        this.hush = null
        void this.cassette?.deck.playFromTop()
      }
    }
    if (this.afterCard !== null) {
      this.afterCard += dt
      if (this.afterCard >= LEAVE_AFTER_CARD_S) {
        this.afterCard = null
        for (const b of this.o.pawns()) if (b.archetype.id === 'visitor') b.reschedule([{ leave: true }])
        this.o.mood?.()?.set('street', 6)
        this.hallSound?.murmur(0, 4)
        this.o.story.say('the public drifts out; the house lights come up')
      }
    }
    if (this.agitation === null) return
    this.agitation += dt
    if (this.agitation >= AGITATION_S && !this.voice.busy && this.doctorIsUp(dt)) {
      this.agitation = null
      // N5: the Doctor's question (T17) and his gesture (T18), then the end card.
      this.askBeats([...END_BEATS], () => {
        this.afterCard = 0
        this.o.complete() // the last episode: the sequence is done and the end screen shows
      })
    }
  }

  /** The beats open with her coming up to the stage: true once she stands beside him (or there is nobody to walk). */
  private doctorIsUp(dt: number): boolean {
    if (!this.comingUp) {
      const doctor = this.o.pawns().find((b) => b.cast?.id === 'director')
      const him = this.o.him
      if (!this.ask || !doctor || !him?.()) return true
      this.comingUp = new ComeUp(doctor, () => him()!)
      this.o.story.say('the Doctor comes up to the stage')
    }
    if (!this.comingUp.step(dt)) return false
    this.comingUp = null
    return true
  }

  /** Ask each beat in turn, then `done`; without an asker (tests, dev) straight to `done`. */
  private askBeats(beats: ToneChoice[], done: () => void): void {
    const next = beats.shift()
    if (!next || !this.ask || this.disposed) return void ((this.beats = false), done())
    this.beats = true
    this.o.story.say(`end beat: ${next.id}`)
    this.ask(next, () => this.askBeats(beats, done))
  }

  /**
   * The recorder, told to the player (SCENARIO: "the player is told he can record"): a prompt at the cassette player in
   * his quarters, naming the bound key. `at` = his chest; `busy` = a dialog or the recorder itself is up. `[proposal]`
   */
  recorderHint(at: { x: number; y: number; z: number }, busy: boolean): string | undefined {
    const d = this.cassette?.device
    if (busy || !d || d.place !== 'quarters' || d.distanceTo(at.x, at.y, at.z) > DEVICE_REACH_M) return undefined
    return `Record on the tape? [${keyLabel(keyBindings.get('melody'))}]`
  }

  /** Play/stop (the interact key at the player, `game/cassettePoint.ts`; P until pause world), R rewind: only within reach of the cassette player [proposal]. `at` = his chest (feet + 1 m). */
  key(k: 'p' | 'r', at: { x: number; y: number; z: number }): void {
    const c = this.cassette
    if (!c) return
    const d = c.device.distanceTo(at.x, at.y, at.z)
    if (d > DEVICE_REACH_M) {
      this.lastCassette = `out of reach: the cassette player is ${d.toFixed(1)} m away (in the ${c.device.place}); ${keyLabel(keyBindings.get('interact'))}/${keyLabel(keyBindings.get('cassetteRewind'))} work within ${DEVICE_REACH_M} m`
      this.o.show('Cassette player', `Too far away. The cassette player is ${c.device.place === 'stage' ? 'on the stage' : 'in your quarters'}.`) // [proposal]
      return
    }
    void (k === 'p' ? c.deck.toggle() : c.deck.rewind())
  }

  /** The scene is going: the deck is the scene's; the hall's sound is ours. */
  dispose(): void {
    this.disposed = true
    this.cassette = undefined
    this.hallSound?.dispose()
    this.hallSound = undefined
  }

  /** Run `fn` on the hall's sound, making it on first use (lazy chunk; a gesture has been made by then). Shared: the Zoo uses it too. */
  hall(fn: (h: HallSound) => void): void {
    if (this.hallSound) return fn(this.hallSound)
    const make = this.o.hall ?? defaultHall
    if (!make) return
    this.hallQueued.push(fn)
    if (this.hallRequested) return
    this.hallRequested = true
    void make().then((h) => {
      if (this.disposed) return h.dispose()
      this.hallSound = h
      for (const q of this.hallQueued.splice(0)) q(h)
    }).catch(() => ((this.hallRequested = false), (this.hallQueued = [])))
  }
}
