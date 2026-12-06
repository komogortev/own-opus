/**
 * Scripted tour: drives a walker along a waypoint route with the player's ordinary input (forward
 * only, heading turned toward the next waypoint). Used by the exit test (headless) and by the
 * scene's "Scripted tour" action (the visible-pane performance run walks the same route).
 */
import type { RigInput } from '@/player/CameraRig'
import { FEEL } from '@/universe/feel'
import type { StationWalker } from './StationWalker'
import type { Waypoint } from './sectorLayout'

export interface TourOptions {
  /** Horizontal distance that counts as arrived, m. */
  reach: number
  /** Feet height within this of the waypoint's floor, m. */
  reachY: number
  /** No progress toward the waypoint for this long = stuck, s. */
  stuckS: number
  run: boolean
  /** Run multiplier the input's `run` stands for (to know the top speed when braking). */
  runBoost: number
  /** Speed to arrive at a waypoint with, m/s (the next leg may turn 90°). */
  arriveSpeed: number
}

export class TourDriver {
  index = 0
  stuck = false
  /** Simulated seconds on the tour. */
  time = 0
  /** Waypoints reached, in order, with the time reached. */
  readonly reached: { label: string; t: number }[] = []
  private best = Infinity
  private sinceProgress = 0
  readonly opts: TourOptions

  constructor(
    readonly route: readonly Waypoint[],
    readonly walker: StationWalker,
    opts: Partial<TourOptions> = {},
  ) {
    this.opts = { reach: 0.8, reachY: 0.6, stuckS: 4, run: false, runBoost: FEEL.runBoost, arriveSpeed: 4, ...opts }
  }

  get done(): boolean {
    return this.index >= this.route.length
  }

  get current(): Waypoint | undefined {
    return this.route[this.index]
  }

  /** Input for one fixed step of `dt`; turns the walker toward the current waypoint. */
  step(dt: number): RigInput {
    const idle: RigInput = { forward: 0, right: 0, jump: false, run: false }
    if (this.done || this.stuck) return idle
    this.time += dt
    const w = this.walker
    const wp = this.route[this.index]
    const dx = wp.p[0] - w.position.x
    const dz = wp.p[2] - w.position.z
    const dist = Math.hypot(dx, dz)
    if (dist < this.opts.reach && Math.abs(w.feetY - wp.p[1]) < this.opts.reachY) {
      this.reached.push({ label: wp.label, t: this.time })
      this.index++
      this.best = Infinity
      this.sinceProgress = 0
      return this.step(0)
    }
    if (dist < this.best - 0.05) {
      this.best = dist
      this.sinceProgress = 0
    } else {
      this.sinceProgress += dt
      if (this.sinceProgress > this.opts.stuckS) {
        this.stuck = true
        return idle
      }
    }
    w.heading.set(dx / dist, 0, dz / dist)
    // Brake toward the waypoint so the body arrives at `arriveSpeed` and can take the next turn:
    // v = √(v_end² + 2·a·d) at 80 % of the walker's slower steering rate. Without it a sprint (12.5 m/s)
    // overshoots the turn at a stair foot and runs past the flight (found 2026-12-01).
    const top = w.walkSpeed * (this.opts.run ? this.opts.runBoost : 1)
    const vAllowed = Math.sqrt(this.opts.arriveSpeed ** 2 + 2 * 0.8 * Math.min(w.accel, w.decel) * dist)
    const forward = Math.min(1, vAllowed / top, dist / 1.5 + 0.3)
    return { forward, right: 0, jump: false, run: this.opts.run }
  }
}
