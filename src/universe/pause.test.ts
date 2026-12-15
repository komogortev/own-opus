/**
 * Pause world (`universe/pause.ts`): the fixed-step loop runs no step while the world is paused and keeps no backlog
 * for the frames it skipped, so the world clock (advanced per step, `StationLayer.step`) stands still and goes on from
 * where it stopped.
 */
import { describe, expect, it, vi } from 'vitest'
import { FixedStepper, UniverseTime } from './time'
import { WorldPause } from './pause'

const FIXED_DT = 1 / 60 // the station's step (StationModule)

/** `frames` frames of 1/60 s through `s`, each step advancing `clock` by one fixed step; the steps run. */
function run(s: FixedStepper, clock: UniverseTime, frames: number): number {
  let steps = 0
  for (let i = 0; i < frames; i++) {
    const n = s.frame(1 / 60)
    for (let k = 0; k < n; k++) clock.step(FIXED_DT)
    steps += n
  }
  return steps
}

describe('pause world: the step loop and the clock', () => {
  it('KNOWN POSITIVE: unpaused, 120 frames run 120 steps and the clock moves 2 s', () => {
    const p = new WorldPause()
    const clock = new UniverseTime()
    expect(run(new FixedStepper(FIXED_DT, 5, p), clock, 120)).toBe(120)
    expect(clock.t).toBeCloseTo(2, 9)
  })

  it('paused, 120 frames run no step and the clock stands; resumed, it goes on one step a frame (no backlog)', () => {
    const p = new WorldPause()
    const clock = new UniverseTime()
    const s = new FixedStepper(FIXED_DT, 5, p)
    run(s, clock, 60)
    const t0 = clock.t
    p.set(true)
    expect(run(s, clock, 120)).toBe(0)
    expect(clock.t).toBe(t0)
    p.set(false)
    const steps = [0, 0, 0].map(() => run(s, clock, 1))
    expect(steps).toEqual([1, 1, 1])
    expect(clock.t).toBeCloseTo(t0 + 3 * FIXED_DT, 9)
  })

  it('toggle and subscribe: each change once, a repeated set is no change', () => {
    const p = new WorldPause()
    const seen: boolean[] = []
    const off = p.subscribe((v) => seen.push(v))
    expect(p.toggle()).toBe(true)
    p.set(true)
    expect(p.toggle()).toBe(false)
    off()
    p.toggle()
    expect(seen).toEqual([true, false])
  })

  it('the world clock (real seconds less the pauses) stands while paused and goes on without the gap; KP: the page clock runs on', () => {
    let real = 1000
    const p = new WorldPause(() => real)
    real = 3000
    expect(p.now()).toBe(3000)
    p.set(true)
    real = 9000
    expect(p.now()).toBe(3000) // the page clock ran 6 s
    p.set(false)
    expect(p.now()).toBe(3000)
    real = 9500
    expect(p.now()).toBe(3500)
  })

  /** A fake AudioContext: `resume`/`suspend` change `state` and fire `statechange`, as the browser's does. */
  function fakeCtx(state = 'running') {
    const fns = new Set<() => void>()
    const set = (s: string) => void ((ctx.state = s), fns.forEach((f) => f()))
    const ctx = {
      state,
      suspend: vi.fn(async () => set('suspended')),
      resume: vi.fn(async () => set('running')),
      addEventListener: (_: 'statechange', f: () => void) => void fns.add(f),
      removeEventListener: (_: 'statechange', f: () => void) => void fns.delete(f),
    }
    return ctx
  }
  const settle = () => new Promise((r) => setTimeout(r, 0))

  it('a held sound is suspended on pause and resumed after; KNOWN NEGATIVE: running, nothing is touched', async () => {
    const p = new WorldPause(() => 0)
    const ctx = fakeCtx()
    p.holdAudio(ctx)
    expect(ctx.suspend).not.toHaveBeenCalled()
    p.set(true)
    await settle()
    expect(ctx.state).toBe('suspended')
    p.set(false)
    await settle()
    expect([ctx.suspend.mock.calls.length, ctx.resume.mock.calls.length, ctx.state]).toEqual([1, 1, 'running'])
  })

  it('paused, a context its maker (or a first gesture) resumes is suspended again: made during a pause it stays silent', async () => {
    const p = new WorldPause(() => 0)
    p.set(true)
    const late = fakeCtx('suspended')
    p.holdAudio(late)
    void late.resume() // what every maker does on its next line (and the station music on the first key or click)
    await settle()
    expect(late.state).toBe('suspended') // KNOWN POSITIVE (first build): it ended running
    p.set(false)
    await settle()
    expect(late.state).toBe('running')
  })

  it('released, a context is left alone (it stays running through a pause); closed, too', async () => {
    const p = new WorldPause(() => 0)
    const ctx = fakeCtx()
    p.holdAudio(ctx)()
    p.set(true)
    await settle()
    expect(ctx.state).toBe('running')
    const shut = fakeCtx('closed')
    p.holdAudio(shut)
    p.set(false)
    p.set(true)
    expect(shut.suspend).not.toHaveBeenCalled()
  })
})
