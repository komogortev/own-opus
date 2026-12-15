/**
 * The music room's sound (O97): the thin WebAudio adapter behind `MusicRoom.play`, loaded lazily (its own chunk) and
 * created on the first interact-key press at an instrument (the user gesture an AudioContext wants). What plays when is
 * `musicRoom.ts`, tested headless; this file only turns a tune's notes into nodes, synthesized like the cassette's
 * (`cassetteAudio.ts`): an oscillator and an envelope per note, a voice per instrument `[proposal]`, the owner's ear decides:
 *  - piano: a triangle with a quick attack and a decay (a struck string);
 *  - chimes: two sines (the fundamental and a bright partial), a long ring;
 *  - strings: a sawtooth through a low-pass, a slow attack, a little vibrato;
 *  - drum: a short sine whose pitch falls, with a burst of noise (the snares).
 */
import { worldPause } from '@/universe/pause'
import type { Note } from '@/narrative/store'
import type { Voice } from './musicRoom'

const midiHz = (p: number) => 440 * 2 ** ((p - 69) / 12)

export interface MusicAudio {
  play(voice: Voice, notes: readonly Note[]): void
  dispose(): void
}

export function createMusicAudio(): MusicAudio {
  const ctx = new AudioContext()
  const unhold = worldPause.holdAudio(ctx) // pause world: the sound stands with the world
  void ctx.resume()
  const master = ctx.createGain()
  master.gain.value = 0.8
  master.connect(ctx.destination)
  const noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

  /** One oscillator through an envelope: attack to `peak`, then an exponential fall to silence over `decay` s. */
  const tone = (type: OscillatorType, hz: number, at: number, peak: number, attack: number, decay: number, dest: AudioNode = master): OscillatorNode => {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.value = hz
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, at)
    env.gain.exponentialRampToValueAtTime(peak, at + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay)
    osc.connect(env).connect(dest)
    osc.start(at)
    osc.stop(at + attack + decay + 0.05)
    return osc
  }

  const voices: Record<Voice, (n: Note, at: number) => void> = {
    piano: (n, at) => {
      tone('triangle', midiHz(n.pitch), at, 0.22, 0.006, Math.max(0.5, n.dur * 1.6))
      tone('sine', midiHz(n.pitch) * 2, at, 0.05, 0.004, Math.max(0.3, n.dur))
    },
    chimes: (n, at) => {
      tone('sine', midiHz(n.pitch), at, 0.16, 0.003, 2.6)
      tone('sine', midiHz(n.pitch) * 2.76, at, 0.05, 0.002, 1.2)
    },
    strings: (n, at) => {
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 2400
      lp.connect(master)
      const osc = tone('sawtooth', midiHz(n.pitch), at, 0.09, 0.08, n.dur + 0.15, lp)
      const vib = ctx.createOscillator()
      vib.frequency.value = 5.5
      const depth = ctx.createGain()
      depth.gain.value = 9
      vib.connect(depth).connect(osc.detune)
      vib.start(at + 0.12)
      vib.stop(at + n.dur + 0.3)
    },
    drum: (n, at) => {
      const osc = tone('sine', midiHz(n.pitch) * 2, at, 0.5, 0.002, 0.22)
      osc.frequency.setValueAtTime(midiHz(n.pitch) * 2, at)
      osc.frequency.exponentialRampToValueAtTime(midiHz(n.pitch), at + 0.15)
      const src = ctx.createBufferSource()
      src.buffer = noise
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = n.pitch > 48 ? 1800 : 900
      const g = ctx.createGain()
      g.gain.setValueAtTime(n.pitch > 48 ? 0.25 : 0.12, at)
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.18)
      src.connect(hp).connect(g).connect(master)
      src.start(at)
      src.stop(at + 0.25)
    },
  }

  return {
    play(voice, notes) {
      const t0 = ctx.currentTime + 0.05
      for (const n of notes) voices[voice](n, t0 + n.t)
    },
    dispose() {
      unhold()
      void ctx.close()
    },
  }
}
