/**
 * Pause world (owner 2026-12-14: "start pause world, forks first"; forks answered "cassette should interact normally
 * through f. rest is fine", all as recommended): P stops everything that runs on the world clock (the clock itself,
 * orbits and spin, the physics, the Tern, people walking, the lift) wherever the world runs, the surface included. He
 * may still look around, zoom and switch views (Tab); nothing moves him, and the interact key does nothing. A small
 * "Paused · P to resume" tag shows at the top.
 *
 * One switch for the session (the world is one per session of play, `world/session.ts`): the fixed-step loops read it
 * (`FixedStepper`, the surface scene's clock), the shell toggles it (`views/GameView.vue`).
 */
export class WorldPause {
  private on = false
  private readonly listeners = new Set<(paused: boolean) => void>()
  /** Real ms spent paused so far, and when the current pause began. */
  private heldMs = 0
  private since = 0

  /** `real`: the page's clock, ms (tests inject one). */
  constructor(private readonly real: () => number = () => performance.now()) {}

  get paused(): boolean {
    return this.on
  }

  set(paused: boolean): void {
    if (paused === this.on) return
    const t = this.real()
    if (paused) this.since = t
    else this.heldMs += t - this.since
    this.on = paused
    for (const l of [...this.listeners]) l(paused)
  }

  /**
   * The world's real-time clock, ms: the page's clock with the paused spans taken out. It stands while paused and goes
   * on from there, so what is timed in real seconds (the Concert's lines, the Tern's sails, a held approach) neither
   * runs during a pause nor jumps after it.
   */
  now(): number {
    return (this.on ? this.since : this.real()) - this.heldMs
  }

  /**
   * Holds a sound with the world: suspended while paused (its own clock, `currentTime`, stands with it, so a tape's end
   * is not reached meanwhile), resumed after. A context that starts running during a pause (its maker's own `resume()`,
   * a first-gesture resume) is suspended again (review of pause world part 2). Returns the release (call it when the
   * context closes).
   */
  holdAudio(ctx: HeldAudio): () => void {
    const apply = (p: boolean) => {
      if (ctx.state === 'closed') return
      void (p ? ctx.suspend() : ctx.resume()).catch(() => {})
    }
    const recheck = () => void (this.on && ctx.state === 'running' && apply(true))
    ctx.addEventListener('statechange', recheck)
    if (this.on) apply(true)
    const off = this.subscribe(apply)
    return () => (off(), ctx.removeEventListener('statechange', recheck))
  }

  toggle(): boolean {
    this.set(!this.on)
    return this.on
  }

  /** Called on every change; returns the unsubscribe. */
  subscribe(fn: (paused: boolean) => void): () => void {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }
}

/** What `holdAudio` needs of an AudioContext. */
export interface HeldAudio {
  readonly state: string
  suspend(): Promise<void>
  resume(): Promise<void>
  addEventListener(type: 'statechange', fn: () => void): void
  removeEventListener(type: 'statechange', fn: () => void): void
}

/** The game's one pause switch. */
export const worldPause = new WorldPause()

/** `worldPause.now()` in seconds: the clock for what the world times in real seconds. */
export const worldNowS = (): number => worldPause.now() / 1000

/** The tag shown while paused, naming the bound key (`keyLabel` of it): "Paused · P to resume". */
export function pausedTag(keyLabel: string): string {
  return `Paused · ${keyLabel} to resume`
}
