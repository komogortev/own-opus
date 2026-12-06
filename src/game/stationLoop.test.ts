/** M4.6e: the fixed-step body out of `StationModule.frame`; call order per step is behaviour. */
import { describe, expect, it } from 'vitest'
import { FIXED_DT, stepStation, type StationStepParts } from './stationLoop'

function parts(o: { started?: boolean; done?: boolean; endShown?: boolean } = {}) {
  const log: string[] = []
  const at = { x: 1, y: 2, z: 3 }
  const p = {
    layer: {
      tick: (dt: number) => log.push(`layer.tick ${dt}`),
      crowdSpeed: 4,
      crowd: { time: 42 },
      walker: { position: { x: at.x, z: at.z }, feetY: at.y },
    },
    started: () => o.started ?? true,
    director: () => ({ tick: (dt: number) => log.push(`director.tick ${dt}`), done: o.done ?? false }),
    engine: () => ({ tick: (dt: number) => log.push(`engine.tick ${dt}`) }),
    wiring: () => ({ update: (t: number) => log.push(`wiring.update ${t}`) }),
    zoo: () => ({
      stepPublic: (dt: number, speed: number, w: object) => log.push(`zoo.stepPublic ${dt} ${speed} ${JSON.stringify(w)}`),
      stepWalls: (dt: number) => log.push(`zoo.stepWalls ${dt}`),
    }),
    shifts: () => ({ update: () => log.push('shifts.update') }),
    concert: () => ({ stepAgitation: (dt: number) => log.push(`concert.stepAgitation ${dt}`) }),
    prompts: () => ({ update: (w: object) => log.push(`prompts.update ${JSON.stringify(w)}`) }),
    endShown: () => o.endShown ?? false,
    showEnd: () => log.push('showEnd'),
    syncDrops: () => log.push('syncDrops'),
  }
  return { p: p as unknown as StationStepParts, log }
}

const W = JSON.stringify({ x: 1, y: 2, z: 3 })

describe('stepStation (M4.6e)', () => {
  it('runs the pre-M4 order with the step dt everywhere', () => {
    const { p, log } = parts()
    stepStation(FIXED_DT, p)
    expect(log).toEqual([
      `layer.tick ${FIXED_DT}`,
      `director.tick ${FIXED_DT}`,
      `engine.tick ${FIXED_DT}`,
      'wiring.update 42',
      `zoo.stepPublic ${FIXED_DT} 4 ${W}`,
      'syncDrops',
      'shifts.update',
      `zoo.stepWalls ${FIXED_DT}`,
      `concert.stepAgitation ${FIXED_DT}`,
      `prompts.update ${W}`,
    ])
  })

  it('before the sequence starts the director, engine, wiring and public do not step; the rest does', () => {
    const { p, log } = parts({ started: false, done: true })
    stepStation(FIXED_DT, p)
    expect(log).toEqual([`layer.tick ${FIXED_DT}`, 'syncDrops', 'shifts.update', `zoo.stepWalls ${FIXED_DT}`, `concert.stepAgitation ${FIXED_DT}`, `prompts.update ${W}`])
  })

  it('the end card shows after the public step once the sequence is done, and only once', () => {
    const done = parts({ done: true })
    stepStation(FIXED_DT, done.p)
    expect(done.log.indexOf('showEnd')).toBe(5)
    const shown = parts({ done: true, endShown: true })
    stepStation(FIXED_DT, shown.p)
    expect(shown.log).not.toContain('showEnd')
  })
})
