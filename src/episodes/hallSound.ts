/**
 * The hall's sound (Concert scene pass 2026-12-03, owner pick T-A; the Zoo shares it since 2026-12-04): the public's murmur, the hush before the tape, and
 * the applause that reads the verdict. Sound effects, not music (owner 2026-12-03: episode music comes later). The
 * WebAudio half is `hallSoundAudio.ts`, loaded lazily (own chunk) like the cassette's; this file holds what a test can
 * check: the interface, and when each clap of an applause falls.
 */

export type ApplauseKind = 'ovation' | 'scattered'

export interface HallSound {
  /** Ease the murmur to `level` (0..1) over `rampS` s. */
  murmur(level: number, rampS: number): void
  /** One applause, scheduled from now. */
  applause(kind: ApplauseKind): void
  /** A low rumble for `durS` s (the Zoo's walls rolling into the floor, scene pass 2026-12-04 T-A). */
  rumble?(durS: number): void
  dispose(): void
}

/** Per kind: claps per second at the peak, rise, hold and fall (s) `[proposal]`: tuned by ear. */
export const APPLAUSE: Readonly<Record<ApplauseKind, { rate: number; rise: number; hold: number; fall: number }>> = {
  // the hall on its feet: a swell, a long hold, a slow fade
  ovation: { rate: 40, rise: 1.2, hold: 5, fall: 3 },
  // a few polite hands while others leave
  scattered: { rate: 4, rise: 0.4, hold: 1.8, fall: 1.2 },
}

/** Clap times (s from the start) for an applause: a rate envelope sampled with a seeded random. Sorted. */
export function clapTimes(kind: ApplauseKind, rnd: () => number = Math.random): number[] {
  const a = APPLAUSE[kind]
  const total = a.rise + a.hold + a.fall
  const rateAt = (t: number) => a.rate * (t < a.rise ? t / a.rise : t < a.rise + a.hold ? 1 : 1 - (t - a.rise - a.hold) / a.fall)
  const out: number[] = []
  // Thinning: candidates at the peak rate, each kept with probability rate(t) / peak.
  for (let t = 0; t < total; t += -Math.log(1 - rnd() * 0.999) / a.rate) if (rnd() < rateAt(t) / a.rate) out.push(t)
  return out
}

/** No sound (tests, a page without WebAudio). */
export const SILENT_HALL: HallSound = { murmur: () => {}, applause: () => {}, rumble: () => {}, dispose: () => {} }
