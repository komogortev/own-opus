/**
 * Watch mode (mobile M0, `docs/plans/mobile-gap-2026-12-07.md`): a hands-free showcase built from what exists. The
 * station in orbit, the scripted tour of every deck at a sprint, then one Concert beat (the house seated and dimmed).
 * A tap skips to the next leg; the run ends on a card ("Play" / "Watch again", `WatchOverlay.vue`).
 *
 * The director is pure: legs say what to enter and when their scene is ready; the overlay ticks it with wall time.
 * A leg's clock starts only when it is ready, so loading a scene does not eat the leg.
 */

export interface WatchLeg {
  id: string
  /** The caption the viewer reads. */
  title: string
  /** The scene id the leg shows; leaving it (the menu) leaves watch mode. */
  scene: string
  /** Seconds the leg shows once ready. */
  seconds: number
  enter(): void
  /** Polled every tick until true; may act (start the tour once the station is up). */
  ready(): boolean
}

/** What the legs need from the shell: the scene store and the mounted scene's menu actions. */
export interface WatchControl {
  select(sceneId: string): void
  /** Run the mounted scene's menu action; false when it has none by that id. */
  run(actionId: string): boolean
  /** The station scene is mounted (its episode director exists). */
  mounted(): boolean
  /** The episode the mounted scene runs, if any. */
  episode(): string | undefined
  /** The scripted tour is walking. */
  touring(): boolean
}

/**
 * Leg lengths, s. The tour at a sprint takes 72.8 s simulated for all 43 waypoints (`station.exit.test.ts`
 * "the same tour at a sprint", measured 2026-12-07); at a walk it is 154.8 s, which would push the run past 4 min.
 */
export const WATCH_LEG_S = { orbit: 20, tour: 75, concert: 35 } as const

export function watchLegs(c: WatchControl): WatchLeg[] {
  return [
    { id: 'orbit', title: 'The station in orbit', scene: 'station-orbit', seconds: WATCH_LEG_S.orbit, enter: () => c.select('station-orbit'), ready: () => c.mounted() },
    {
      id: 'tour',
      title: 'A walk through every deck',
      scene: 'station',
      seconds: WATCH_LEG_S.tour,
      enter: () => c.select('station'),
      ready: () => c.touring() || (c.mounted() && c.run('tour-run') && c.touring()),
    },
    { id: 'concert', title: 'The Concert: the house is seated', scene: 'watch-concert', seconds: WATCH_LEG_S.concert, enter: () => c.select('watch-concert'), ready: () => c.episode() === 'Concert' },
  ]
}

export class WatchRun {
  index = -1
  /** Seconds the current leg has shown since it was ready. */
  elapsed = 0
  /** The menu is open: legs hold. */
  paused = false
  private isReady = false
  /** Wall seconds from start to each leg's enter and ready, and to the end (the measured run length). */
  readonly log: { id: string; event: 'enter' | 'ready' | 'end'; t: number }[] = []
  private clock = 0

  constructor(
    readonly legs: readonly WatchLeg[],
    private readonly o: { onEnd(): void; onLeg?(leg: WatchLeg): void },
  ) {}

  get leg(): WatchLeg | undefined {
    return this.legs[this.index]
  }

  get done(): boolean {
    return this.index >= this.legs.length
  }

  get ready(): boolean {
    return this.isReady
  }

  /** From the first leg (also "Watch again"). */
  start(): void {
    this.index = -1
    this.clock = 0
    this.log.length = 0
    this.next()
  }

  /** A tap: on to the next leg (or the end). */
  skip(): void {
    if (this.index < 0 || this.done) return
    this.next()
  }

  tick(dt: number): void {
    if (this.index < 0 || this.done) return
    this.clock += dt
    if (this.paused) return
    const leg = this.leg!
    if (!this.isReady) {
      if (!leg.ready()) return
      this.isReady = true
      this.log.push({ id: leg.id, event: 'ready', t: this.clock })
    }
    this.elapsed += dt
    if (this.elapsed >= leg.seconds) this.next()
  }

  private next(): void {
    this.index++
    this.elapsed = 0
    this.isReady = false
    const leg = this.leg
    if (!leg) {
      this.log.push({ id: 'end', event: 'end', t: this.clock })
      this.o.onEnd()
      return
    }
    this.log.push({ id: leg.id, event: 'enter', t: this.clock })
    leg.enter()
    this.o.onLeg?.(leg)
  }
}
