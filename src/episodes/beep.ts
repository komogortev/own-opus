/**
 * A short UI beep (owner 2026-12-02: "supply the button press with a beep"). One AudioContext, made on the first beep
 * (a key press or click has happened by then, so the browser allows it). Silent where WebAudio is missing (tests).
 */
let ctx: AudioContext | null = null

export function beep(freq = 880, seconds = 0.12, gain = 0.15): void {
  const AC = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext
  if (!AC) return
  ctx ??= new AC()
  const t = ctx.currentTime
  const osc = ctx.createOscillator()
  const g = ctx.createGain()
  osc.type = 'square'
  osc.frequency.value = freq
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
  osc.connect(g).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + seconds)
}
