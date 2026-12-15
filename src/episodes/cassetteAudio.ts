/**
 * The cassette player's sound (EPISODES §4i): the thin WebAudio adapter behind `CassetteDeck`. Loaded lazily (its
 * own chunk) and created on a user gesture (the first key press that needs sound). Everything that decides WHEN a
 * note plays is in `cassette.ts` and tested headless; this file only turns scheduled notes into nodes.
 *
 * Chain: voices (one oscillator + envelope per note) → low-pass (the tape's dull top) → master → destination.
 * Wow and flutter: two slow LFOs summed onto every voice's `detune` (cents). Hiss: looped white noise through a
 * high-pass, faded in while the tape runs. Parameters: `CASSETTE_CHARACTER` [proposal]; the owner's ear decides.
 */
import { worldPause } from '@/universe/pause'
import { CASSETTE_CHARACTER, type CassetteAudio, type CassetteCharacter } from './cassette'

const midiHz = (p: number) => 440 * 2 ** ((p - 69) / 12)

interface Voice { osc: OscillatorNode; env: GainNode; start: number; until: number }

export function createCassetteAudio(character: CassetteCharacter = CASSETTE_CHARACTER): CassetteAudio {
  const c = character
  const ctx = new AudioContext()
  const unhold = worldPause.holdAudio(ctx) // pause world: the sound stands with the world
  void ctx.resume()

  const master = ctx.createGain()
  master.gain.value = 0.9
  master.connect(ctx.destination)
  const lowpass = ctx.createBiquadFilter()
  lowpass.type = 'lowpass'
  lowpass.frequency.value = c.lowpassHz
  lowpass.Q.value = 0.5
  lowpass.connect(master)

  // Wow + flutter → a shared detune bus (cents).
  const detune = ctx.createGain()
  detune.gain.value = 1
  const lfo = (hz: number, cents: number) => {
    const o = ctx.createOscillator()
    o.frequency.value = hz
    const g = ctx.createGain()
    g.gain.value = cents
    o.connect(g).connect(detune)
    o.start()
    return o
  }
  const lfos = [lfo(c.wowHz, c.wowCents), lfo(c.flutterHz, c.flutterCents)]

  // Hiss: 2 s of white noise, looped, high-passed, gain 0 until the tape runs.
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const hissSrc = ctx.createBufferSource()
  hissSrc.buffer = noise
  hissSrc.loop = true
  const hissHp = ctx.createBiquadFilter()
  hissHp.type = 'highpass'
  hissHp.frequency.value = c.hissHighpassHz
  const hiss = ctx.createGain()
  hiss.gain.value = 0
  hissSrc.connect(hissHp).connect(hiss).connect(master)
  hissSrc.start()

  const voices = new Map<number, Voice>()
  const liveVoices = new Map<number, Voice>()
  let next = 1

  const startVoice = (pitch: number, at: number): Voice => {
    const osc = ctx.createOscillator()
    osc.type = c.wave
    osc.frequency.value = midiHz(pitch)
    detune.connect(osc.detune)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(c.voiceGain, at + c.attackS)
    osc.connect(env).connect(lowpass)
    osc.start(at)
    return { osc, env, start: at, until: Infinity }
  }
  const release = (v: Voice, at: number) => {
    const t = Math.max(at, ctx.currentTime)
    v.env.gain.cancelScheduledValues(t)
    v.env.gain.setValueAtTime(t > ctx.currentTime ? c.voiceGain : v.env.gain.value, t)
    v.env.gain.linearRampToValueAtTime(0, t + c.releaseS)
    v.osc.stop(t + c.releaseS + 0.02)
    v.until = t
    v.osc.onended = () => {
      try { detune.disconnect(v.osc.detune) } catch { /* already gone */ }
      v.env.disconnect()
    }
  }

  return {
    now: () => ctx.currentTime,
    schedule(pitch, at, until) {
      const h = next++
      const v = startVoice(pitch, at)
      release(v, until)
      voices.set(h, v)
      // Forget finished voices.
      for (const [k, x] of voices) if (x.until + c.releaseS + 0.1 < ctx.currentTime) voices.delete(k)
      return h
    },
    cancel(h, at) {
      const v = voices.get(h)
      if (!v) return
      voices.delete(h)
      const t = Math.max(at, ctx.currentTime)
      v.env.gain.cancelScheduledValues(0)
      if (v.start >= t) {
        // Pending: never starts (a stop at or before the start time means the source never plays).
        v.env.gain.setValueAtTime(0, ctx.currentTime)
        v.osc.stop(t)
      } else {
        // Sounding: a 30 ms fade, then stop.
        v.env.gain.setValueAtTime(v.env.gain.value, t)
        v.env.gain.linearRampToValueAtTime(0, t + 0.03)
        v.osc.stop(t + 0.05)
      }
    },
    running(on, at) {
      hiss.gain.cancelScheduledValues(at)
      hiss.gain.setValueAtTime(hiss.gain.value, at)
      hiss.gain.linearRampToValueAtTime(on ? c.hissGain : 0, at + 0.15)
    },
    live(pitch, on) {
      if (on) {
        if (liveVoices.has(pitch)) return
        if (ctx.state === 'suspended') void ctx.resume()
        liveVoices.set(pitch, startVoice(pitch, ctx.currentTime))
      } else {
        const v = liveVoices.get(pitch)
        if (!v) return
        liveVoices.delete(pitch)
        release(v, ctx.currentTime)
      }
    },
    dispose() {
      for (const o of lfos) o.stop()
      hissSrc.stop()
      voices.clear()
      liveVoices.clear()
      unhold()
      void ctx.close()
    },
  }
}
