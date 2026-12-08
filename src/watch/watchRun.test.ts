/** Mobile M0 watch mode: the run director sequences the legs, a tap skips, the end fires once. */
import { describe, expect, it } from 'vitest'
import { WatchRun, watchLegs, WATCH_LEG_S, type WatchControl, type WatchLeg } from './watchRun'

const legs = (log: string[], ready: Record<string, boolean> = {}): WatchLeg[] =>
  ['a', 'b', 'c'].map((id) => ({ id, title: id, scene: id, seconds: 10, enter: () => log.push(`enter ${id}`), ready: () => ready[id] ?? true }))

describe('watch run director', () => {
  it('KNOWN POSITIVE: a tap skips to the next leg; the last tap ends the run once', () => {
    const log: string[] = []
    let ended = 0
    const run = new WatchRun(legs(log), { onEnd: () => ended++ })
    run.start()
    expect(run.leg?.id).toBe('a')
    run.skip()
    expect(run.leg?.id).toBe('b')
    run.skip()
    run.skip()
    expect(run.done).toBe(true)
    expect(ended).toBe(1)
    run.skip()
    expect(ended).toBe(1)
    expect(log).toEqual(['enter a', 'enter b', 'enter c'])
  })

  it('legs advance on their own clock, with no input', () => {
    const run = new WatchRun(legs([]), { onEnd: () => {} })
    run.start()
    run.tick(9.9)
    expect(run.leg?.id).toBe('a')
    run.tick(0.2)
    expect(run.leg?.id).toBe('b')
    for (let i = 0; i < 25; i++) run.tick(1)
    expect(run.done).toBe(true)
  })

  it('a leg’s clock starts when its scene is ready (loading does not eat the leg)', () => {
    const ready = { a: false }
    const run = new WatchRun(legs([], ready), { onEnd: () => {} })
    run.start()
    run.tick(30)
    expect(run.leg?.id).toBe('a')
    ready.a = true
    run.tick(5)
    expect(run.leg?.id).toBe('a')
    run.tick(5.1)
    expect(run.leg?.id).toBe('b')
  })

  it('paused (the menu is open): no leg advances', () => {
    const run = new WatchRun(legs([]), { onEnd: () => {} })
    run.start()
    run.paused = true
    run.tick(60)
    expect(run.leg?.id).toBe('a')
  })

  it('restart (Watch again) runs from the first leg', () => {
    const log: string[] = []
    const run = new WatchRun(legs(log), { onEnd: () => {} })
    run.start()
    run.skip(), run.skip(), run.skip()
    run.start()
    expect(run.leg?.id).toBe('a')
    expect(run.done).toBe(false)
  })
})

describe('the showcase legs', () => {
  const control = () => {
    const calls: string[] = []
    const state = { mounted: false, episode: undefined as string | undefined, tourOn: false }
    const c: WatchControl = {
      select: (id) => calls.push(`select ${id}`),
      run: (id) => (calls.push(`run ${id}`), id === 'tour-run' && state.mounted ? ((state.tourOn = true), true) : false),
      mounted: () => state.mounted,
      episode: () => state.episode,
      touring: () => state.tourOn,
    }
    return { c, calls, state }
  }

  it('orbit → tour of all decks → Concert, planned at 2–4 minutes', () => {
    const { c } = control()
    const l = watchLegs(c)
    expect(l.map((x) => x.scene)).toEqual(['station-orbit', 'station', 'watch-concert'])
    const total = l.reduce((s, x) => s + x.seconds, 0)
    expect(total).toBe(WATCH_LEG_S.orbit + WATCH_LEG_S.tour + WATCH_LEG_S.concert)
    expect(total).toBeGreaterThanOrEqual(120)
    expect(total).toBeLessThanOrEqual(240)
  })

  it('the tour leg starts the sprint tour once the station is up, and is ready only when the tour runs', () => {
    const { c, calls, state } = control()
    const tour = watchLegs(c)[1]
    tour.enter()
    expect(calls).toEqual(['select station'])
    expect(tour.ready()).toBe(false) // not mounted: the action does nothing yet
    state.mounted = true
    expect(tour.ready()).toBe(true)
    expect(calls).toContain('run tour-run')
  })

  it('the Concert leg is ready when the Concert episode runs', () => {
    const { c, calls, state } = control()
    const concert = watchLegs(c)[2]
    concert.enter()
    expect(calls).toEqual(['select watch-concert'])
    expect(concert.ready()).toBe(false)
    state.episode = 'Concert'
    expect(concert.ready()).toBe(true)
  })
})
