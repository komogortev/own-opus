// @vitest-environment happy-dom
/**
 * The cassette transport, headless (EPISODES §4i): notes + play/stop/rewind → scheduled events on a fake sink with a
 * hand-moved clock. House rule: every check runs first against a planted defect and must fail there.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createState, type Note } from '@/narrative/store'
import { CassetteDeck, CassetteTransport, opusNotes, type CassetteAudio, type CassetteEvent, type NoteSink } from './cassette'
import { MelodyKeyboard } from './melodyKeyboard'

class FakeSink implements CassetteAudio {
  t = 100
  next = 1
  readonly notes = new Map<number, { pitch: number; at: number; until: number; cancelledAt?: number }>()
  readonly runs: [boolean, number][] = []
  readonly liveLog: [number, boolean][] = []
  now() { return this.t }
  schedule(pitch: number, at: number, until: number) {
    const h = this.next++
    this.notes.set(h, { pitch, at, until })
    return h
  }
  cancel(h: number, at: number) { this.notes.get(h)!.cancelledAt = at }
  running(on: boolean, at: number) { this.runs.push([on, at]) }
  live(pitch: number, on: boolean) { this.liveLog.push([pitch, on]) }
  dispose() {}
  /** Notes that actually sound: [pitch, start, end] (a cancel before start = silent; after = cut). */
  heard(): [number, number, number][] {
    return [...this.notes.values()]
      .filter((n) => n.cancelledAt === undefined || n.cancelledAt > n.at)
      .map((n) => [n.pitch, n.at, Math.min(n.until, n.cancelledAt ?? Infinity)] as [number, number, number])
  }
}

const TAPE: Note[] = [
  { pitch: 60, t: 0, dur: 0.5 },
  { pitch: 64, t: 0.5, dur: 0.25 },
  { pitch: 67, t: 1.0, dur: 1.0 },
]
type Ctor = new (sink: NoteSink, o: ConstructorParameters<typeof CassetteTransport>[1]) => CassetteTransport

/** Plays the tape from t=100, ticking every 1/60 s until `untilT`. */
function runFor(sink: FakeSink, tr: CassetteTransport, untilT: number) {
  while (sink.t < untilT - 1e-9) {
    sink.t = +(sink.t + 1 / 60).toFixed(6)
    tr.tick()
  }
}

// ─── Timing ────────────────────────────────────────────────────────────────────

function timingCheck(T: Ctor): boolean {
  const sink = new FakeSink()
  const tr = new T(sink, { medium: () => TAPE })
  tr.play()
  runFor(sink, tr, 103)
  const want = [[60, 100, 100.5], [64, 100.5, 100.75], [67, 101, 102]]
  const got = sink.heard().map(([p, a, b]) => [p, +a.toFixed(6), +b.toFixed(6)])
  return JSON.stringify(got) === JSON.stringify(want)
}

describe('cassette transport: timing', () => {
  it('planted defect first: scheduling at tape time instead of clock time fails', () => {
    class TapeTime extends CassetteTransport {
      protected override put(n: Note, _at: number, _until: number) { super.put(n, n.t, n.t + n.dur) }
    }
    expect(timingCheck(TapeTime)).toBe(false)
  })

  it('planted defect: a transport that drops the duration (until = at) fails', () => {
    class NoDur extends CassetteTransport {
      protected override put(n: Note, at: number) { super.put(n, at, at) }
    }
    expect(timingCheck(NoDur)).toBe(false)
  })

  it('known positive: notes at t/dur start and stop at play time + t, + dur', () => {
    expect(timingCheck(CassetteTransport)).toBe(true)
  })

  it('the look-ahead hands notes over early, never late, and never twice', () => {
    const sink = new FakeSink()
    const tr = new CassetteTransport(sink, { medium: () => TAPE, lookahead: 0.2 })
    tr.play()
    expect([...sink.notes.values()].map((n) => n.pitch)).toEqual([60]) // t=0 within 0.2 s; 64 at 0.5 not yet
    sink.t = 100.31
    tr.tick()
    expect([...sink.notes.values()].map((n) => n.pitch)).toEqual([60, 64])
    tr.tick()
    expect(sink.notes.size).toBe(2)
  })

  it('end of tape: content end + tail → `end`, transport stopped, hiss off', () => {
    const sink = new FakeSink()
    const ev: CassetteEvent[] = []
    const tr = new CassetteTransport(sink, { medium: () => TAPE, tailS: 0.5, onEvent: (e) => ev.push(e) })
    tr.play()
    runFor(sink, tr, 102.4)
    expect(tr.state).toBe('playing')
    runFor(sink, tr, 102.6)
    expect(tr.state).toBe('stopped')
    const end = ev.find((e) => e.type === 'end')
    expect(end && end.type === 'end' && end.position).toBeCloseTo(2.5)
    expect(sink.runs.map(([on]) => on)).toEqual([true, false])
    // Play again after the run-out: from the top.
    tr.play()
    expect(tr.position()).toBe(0)
  })
})

