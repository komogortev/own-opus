/**
 * The hall's sound, WebAudio half (`hallSound.ts` holds the interface and the clap times). Loaded lazily (own chunk).
 * No samples: the murmur is looped noise through a voice-band filter with a slow swell; a clap is a short burst of
 * noise through a band-pass, at a random pitch and level. Parameters `[proposal]`: the owner's ear decides.
 */
import { worldPause } from '@/universe/pause'
import { clapTimes, type ApplauseKind, type HallSound } from './hallSound'

export function createHallSound(): HallSound {
  const ctx = new AudioContext()
  const unhold = worldPause.holdAudio(ctx) // pause world: the sound stands with the world
  void ctx.resume()
  const master = ctx.createGain()
  master.gain.value = 0.8
  master.connect(ctx.destination)

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const d = noise.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1

  // Murmur: noise → band-pass (voices) → a slow swell (LFO on the gain) → level.
  const src = ctx.createBufferSource()
  src.buffer = noise
  src.loop = true
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 420
  band.Q.value = 0.8
  const swell = ctx.createGain()
  swell.gain.value = 0.7
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 0.23
  const lfoDepth = ctx.createGain()
  lfoDepth.gain.value = 0.3
  lfo.connect(lfoDepth).connect(swell.gain)
  const level = ctx.createGain()
  level.gain.value = 0
  src.connect(band).connect(swell).connect(level).connect(master)
  src.start()
  lfo.start()
  /** The murmur at level 1, linear gain. */
  const MURMUR_GAIN = 0.12

  // A clap: 60 ms of the noise, band-passed, fast attack and decay.
  const clap = (at: number) => {
    const s = ctx.createBufferSource()
    s.buffer = noise
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = 900 + Math.random() * 1600
    f.Q.value = 1.2
    const g = ctx.createGain()
    const peak = 0.05 + Math.random() * 0.1
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(peak, at + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0005, at + 0.06)
    s.connect(f).connect(g).connect(master)
    s.start(at, Math.random() * 1.9, 0.07)
    s.onended = () => (s.disconnect(), f.disconnect(), g.disconnect())
  }

  return {
    murmur(to: number, rampS: number) {
      const now = ctx.currentTime
      level.gain.cancelScheduledValues(now)
      level.gain.setValueAtTime(level.gain.value, now)
      level.gain.linearRampToValueAtTime(Math.max(0, Math.min(1, to)) * MURMUR_GAIN, now + Math.max(0.01, rampS))
    },
    rumble(durS: number) {
      // Noise through a low-pass at 70 Hz, a slow swell and a slow fade: heavy panels moving in the floor.
      const at = ctx.currentTime + 0.02
      const s = ctx.createBufferSource()
      s.buffer = noise
      s.loop = true
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = 70
      f.Q.value = 0.9
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(0.5, at + Math.min(0.8, durS / 4))
      g.gain.setValueAtTime(0.5, at + durS * 0.75)
      g.gain.linearRampToValueAtTime(0, at + durS)
      s.connect(f).connect(g).connect(master)
      s.start(at)
      s.stop(at + durS + 0.05)
      s.onended = () => (s.disconnect(), f.disconnect(), g.disconnect())
    },
    applause(kind: ApplauseKind) {
      const t0 = ctx.currentTime + 0.05
      for (const t of clapTimes(kind)) clap(t0 + t)
    },
    dispose() {
      src.stop()
      lfo.stop()
      unhold()
      void ctx.close()
    },
  }
}
