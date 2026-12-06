/**
 * The conversation hold (dialogue pass 2026-12-05; owner: "characters properly slowing down and stopping when we start
 * talking to them if they are on the run"). Real physics: a guard on his patrol is held, slows to a stop, turns to him,
 * waits, and goes on where he was once let go. KNOWN NEGATIVE first: unheld, he walks on.
 */
import { describe, expect, it } from 'vitest'
import { StationPhysics } from '../StationPhysics'
import { SECTOR_BOXES } from '../sectorLayout'
import { StationCrowd } from './crowd'
import { HOLD_STOP_S } from './NpcPawn'

const FAR: [number, number, number] = [-14, 6, -16]
async function rig() {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const crowd = new StationCrowd(physics, { seed: 3 })
  const g = crowd.spawn('guard', [0, 6, -40], [{ volume: 'atrium-hall', at: FAR, dwell: [1e6, 1e6] }])
  const run = (s: number) => {
    for (let i = 0; i < s * 60; i++) crowd.step(1 / 60)
  }
  const at = () => ({ x: g.walker.position.x, z: g.walker.position.z })
  const speed = () => Math.hypot(g.walker.velocity.x, g.walker.velocity.z)
  return { crowd, g, run, at, speed }
}
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

describe('NpcPawn.hold', () => {
  it('KNOWN NEGATIVE: a guard on the run, not held, walks on (> 3 m in 5 s)', async () => {
    const { g, run, at } = await rig()
    run(2)
    expect(g.state).toBe('walking')
    const a = at()
    run(5)
    expect(dist(a, at())).toBeGreaterThan(3)
  })

  it('held, he slows to a stop (not at once), turns to him, and waits', async () => {
    const { g, run, at, speed } = await rig()
    run(2)
    const v0 = speed()
    expect(v0).toBeGreaterThan(0.5)
    const p = at()
    const him = { x: p.x + 2, z: p.z + 0.5 }
    g.hold(() => him)
    run(HOLD_STOP_S / 2)
    expect(speed()).toBeGreaterThan(0.1) // slowing, not frozen mid-stride
    expect(speed()).toBeLessThan(v0)
    run(HOLD_STOP_S)
    expect(speed()).toBeLessThan(0.05)
    const stopped = at()
    expect(dist(p, stopped)).toBeLessThan(1.5)
    run(5)
    expect(dist(stopped, at())).toBeLessThan(0.05)
    const h = g.walker.heading
    const to = { x: him.x - stopped.x, z: him.z - stopped.z }
    expect((h.x * to.x + h.z * to.z) / Math.hypot(to.x, to.z)).toBeGreaterThan(0.95)
    expect(g.state).toBe('walking') // his plan kept, not dropped
  }, 60_000)

  it('let go, he goes on where he was and still reaches his post', async () => {
    const { g, run, at } = await rig()
    run(2)
    g.hold(() => ({ x: 0, z: 0 }))
    run(8)
    g.hold(null)
    run(60)
    expect(dist(at(), { x: FAR[0], z: FAR[2] })).toBeLessThan(1.5)
    expect(g.state).toBe('dwell')
  }, 60_000)

  it('a plan that keeps him in place (the Opening\'s look) is taken while held; one that walks him away waits', async () => {
    const { g, run, at } = await rig()
    run(2)
    g.hold(() => ({ x: 0, z: 0 }))
    run(1)
    const p = at()
    g.reschedule([{ volume: 'atrium-hall', at: [p.x, 6, p.z], dwell: [2, 2], face: [p.x + 5, p.z] }])
    run(1)
    expect(g.state).toBe('dwell')
    expect(g.walker.heading.x).toBeGreaterThan(0.95) // the look's own face wins over the turn to him
    g.reschedule([{ leave: true }])
    run(5)
    expect(dist(p, at())).toBeLessThan(0.3) // the walk away waits for the end of the conversation
    g.hold(null)
    run(5)
    expect(dist(p, at())).toBeGreaterThan(2)
  }, 60_000)

  it('a body in the lift is never held: the ride finishes (the lift queue is not broken)', async () => {
    const { crowd, g, run } = await rig()
    g.reschedule([{ leave: true }]) // down to the spawn room, by the lift
    let t = 0
    while (!g.state.startsWith('lift') && t < 120) run(0.5), (t += 0.5)
    expect(g.state.startsWith('lift')).toBe(true)
    g.hold(() => ({ x: 0, z: -40 }))
    run(60)
    expect(g.deck === 0 || !crowd.pawns.includes(g)).toBe(true)
  }, 60_000)
})

describe('NpcPawn.hold review fixes (2026-12-05)', () => {
  it('a hold asked of a body in the lift is refused, so it does not freeze in the door after the ride', async () => {
    const { g, run } = await rig()
    g.reschedule([{ leave: true }])
    let t = 0
    while (!g.state.startsWith('lift') && t < 120) run(0.5), (t += 0.5)
    g.hold(() => ({ x: 0, z: -40 }))
    expect(g.held).toBe(false)
  }, 60_000)
  it('arriving at its own stop during the hold, it still faces him (the stop\'s face wins only for a plan given in the hold)', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const crowd = new StationCrowd(physics, { seed: 3 })
    const g = crowd.spawn('guard', [0, 6, -40], [{ volume: 'atrium-hall', at: [0.4, 6, -40], dwell: [1e6, 1e6], face: [0.4, -50] }])
    g.hold(() => ({ x: 5, z: -40 }))
    for (let i = 0; i < 4 * 60; i++) crowd.step(1 / 60)
    expect(g.state).toBe('dwell')
    expect(g.walker.heading.x).toBeGreaterThan(0.9) // toward him (+x), not its post's face (−z)
  }, 60_000)
})