// ─── Stop and rewind ───────────────────────────────────────────────────────────

/** Stop at 100.6: the sounding E is cut there, the pending G never starts; nothing left pending. */
function stopCheck(T: Ctor): boolean {
  const sink = new FakeSink()
  const tr = new T(sink, { medium: () => TAPE, lookahead: 0.6 })
  tr.play()
  runFor(sink, tr, 100.6) // look-ahead 0.6 → G (t=1.0) already handed to the sink
  const gScheduled = [...sink.notes.values()].some((n) => n.pitch === 67)
  tr.stop()
  sink.t = 105
  tr.tick()
  const heard = sink.heard().map(([p, a, b]) => [p, +a.toFixed(3), +b.toFixed(3)])
  return gScheduled && JSON.stringify(heard) === JSON.stringify([[60, 100, 100.5], [64, 100.5, 100.6]]) && tr.pending(100.6) === 0
}

describe('cassette transport: stop cancels pending', () => {
  it('planted defect first: a stop that only flips the state (no cancel) fails', () => {
    class NoCancel extends CassetteTransport {
      override stop() { if (this.state === 'playing') { this.pos = this.position(); this.state = 'stopped' } }
    }
    expect(stopCheck(NoCancel)).toBe(false)
  })

  it('known positive: stop cuts the sounding note and cancels the pending one', () => {
    expect(stopCheck(CassetteTransport)).toBe(true)
  })

  it('play after stop resumes at the tape position; a note across the resume point plays its remainder', () => {
    const sink = new FakeSink()
    const tr = new CassetteTransport(sink, { medium: () => TAPE })
    tr.play()
    runFor(sink, tr, 101.5)
    tr.stop()
    expect(tr.position()).toBeCloseTo(1.5)
    sink.t = 200
    const before = sink.notes.size
    tr.play()
    const resumed = [...sink.notes.values()].slice(before)
    expect(resumed.map((n) => [n.pitch, n.at, +n.until.toFixed(3)])).toEqual([[67, 200, 200.5]])
  })
})

/** After a stop mid-tape, rewind → position 0, and the next play starts with the first note at the play instant. */
function rewindCheck(T: Ctor): boolean {
  const sink = new FakeSink()
  const tr = new T(sink, { medium: () => TAPE })
  tr.play()
  runFor(sink, tr, 101.2)
  tr.rewind()
  const atZero = tr.position() === 0 && tr.state === 'stopped'
  sink.t = 300
  const before = sink.notes.size
  tr.play()
  const first = [...sink.notes.values()][before]
  return atZero && !!first && first.pitch === 60 && first.at === 300
}

describe('cassette transport: rewind', () => {
  it('planted defect first: a rewind that only stops (keeps the position) fails', () => {
    class StopOnly extends CassetteTransport {
      override rewind() { this.stop() }
    }
    expect(rewindCheck(StopOnly)).toBe(false)
  })

  it('known positive: rewind returns the tape to 0; play starts from the first note', () => {
    expect(rewindCheck(CassetteTransport)).toBe(true)
  })

  it('rewind while playing stops first (pending notes cancelled)', () => {
    const sink = new FakeSink()
    const tr = new CassetteTransport(sink, { medium: () => TAPE, lookahead: 2 })
    tr.play()
    tr.rewind()
    expect(tr.pending()).toBe(0)
    expect(sink.heard()).toEqual([]) // everything was still in the future at 100
  })
})

// ─── Keyboard → cassette ───────────────────────────────────────────────────────

let now = 0
const press = (type: 'keydown' | 'keyup', key: string, t: number) => {
  now = t
  document.body.dispatchEvent(new KeyboardEvent(type, { key, code: /^[a-z]$/.test(key) ? `Key${key.toUpperCase()}` : key, bubbles: true, cancelable: true }))
}
const tap = (k: string, a: number, b: number) => { press('keydown', k, a); press('keyup', k, b) }
const kbs: MelodyKeyboard[] = []
afterEach(() => kbs.splice(0).forEach((k) => k.close(now)))

