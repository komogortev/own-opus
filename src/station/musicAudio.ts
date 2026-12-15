/**
 * Episode music, WebAudio half (`music.ts` holds the cues, the note data and when notes fall). Loaded lazily (own
 * chunk). No samples: every voice is an oscillator with an envelope.
 *
 *  - drone: two low sines a fifth apart through a slowly breathing low-pass;
 *  - hum: the lab's mains hum (a sine and its octave), very low;
 *  - space: detuned saw pads through a low-pass, a sine arpeggio on top into a feedback echo;
 *  - salon: a two-operator FM electric piano (the wrong era's sound for K. 525);
 *  - music box: a sine with a slightly sharp third partial and a fast decay, once.
 *
 * A scheduler looks 0.3 s ahead every 100 ms and makes nodes only for layers that are audible.
 * Levels `[proposal]`: the owner's ear decides.
 */
import { worldPause } from '@/universe/pause'
import { MUSIC_BOX, MUSIC_LAYERS, SALON, SPACE_ARP, SPACE_PAD, notesBetween, type MusicAudio, type MusicLayer, type Part } from './music'

const midiHz = (p: number) => 440 * 2 ** ((p - 69) / 12)

/** Linear gain of each layer at level 1. */
const PEAK: Record<MusicLayer, number> = { drone: 0.05, hum: 0.018, space: 0.11, salon: 0.1 }
const LOOKAHEAD_S = 0.3
const TICK_MS = 100

