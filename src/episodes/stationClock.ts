/**
 * Station time (owner 2026-12-02: "we need a mechanism to skip time manually, like meditation, and sleep simply skips
 * to the next position"). Minutes since day 1 00:00, read from the universe clock (`src/universe/time.ts`, owner
 * 2026-12-03 scope A): the orbit and the sun read the same clock, so meditation and sleep move them too. At pace ×1,
 * 1 real second = 1 station minute `[proposal]`; meditation skips an hour, sleep skips to the next morning.
 * Guard shifts and staff hours read it.
 */
import { STATION_MIN_PER_UNIVERSE_S, UniverseTime } from '@/universe/time'

export const MORNING_H = 7
export const MEDITATE_MIN = 60

export class StationClock {
  /** Station minutes at universe time 0. */
  private readonly startMin: number

  constructor(readonly time: UniverseTime = new UniverseTime(), startDay = 1, hour = MORNING_H) {
    this.startMin = (startDay - 1) * 1440 + hour * 60
  }

  /** Minutes since day 1, 00:00. */
  get minutes(): number {
    return this.startMin + this.time.t * STATION_MIN_PER_UNIVERSE_S
  }

  get day(): number {
    return Math.floor(this.minutes / 1440) + 1
  }

  /** Minutes into the current day. */
  get ofDay(): number {
    return ((this.minutes % 1440) + 1440) % 1440
  }

  /** Real time passes (a test helper; the game steps the universe clock through the station layer). */
  tick(realS: number): void {
    this.time.step(realS)
  }

  /** Meditation: time passes at once, for the whole universe. */
  skip(min = MEDITATE_MIN): void {
    this.time.skip(min / STATION_MIN_PER_UNIVERSE_S)
  }

  /** Sleep: the next day's morning. */
  toNextMorning(): void {
    this.skip(this.day * 1440 + MORNING_H * 60 - this.minutes)
  }

  label(): string {
    const m = Math.floor(this.ofDay)
    return `Day ${this.day} ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  }
}
