/**
 * Station slice 1 exit test: the character walks every deck of station-a's sector and every
 * connection between them under artificial gravity (1 g along station −Y), without falling through
 * or sticking. Headless: Rapier (wasm) in node, the same layout, walker and tour the scene uses.
 *
 * Known positives run FIRST, each one the same detector on a planted defect:
 *  - gravity: with g = 0 the body never lands (the landing check must fail);
 *  - fall-through: with floor colliders removed the detector counts steps;
 *  - stuck: with the step colliders removed the tour stops at the foot of the first stairs.
 * Deck 0 (the spawn room) is reached by the lift (slice 2, `npc/npc.test.ts`): it is covered by the
 * standing test, not the tour.
 */
import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { EARTH_G } from '@/universe/scale'
import { StationPhysics, type StationPhysicsOptions } from './StationPhysics'
import { StationWalker } from './StationWalker'
import { TourDriver } from './tour'
import { CONNECTIONS, SECTOR_BOXES, SECTOR_ROUTE, SECTOR_SPAWN, deckAt, deckFloorY, probeGround, rectMinus, type Waypoint } from './sectorLayout'

const DT = 1 / 60

async function makeWalker(opts: StationPhysicsOptions = {}, gravity = EARTH_G) {
  const physics = await StationPhysics.create(SECTOR_BOXES, opts)
  const walker = new StationWalker(physics, SECTOR_BOXES, gravity)
  return {
    physics,
    walker,
    dispose: () => {
      walker.dispose()
      physics.dispose()
    },
  }
}

/** Drops the body from `height` m above the deck-1 spawn floor; measures the fall. */
async function drop(gravity: number, height = 2, maxSteps = 180) {
  const { walker, dispose } = await makeWalker({}, gravity)
  const [x, y, z] = SECTOR_SPAWN.feet
  walker.placeAt({ x, y: y + height, z }, { x: 0, y: 0, z: -1 })
  const accels: Vector3[] = []
  let prevY = walker.position.y
  let prevVy = 0
  let landedAt: number | null = null
  for (let i = 0; i < maxSteps; i++) {
    const before = walker.position.clone()
    walker.step(DT, { forward: 0, right: 0, jump: false })
    const v = walker.position.clone().sub(before).divideScalar(DT)
    if (!walker.grounded && i > 0) accels.push(new Vector3(v.x, (v.y - prevVy) / DT, v.z))
    prevVy = v.y
    prevY = walker.position.y
    if (walker.grounded && landedAt === null) landedAt = i
  }
  void prevY
  const feet = walker.feetY
  const r = { landedAt, feet, floor: y, horizontalDrift: Math.hypot(walker.position.x - x, walker.position.z - z), accels, fallThrough: walker.fallThroughSteps }
  dispose()
  return r
}

describe('artificial gravity in the station', () => {
  it('KNOWN POSITIVE: with g = 0 the body never lands (the landing check fails)', async () => {
    const r = await drop(0)
    console.info('[gravity known positive] landed at', r.landedAt, 'feet', r.feet.toFixed(3))
    expect(r.landedAt).toBeNull()
    expect(r.feet - r.floor).toBeGreaterThan(1.5)
  })

  it('1 g along station −Y: free-fall acceleration 9.81 m/s² straight down, lands on the deck', async () => {
    const r = await drop(EARTH_G)
    // Free-fall steps before contact (skip the last airborne step: the KCC may clip it at the floor).
    const free = r.accels.slice(1, -2)
    const ay = free.map((a) => -a.y)
    const worst = Math.max(...ay.map((a) => Math.abs(a - EARTH_G) / EARTH_G))
    console.info('[gravity]', `steps ${free.length}`, `a ${(ay.reduce((s, a) => s + a, 0) / ay.length).toFixed(6)} m/s²`, `max rel err ${worst.toExponential(2)}`, `landed step ${r.landedAt}`, `feet ${(r.feet - r.floor).toFixed(4)} m above the floor`)
    expect(free.length).toBeGreaterThan(20)
    expect(worst).toBeLessThan(1e-4) // Rapier returns float32 positions: ~2e-6 relative is rounding
    for (const a of free) expect(Math.hypot(a.x, a.z)).toBeLessThan(1e-9)
    expect(r.landedAt).not.toBeNull()
    // √(2h/g) for 2 m ≈ 0.64 s ≈ 38 steps (+ the KCC skin).
    expect(r.landedAt!).toBeGreaterThan(30)
    expect(r.landedAt!).toBeLessThan(45)
    expect(Math.abs(r.feet - r.floor)).toBeLessThan(0.05)
    expect(r.horizontalDrift).toBeLessThan(1e-4) // float32 rounding in the KCC (measured 1.7e-5 m)
    expect(r.fallThrough).toBe(0)
  })
})

describe('fall-through detector', () => {
  it('KNOWN POSITIVE: with the floor colliders removed the body drops through deck 1 and the detector fires', async () => {
    const { walker, dispose } = await makeWalker({ include: (b) => b.kind !== 'floor' })
    const [x, y, z] = SECTOR_SPAWN.feet
    walker.placeAt({ x, y, z })
    for (let i = 0; i < 240; i++) walker.step(DT, { forward: 0, right: 0, jump: false })
    console.info('[fall-through known positive] steps', walker.fallThroughSteps, 'feet', walker.feetY.toFixed(2))
    expect(walker.fallThroughSteps).toBeGreaterThan(0)
    dispose()
  })

  it('standing 4 s on every deck: never below the floor', async () => {
    const { walker, dispose } = await makeWalker()
    for (const [d, x, z] of [[0, 0, -54], [1, 0, 30], [2, 30, 30], [3, -30, -30]]) {
      walker.placeAt({ x, y: deckFloorY(d), z })
      for (let i = 0; i < 240; i++) walker.step(DT, { forward: 0, right: 0, jump: false })
      expect(walker.grounded).toBe(true)
      expect(Math.abs(walker.feetY - deckFloorY(d))).toBeLessThan(0.05)
    }
    expect(walker.fallThroughSteps).toBe(0)
    dispose()
  })
})