/**
 * Real keyboard (happy-dom key events), real state: K-phrase z x q, Enter → the cassette (deck over the opus)
 * plays it back. Also: the keyboard's live tone reaches the cassette's monitor.
 */
async function recordingCheck(makeDeck: (state: ReturnType<typeof createState>, sink: FakeSink) => CassetteDeck) {
  const state = createState({ mode: 'normal' })
  const sink = new FakeSink()
  const deck = makeDeck(state, sink)
  await deck.ready() // in the scene the first key press starts the load; a note released before it lands is not heard
  const kb = new MelodyKeyboard({ state: () => state, clock: () => now, onNote: (p, on) => deck.live(p, on) })
  kbs.push(kb)
  kb.open(window)
  tap('z', 10.0, 10.5)
  tap('x', 10.52, 10.98)
  tap('q', 11.01, 11.24)
  press('keydown', 'Enter', 11.3)
  kb.close(12)
  await deck.play()
  runFor(sink, deck.transport!, 102)
  const played = sink.heard().map(([p, a, b]) => [p, +(a - 100).toFixed(3), +(b - a).toFixed(3)])
  return {
    ok: JSON.stringify(played) === JSON.stringify([[60, 0, 0.5], [62, 0.5, 0.5], [72, 1, 0.25]]),
    live: sink.liveLog,
  }
}

describe('keyboard → cassette recording', () => {
  it('planted defect first: a cassette that snapshots the opus when built (before the take) plays nothing', async () => {
    const r = await recordingCheck((state, sink) => {
      const frozen = opusNotes(state)
      return new CassetteDeck({ medium: () => frozen, createAudio: async () => sink })
    })
    expect(r.ok).toBe(false)
  })

  it('known positive: the committed take is on the tape, quantised, and plays back at its times', async () => {
    const r = await recordingCheck((state, sink) => new CassetteDeck({ medium: () => opusNotes(state), createAudio: async () => sink }))
    expect(r.ok).toBe(true)
    // The keyboard's live tone goes through the cassette's monitor (the stand-in sine is gone).
    expect(r.live.filter(([, on]) => on).map(([p]) => p)).toEqual([60, 62, 72])
    expect(r.live.filter(([, on]) => !on).map(([p]) => p)).toEqual([60, 62, 72])
  })

  it('replace vs add: the tape is the assembled opus (user melody notes either way)', () => {
    const s = createState({ mode: 'normal' })
    expect(opusNotes(s)).toEqual([])
    s.opus.userMelody = { mode: 'replace', notes: [{ pitch: 70, t: 0, dur: 0.25 }] }
    expect(opusNotes(s)).toEqual([{ pitch: 70, t: 0, dur: 0.25 }])
    expect(opusNotes(undefined)).toEqual([])
  })

  it('the audio is created once, lazily, on the first call that needs it', async () => {
    let made = 0
    const sink = new FakeSink()
    const deck = new CassetteDeck({ medium: () => TAPE, createAudio: async () => (made++, sink) })
    expect(made).toBe(0)
    deck.live(60, true) // first key press = the user gesture
    await deck.ready()
    await deck.toggle()
    await deck.toggle()
    expect(made).toBe(1)
    expect(sink.liveLog).toEqual([[60, true]]) // the note still held when the audio arrived starts then
  })

  it('planted defect first, then the real deck: disposing while the sound loads must not leave the audio alive', async () => {
    const leaks = async (Deck: typeof CassetteDeck) => {
      let resolve!: (a: CassetteAudio) => void
      let disposedAudio = false
      const sink = new FakeSink()
      sink.dispose = () => { disposedAudio = true }
      const deck = new Deck({ medium: () => TAPE, createAudio: () => new Promise((r) => (resolve = r)) })
      const pending = deck.ready().catch(() => null)
      deck.dispose()
      resolve(sink)
      const got = await pending
      return got !== null && !disposedAudio // the deck took the audio after dispose and nobody closes it
    }
    class Leaky extends CassetteDeck {
      override dispose() { /* forgets the in-flight load */ }
    }
    expect(await leaks(Leaky)).toBe(true)
    expect(await leaks(CassetteDeck)).toBe(false)
  })
})
