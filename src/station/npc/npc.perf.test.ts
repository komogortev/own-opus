/**
 * Station slice 2 measure (EPISODES-ARCHITECTURE §4): 70 NPCs walking in sector 1 (the concert peak,
 * SCENARIO §4b), headless step cost per fixed step (1/60 s) and where it goes. The browser figure is
 * taken in the Station scene (`__universe.station.npcs(70)`); this is the CPU side without rendering.
 * The bound is generous (machine-dependent); the figures are the deliverable, printed by the test.
 */
import { describe, expect, it } from 'vitest'
import { StationPhysics } from '../StationPhysics'
import { SECTOR_BOXES } from '../sectorLayout'
import { StationCrowd } from './crowd'

const DT = 1 / 60

const pct = (a: number[], q: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))]
const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length

describe('measure: 70 NPCs walking', () => {
  it('KNOWN POSITIVE: the step timer sees load (0 NPCs is cheaper than 70)', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const crowd = new StationCrowd(physics)
    const ms: number[] = []
    for (let i = 0; i < 300; i++) {
      crowd.step(DT)
      ms.push(crowd.stepMs)
    }
    const empty = avg(ms)
    crowd.measureLoad(70)
    ms.length = 0
    for (let i = 0; i < 300; i++) {
      crowd.step(DT)
      ms.push(crowd.stepMs)
    }
    console.info('[perf known positive]', `0 NPCs ${empty.toFixed(3)} ms · 70 NPCs ${avg(ms).toFixed(3)} ms`)
    expect(avg(ms)).toBeGreaterThan(empty * 5)
    crowd.dispose()
    physics.dispose()
  }, 60_000)

  it('70 NPCs, 60 s simulated: step cost avg / p95 / max and the split (KCC mover, ground probe, brain + lift + stimuli)', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const crowd = new StationCrowd(physics, { seed: 5 })
    const pawns = crowd.measureLoad(70)
    expect(pawns).toHaveLength(70)
    for (let i = 0; i < 120; i++) crowd.step(DT) // warm-up (JIT, first plans)
    const ms: number[] = []
    for (let i = 0; i < 60 / DT; i++) {
      crowd.step(DT)
      ms.push(crowd.stepMs)
    }
    // Split: the same bodies, the KCC move alone (idle input) and the ground probe alone.
    const reps = 300
    let t0 = performance.now()
    for (let r = 0; r < reps; r++) for (const p of crowd.pawns) p.walker.mover.move(p.walker.position, p.walker.velocity.clone().multiplyScalar(DT).setY(-0.01))
    const kcc = (performance.now() - t0) / reps
    t0 = performance.now()
    for (let r = 0; r < reps; r++) for (const p of crowd.pawns) p.walker.depthBelowGround()
    const probe = (performance.now() - t0) / reps
    const states = crowd.pawns.reduce<Record<string, number>>((m, p) => ((m[p.state] = (m[p.state] ?? 0) + 1), m), {})
    const walked = crowd.pawns.reduce((s, p) => s + p.walker.distanceWalked, 0)
    const fell = crowd.pawns.reduce((s, p) => s + p.walker.fallThroughSteps, 0)
    const r = {
      npcs: crowd.pawns.length,
      avgMs: +avg(ms).toFixed(3),
      p95Ms: +pct(ms, 0.95).toFixed(3),
      maxMs: +Math.max(...ms).toFixed(3),
      kccMs: +kcc.toFixed(3),
      groundProbeMs: +probe.toFixed(3),
      restMs: +(avg(ms) - kcc - probe).toFixed(3),
      walkedM: Math.round(walked),
      liftTrips: crowd.lift.trips,
      liftCarried: crowd.lift.carried,
      fallThroughSteps: fell,
      states,
    }
    console.info('[perf 70 NPCs]', JSON.stringify(r))
    expect(fell).toBe(0)
    expect(states.lost ?? 0).toBe(0)
    expect(walked).toBeGreaterThan(70 * 20) // they walk, not stand
    expect(r.avgMs).toBeLessThan(16.7) // one fixed step must fit a 60 fps frame even headless
    crowd.dispose()
    physics.dispose()
  }, 120_000)
})
