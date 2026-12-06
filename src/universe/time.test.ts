import { describe, expect, it } from 'vitest'
import { FixedStepper, STATION_MIN_PER_UNIVERSE_S, UniverseTime, stationDayRealMin } from './time'
import { StationClock } from '@/episodes/stationClock'
import { stationFrames } from './station'
import { makePose, worldPose } from './frames'

const FIXED_DT = 1 / 60

/** Runs `seconds` of real time at `fps` through the stepper; `perStep` advances whatever the loop advances. */
function run(fps: number, seconds: number, perStep: (dtStep: number, dtFrame: number) => void): void {
  const s = new FixedStepper(FIXED_DT, 5)
  const dtFrame = 1 / fps
  for (let f = 0; f < Math.round(seconds * fps); f++) {
    const n = s.frame(dtFrame)
    for (let i = 0; i < n; i++) perStep(FIXED_DT, dtFrame)
  }
}

describe('frame-rate independence (the 2026-12-03 bug)', () => {
  // Known positive first: the old loop added the FRAME time per fixed step; the detector must catch it.
  it('detector: the old pattern (dtFrame per step) is off by 60/fps', () => {
    for (const [fps, ratio] of [[30, 2], [144, 60 / 144]] as const) {
      let t = 0
      run(fps, 60, (_dt, dtFrame) => (t += dtFrame))
      expect(Math.abs(t / 60 - ratio)).toBeLessThan(0.02)
      expect(Math.abs(t - 60)).toBeGreaterThan(1) // what the real test below must not see
    }
  })

  it('the station clock gives an hour per real minute at 30, 60 and 144 fps', () => {
    for (const fps of [30, 60, 144]) {
      const time = new UniverseTime()
      const clock = new StationClock(time)
      run(fps, 60, (dt) => time.step(dt))
      expect(Math.abs(clock.minutes - (7 * 60 + 60))).toBeLessThan(0.5)
    }
  })

  it('drops the backlog past five steps in one frame (a 0.25 s hitch is not replayed)', () => {
    const s = new FixedStepper(FIXED_DT, 5)
    expect(s.frame(0.25)).toBe(5)
    expect(s.frame(0)).toBe(0)
  })
})

describe('one clock for orbit, sun and station time', () => {
  const at = (t: number) => {
    const f = stationFrames()
    const station = worldPose(f.station, t, makePose()).position.clone()
    const planet = worldPose(f.planet, t, makePose()).position.clone()
    return { stationRel: station.sub(planet), toStar: planet.clone().negate().normalize() }
  }

  it('sleep moves the orbit and the sun with the clock', () => {
    const time = new UniverseTime()
    const clock = new StationClock(time)
    clock.tick(90) // Day 1 08:30
    const before = at(time.t)
    clock.toNextMorning()
    expect(clock.label()).toBe('Day 2 07:00')
    expect(time.t).toBeCloseTo((24 * 60) / STATION_MIN_PER_UNIVERSE_S, 6) // a whole day from 07:00
    const after = at(time.t)
    expect(after.stationRel.distanceTo(before.stationRel)).toBeGreaterThan(100) // the station moved round the planet
    // A day is 1,440 s = exactly 16 planet-a years of 90 s: the sun stands where it stood (docs/UNIVERSE-TIMINGS.md §1).
    expect(after.toStar.angleTo(before.toStar)).toBeLessThan(1e-6)
  })

  it('meditation moves the sun (60 s = 2/3 of a planet-a year)', () => {
    const time = new UniverseTime()
    const clock = new StationClock(time)
    const before = at(time.t)
    clock.skip()
    expect(at(time.t).toStar.angleTo(before.toStar)).toBeGreaterThan(1)
  })

  it('meditation moves the universe by an hour of station time', () => {
    const time = new UniverseTime()
    const clock = new StationClock(time)
    clock.skip()
    expect(time.t).toBe(60 / STATION_MIN_PER_UNIVERSE_S)
    expect(clock.label()).toBe('Day 1 08:00')
  })

  it('the pace scales clock and orbit together; pace 0 or a negative skip stops nothing backwards', () => {
    const time = new UniverseTime(2)
    const clock = new StationClock(time)
    time.step(30)
    expect(clock.label()).toBe('Day 1 08:00')
    expect(time.t).toBe(60)
    time.scale = 0
    time.step(10)
    time.skip(-5)
    expect(time.t).toBe(60)
  })

  it('a station day lasts 24 real minutes at ×1, 6 at ×4', () => {
    expect(stationDayRealMin(1)).toBe(24)
    expect(stationDayRealMin(4)).toBe(6)
  })
})