export function createMusicAudio(): MusicAudio {
  const ctx = new AudioContext()
  const unhold = worldPause.holdAudio(ctx) // pause world: the sound stands with the world
  // A page that started without a gesture holds the context suspended: the first key or click lets it run.
  const resume = () => void ctx.resume()
  resume()
  addEventListener('pointerdown', resume, { once: true })
  addEventListener('keydown', resume, { once: true })

  const master = ctx.createGain()
  master.gain.value = 1
  master.connect(ctx.destination)

  // Echo send: a feedback delay through a low-pass (a hall's tail, cheaply).
  const echoIn = ctx.createGain()
  echoIn.gain.value = 0.35
  const delay = ctx.createDelay(1)
  delay.delayTime.value = 0.37
  const fb = ctx.createGain()
  fb.gain.value = 0.42
  const damp = ctx.createBiquadFilter()
  damp.type = 'lowpass'
  damp.frequency.value = 2200
  echoIn.connect(delay).connect(damp).connect(fb).connect(delay)
  damp.connect(master)

  const bus = {} as Record<MusicLayer, GainNode>
  const level = {} as Record<MusicLayer, number>
  for (const l of MUSIC_LAYERS) {
    bus[l] = ctx.createGain()
    bus[l].gain.value = 0
    bus[l].connect(master)
    level[l] = 0
  }
  bus.space.connect(echoIn)
  bus.salon.connect(echoIn)

  const disposers: (() => void)[] = []

  // Drone: always running (cheap), heard only through its bus.
  const droneLp = ctx.createBiquadFilter()
  droneLp.type = 'lowpass'
  droneLp.frequency.value = 260
  droneLp.connect(bus.drone)
  const breath = ctx.createOscillator()
  breath.frequency.value = 0.05
  const breathDepth = ctx.createGain()
  breathDepth.gain.value = 120
  breath.connect(breathDepth).connect(droneLp.frequency)
  breath.start()
  for (const [hz, cents] of [[55, 0], [82.41, 4], [110, -3]] as const) {
    const o = ctx.createOscillator()
    o.frequency.value = hz
    o.detune.value = cents
    o.connect(droneLp)
    o.start()
    disposers.push(() => o.stop())
  }
  disposers.push(() => breath.stop())

  // Hum: mains and its octave.
  for (const [hz, g] of [[50, 1], [100, 0.45]] as const) {
    const o = ctx.createOscillator()
    o.frequency.value = hz
    const a = ctx.createGain()
    a.gain.value = g
    o.connect(a).connect(bus.hum)
    o.start()
    disposers.push(() => o.stop())
  }

  // Space pad's filter, shared by the pad voices.
  const padLp = ctx.createBiquadFilter()
  padLp.type = 'lowpass'
  padLp.frequency.value = 900
  padLp.Q.value = 0.7
  padLp.connect(bus.space)

  function env(g: GainNode, t: number, attack: number, peak: number, hold: number, release: number): number {
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(peak, t + attack)
    g.gain.setValueAtTime(peak, t + attack + hold)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release)
    return t + attack + hold + release
  }

  function pad(p: number, t: number, d: number): void {
    for (const cents of [-7, 6]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = midiHz(p)
      o.detune.value = cents
      const g = ctx.createGain()
      o.connect(g).connect(padLp)
      o.start(t)
      o.stop(env(g, t, 2.5, 0.09, Math.max(0, d - 2.5), 3))
    }
  }

  function ping(p: number, t: number, d: number): void {
    const o = ctx.createOscillator()
    o.frequency.value = midiHz(p)
    const g = ctx.createGain()
    o.connect(g).connect(bus.space)
    o.start(t)
    o.stop(env(g, t, 0.01, 0.18, 0, d + 0.5))
  }

  function piano(p: number, t: number, d: number): void {
    const f = midiHz(p)
    const car = ctx.createOscillator()
    car.frequency.value = f
    const mod = ctx.createOscillator()
    mod.frequency.value = f
    const index = ctx.createGain()
    index.gain.setValueAtTime(f * 2.2, t)
    index.gain.exponentialRampToValueAtTime(f * 0.15, t + 0.6)
    mod.connect(index).connect(car.frequency)
    const g = ctx.createGain()
    car.connect(g).connect(bus.salon)
    const end = env(g, t, 0.006, p < 50 ? 0.35 : 0.5, Math.max(0, d - 0.1), 0.6)
    car.start(t)
    mod.start(t)
    car.stop(end)
    mod.stop(end)
  }

  function chime(p: number, t: number): void {
    for (const [mult, peak, decay] of [[1, 0.22, 1.6], [3.02, 0.06, 0.5]] as const) {
      const o = ctx.createOscillator()
      o.frequency.value = midiHz(p) * mult
      const g = ctx.createGain()
      o.connect(g).connect(master)
      g.connect(echoIn)
      o.start(t)
      o.stop(env(g, t, 0.003, peak, 0, decay))
    }
  }

  // The scheduler: every layer's parts keep their own clock from the context's start, so a layer fading back in
  // picks up mid-loop (the station's speakers never stopped; he was only out of earshot).
  const origin = ctx.currentTime + 0.1
  let until = origin
  let box: number | null = null
  const voices: [MusicLayer, Part, (p: number, t: number, d: number) => void][] = [
    ['space', SPACE_PAD, pad],
    ['space', SPACE_ARP, ping],
    ['salon', SALON, piano],
  ]
  const timer = setInterval(() => {
    const now = ctx.currentTime
    const to = now + LOOKAHEAD_S
    const from = Math.max(until, now)
    for (const [layer, part, play] of voices) {
      if (level[layer] <= 0) continue
      for (const x of notesBetween(part, origin, from, to)) play(x.p, x.t, x.d)
    }
    if (box !== null) {
      for (const x of notesBetween(MUSIC_BOX, box, from, to, true)) chime(x.p, x.t)
      if (to > box + MUSIC_BOX.loopBeats * (60 / MUSIC_BOX.bpm)) box = null
    }
    until = to
  }, TICK_MS)

  return {
    level(layer, v, rampS) {
      // Notes are made only while a layer is audible: a layer coming in starts from the next tick (its pad at the next chord).
      level[layer] = v
      const g = bus[layer].gain
      const now = ctx.currentTime
      g.cancelScheduledValues(now)
      g.setValueAtTime(g.value, now)
      g.linearRampToValueAtTime(v * PEAK[layer], now + Math.max(0.05, rampS))
    },
    musicBox() {
      box = ctx.currentTime + 0.4
    },
    dispose() {
      clearInterval(timer)
      removeEventListener('pointerdown', resume)
      removeEventListener('keydown', resume)
      for (const d of disposers) d()
      unhold()
      void ctx.close()
    },
  }
}