async function tour(opts: StationPhysicsOptions = {}, run = false, route: readonly Waypoint[] = SECTOR_ROUTE) {
  const { walker, physics, dispose } = await makeWalker(opts)
  const start = route[0].p
  walker.placeAt({ x: start[0], y: start[1], z: start[2] })
  const driver = new TourDriver(route, walker, { run })
  const decks = new Set<number>()
  let steps = 0
  let maxStepMs = 0
  let airSteps = 0
  while (!driver.done && !driver.stuck && steps < 60 * 600) {
    const t0 = performance.now()
    const input = driver.step(DT)
    walker.step(DT, { forward: input.forward, right: input.right, jump: input.jump, boost: input.run ? driver.opts.runBoost : 1 })
    maxStepMs = Math.max(maxStepMs, performance.now() - t0)
    if (walker.grounded) decks.add(deckAt(walker.feetY))
    else airSteps++
    steps++
  }
  const r = {
    done: driver.done,
    stuck: driver.stuck,
    stuckAt: driver.current?.label,
    reached: driver.reached.length,
    of: route.length,
    simSeconds: +(steps * DT).toFixed(1),
    walkedM: +walker.distanceWalked.toFixed(0),
    decks: [...decks].sort(),
    fallThroughSteps: walker.fallThroughSteps,
    worstBelowM: +walker.worstBelow.toFixed(3),
    airSteps,
    colliders: physics.staticColliders,
    maxStepMs: +maxStepMs.toFixed(2),
  }
  dispose()
  return r
}

describe('walk every deck and every connection', () => {
  it('KNOWN POSITIVE: with the stair colliders removed the tour sticks at the foot of the first stairs', async () => {
    const r = await tour({ include: (b) => b.kind !== 'step' })
    console.info('[tour known positive]', JSON.stringify(r))
    expect(r.done).toBe(false)
    expect(r.stuck).toBe(true)
    expect(r.stuckAt).toBe('balcony, top of stairs 1→2 east')
  }, 60_000)

  it('tours decks 1–3 up and down both flights, the lobby, the margin and three room clusters at a jog: every waypoint, no fall-through, no stick', async () => {
    const r = await tour()
    console.info('[tour]', JSON.stringify(r))
    expect(r.stuck).toBe(false)
    expect(r.done).toBe(true)
    expect(r.reached).toBe(SECTOR_ROUTE.length)
    expect(r.decks).toEqual([1, 2, 3])
    expect(r.fallThroughSteps).toBe(0)
    expect(r.worstBelowM).toBeLessThan(0.1)
  }, 120_000)

  it('the same tour at a sprint', async () => {
    const r = await tour({}, true)
    console.info('[tour sprint]', JSON.stringify(r))
    expect(r.done).toBe(true)
    expect(r.fallThroughSteps).toBe(0)
  }, 120_000)
})

describe('stairs: a sprint turning onto a flight', () => {
  it('a sprint turning 90° onto a flight with a run-in of 3.1 m or more climbs it (FINDING logged: 2.5 m once perched)', async () => {
    // FINDING 2026-12-01 (commit 23041da): on the previous layout's stairs 2→3 a sprint south along a lane 7.7 m
    // east of the flight, west to the foot and north up it perched on the first riser with a 2.5 m run-in. On this
    // layout's flights 2.5 m climbs (printed below); the walker cause is not isolated, so flights keep ≥ 3.1 m.
    const c = CONNECTIONS.find((k) => k.id === 'stairs 1→2 east')!
    const cx = (c.x0 + c.x1) / 2
    const y = deckFloorY(c.deck)
    const approach = (runIn: number): Waypoint[] => [
      { p: [cx + 7.7, y, c.z0 + 10], label: 'north' },
      { p: [cx + 7.7, y, c.z0 - runIn], label: 'south' },
      { p: [cx, y, c.z0 - runIn], label: 'foot' },
      { p: [cx, y + 6, c.z0 + 10], label: 'top' },
    ]
    const rows: string[] = []
    for (const runIn of [2.5, 3.1, 4]) {
      const r = await tour({}, true, approach(runIn))
      rows.push(`${runIn} m: ${r.done ? 'climbed' : 'STUCK at ' + r.stuckAt}`)
      if (runIn >= 3.1) expect(r.done, `run-in ${runIn}`).toBe(true)
    }
    console.info('[perch finding]', rows.join(' · '))
  }, 60_000)
})

describe('sector layout', () => {
  it('rectMinus: area of the remainder = outer − holes', () => {
    const rs = rectMinus({ x0: -50, x1: 50, z0: -50, z1: 50 }, [
      { x0: -12, x1: 12, z0: -12, z1: 12 },
      { x0: 40, x1: 43, z0: 19.5, z1: 28.4 },
    ])
    const area = rs.reduce((s, r) => s + (r.x1 - r.x0) * (r.z1 - r.z0), 0)
    expect(area).toBeCloseTo(10_000 - 576 - 3 * 8.9, 6)
  })

  it('every waypoint stands on a floor of its deck', () => {
    for (const w of SECTOR_ROUTE) {
      const g = probeGround(SECTOR_BOXES, w.p[0], w.p[1], w.p[2])
      expect(g.ground, w.label).not.toBeNull()
      expect(Math.abs(g.ground! - w.p[1]), w.label).toBeLessThan(0.01)
    }
  })
})
