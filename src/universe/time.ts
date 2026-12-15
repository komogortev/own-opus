/**
 * Universe time (owner 2026-12-03, scope A of `docs/UNIVERSE-TIMINGS.md`): ONE clock that the station orbit, the
 * sunlight through the windows and the station clock all read. Before it each ran on its own, and meditation or sleep
 * moved the station clock while the planet and the sun stayed put.
 *
 * - `t` is universe seconds since the game started. The orbit frames take it as their time (`frames.ts`).
 * - `scale` is the player's time pace (Settings → Time): universe seconds per real second. 1 = today's pace.
 * - `skip(s)` makes time pass at once (meditation, sleep): the orbit and the sun jump with the clock.
 *
 * The link to the station clock keeps today's numbers: 1 universe second = 1 station minute `[proposal]`
 * (`STATION_MIN_PER_UNIVERSE_S`), so a station day is 1,440 universe seconds and the station orbit (466 s) is 7 h 46 of
 * station time. Whether a station day should equal one sun cycle is the owner's open question, not decided here.
 */
import { worldPause } from './pause'

/** Station minutes per universe second (today's 1 real s = 1 station min at pace ×1) `[proposal]`. */
export const STATION_MIN_PER_UNIVERSE_S = 1

export class UniverseTime {
  /** Universe seconds since the start. */
  t = 0
  /** Station minutes per universe second: the played profile's (`ScaleProfile.stationMinPerUniverseS`, set by the world); toy 1, pseudo-real 1/60. */
  stationMinPerS = STATION_MIN_PER_UNIVERSE_S

  /** @param scale universe seconds per real second (the time pace). */
  constructor(public scale = 1) {}

  /** One step of real time `realDt` s: time advances by `realDt × scale`. */
  step(realDt: number): void {
    if (realDt > 0 && this.scale > 0) this.t += realDt * this.scale
  }

  /** Time passes at once (meditation, sleep), universe seconds; never backwards. */
  skip(s: number): void {
    if (s > 0) this.t += s
  }
}

/**
 * The fixed-step accounting of a render loop: real frame time in, a count of fixed steps out. Each step is `dt` long,
 * whatever the frame rate, so anything advanced per step by `dt` runs at real speed on a 30 fps or a 144 Hz screen.
 * Past `maxSteps` in one frame the backlog is dropped (the game slows instead of spiralling).
 */
export class FixedStepper {
  private acc = 0

  /** `pause`: while it reads paused, no step runs and the frame's time is dropped (pause world, `universe/pause.ts`). */
  constructor(readonly dt: number, readonly maxSteps: number, private readonly pause: { readonly paused: boolean } = worldPause) {}

  /** Adds one frame's real time; returns how many fixed steps to run now (none while the world is paused). */
  frame(dtFrame: number): number {
    if (this.pause.paused) return 0 // no backlog: resumed, the loop goes on from where it stopped
    this.acc += Math.max(0, dtFrame)
    let n = 0
    while (this.acc >= this.dt && n < this.maxSteps) {
      this.acc -= this.dt
      n++
    }
    if (n === this.maxSteps) this.acc = 0
    return n
  }
}

/** Real minutes a station day lasts at a pace (HUD and Settings). */
export const stationDayRealMin = (scale: number, minPerUniverseS = STATION_MIN_PER_UNIVERSE_S): number => 1440 / minPerUniverseS / scale / 60

/** Real time: 1 station minute = 60 universe seconds (pseudo-real, owner 2026-12-07: "The time is real too, 24 hours a day"). */
export const REAL_MIN_PER_UNIVERSE_S = 1 / 60
