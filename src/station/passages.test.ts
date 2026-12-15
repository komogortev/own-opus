/**
 * The passages on foot (owner 2026-12-07: "The tunnels, passages through deck to a docking station and walking around
 * on the circle, technical circle for solar panels needs to be navigable"). Headless walks with the player's own
 * walker (KCC, station +y gravity) and the sliding doors running, steered by the scripted tour driver.
 *
 * Known positives first: the same walk FAILS in main's world (the decks alone: out of the dock door there is nothing to
 * stand on), with a gap planted in the ring's floor, and with a ceiling beam planted too low in the spoke.
 */
import { describe, expect, it } from 'vitest'
import { FEEL } from '@/universe/feel'
import { abreastInWidth } from '@/universe/stationFit'
import { EXTERIOR } from '@/entities/defs/stationExterior'
import { RING, RING_WINDOW, facets } from '@/universe/stationShape'
import { ringSegment } from '@/entities/defs/stationExterior'
import { SlidingDoors } from './SlidingDoors'
import { StationPhysics } from './StationPhysics'
import { StationWalker } from './StationWalker'
import { passageDoors, type DoorRule } from './doors'
import { SKIN, RING_ROOM, DOCK_SEGMENTS, UNDERDECK_HOLES, WALK_BOXES as WALK, BAY_SEGMENTS, DOCK_ROUTE, LIFT_TO_HUB, hubToCollar, PASSAGE, PASSAGE_BOXES, buildPassageBoxes, legOut, passagePoint, ringLoop, segmentBearing, type PassageOptions, collarThreshold } from './passages'
import { SECTOR, SECTOR_BOXES, boxSpanAt, type SectorBox, type Waypoint } from './sectorLayout'
import { TourDriver } from './tour'
import { LIFT_FRONT, Lift } from './Lift'
import { deckFloorY } from './sectorLayout'

const DT = 1 / 60

interface WalkResult {
  done: boolean
  stuck: boolean
  fell: boolean
  stuckAt?: string
  reached: number
  seconds: number
  end: [number, number, number]
}

/** Walks `route` from `start` (feet) in a world of `boxes`, doors running. Fell = feet a metre under every floor on the route. */
async function walk(boxes: readonly SectorBox[], route: readonly Waypoint[], start: [number, number, number], o: { run?: boolean; arrive?: number; rules?: Record<string, DoorRule>; lift?: 'press' | 'wait'; stuckS?: number } = {}): Promise<WalkResult> {
  const ph = await StationPhysics.create(boxes)
  const doors = new SlidingDoors(ph.world, passageDoors(o.rules))
  // the reception lift, starting at deck 1 (`lift`: 'press' = he presses E in the car, 'wait' = he only stands in it)
  const lift = o.lift ? new Lift(ph.world, { startDeck: 1 }) : null
  const w = new StationWalker(ph, boxes)
  w.mover.stopsLift = true // the Mozart run (`StationModule` sets it): O74's hold applies, so he must press E
  w.placeAt({ x: start[0], y: start[1], z: start[2] })
  const driver = new TourDriver(route, w, { run: o.run ?? false, arriveSpeed: o.arrive ?? 4, stuckS: o.stuckS ?? 4 })
  const lowest = Math.min(...route.map((p) => p.p[1]), start[1]) - 1
  let fell = false
  let steps = 0
  while (!driver.done && !driver.stuck && steps < 60 * 600) {
    if (lift) {
      if (o.lift === 'press' && lift.onCar(w.position.x, w.feetY, w.position.z) && lift.deck === 1) lift.go()
      lift.step(DT, [w])
    }
    const input = driver.step(DT)
    w.step(DT, { forward: input.forward, right: input.right, jump: input.jump, boost: input.run ? FEEL.runBoost : 1 })
    doors.step(DT, [w])
    steps++
    // yield every 5 simulated seconds: a 150 s walk in one synchronous run starved the worker's RPC under full-suite
    // load ("Timeout calling onTaskUpdate", 2026-12-08)
    if (steps % 300 === 0) await new Promise((r) => setTimeout(r, 0))
    if (w.feetY < lowest) {
      fell = true
      break
    }
  }
  const r: WalkResult = { done: driver.done && !fell, stuck: driver.stuck, fell, stuckAt: driver.current?.label, reached: driver.reached.length, seconds: steps * DT, end: [w.position.x, w.feetY, w.position.z] }
  w.dispose()
  lift?.dispose()
  doors.dispose()
  ph.dispose()
  return r
}

const world = (o: PassageOptions = {}) => [...SECTOR_BOXES, ...buildPassageBoxes(o)]
const SPAWN_ROOM: [number, number, number] = [6.5, 0.02, -60]

describe('passages: the spawn room to dock 3’s collar on foot', () => {
  it('KNOWN POSITIVE: in main’s world (the decks alone) the walk does not reach the collar', async () => {
    const r = await walk(SECTOR_BOXES, DOCK_ROUTE, SPAWN_ROOM)
    console.info('[passages] main’s world:', r.fell ? 'fell' : r.stuck ? `stuck at ${r.stuckAt}` : 'done', r.reached, '/', DOCK_ROUTE.length)
    expect(r.done).toBe(false)
  }, 60_000)

  it('KNOWN POSITIVE: a ceiling beam planted 1.5 m over the spoke’s floor stops him', async () => {
    const r = await walk(world({ lowCeiling: { r: 150, clear: 1.5 } }), DOCK_ROUTE, SPAWN_ROOM)
    expect(r.done).toBe(false)
    expect(r.stuckAt).toBe('ring junction')
  }, 60_000)

  it('KNOWN POSITIVE: with dock 3’s hall door locked he stops at it (the doors are in the path, and they open)', async () => {
    const r = await walk(world(), DOCK_ROUTE, SPAWN_ROOM, { rules: { 'hall-3': 'locked' } })
    expect(r.stuckAt).toBe('transfer hall')
  }, 60_000)

  it('walks from the spawn room through the dock door, up the vestibule’s steps, down the −z spoke, across the ring, through the hall door and the arm to the collar', async () => {
    const r = await walk(world(), DOCK_ROUTE, SPAWN_ROOM)
    console.info('[passages] dock route:', r.reached, '/', DOCK_ROUTE.length, 'in', r.seconds.toFixed(1), 's walking; end', r.end.map((v) => v.toFixed(1)).join(', '))
    expect(r).toMatchObject({ done: true, stuck: false, fell: false })
    expect(r.end[1]).toBeCloseTo(PASSAGE.floorY, 1)
  }, 120_000)

  it('the collar’s outer hatch is shut: walking on past the collar gets nowhere', async () => {
    const past: Waypoint[] = [...DOCK_ROUTE.slice(-1), { p: passagePoint(Math.PI, PASSAGE.collarFace + 3), label: 'outside the collar' }]
    // shut: the runtime's threshold stands (`StationLayer` lifts it only once the hatch is fully open)
    const r = await walk([...world(), collarThreshold(Math.PI)], past, passagePoint(Math.PI, PASSAGE.armEnd - 2))
    expect(r.stuck).toBe(true)
    expect(r.stuckAt).toBe('outside the collar')
    expect(Math.hypot(r.end[0], r.end[2])).toBeLessThan(PASSAGE.collarFace)
  }, 60_000)
})

describe('passages: from deck 1 by the lift and the underdeck cross to all 4 docks (owner 2026-12-07)', () => {
  // Owner: "The first floor has an elevator from the underdeck. Underdeck should be aligned with the 4 corridors from
  // docks. So from the underfloor, underdock, we have an elevator, functioning elevator on pressing E, and we can enter
  // either of 4 passages to get onto the dock."
  const DECK1: [number, number, number] = [LIFT_FRONT.x, deckFloorY(1) + 0.02, LIFT_FRONT.z]

  it('KNOWN POSITIVE: standing in the lift without pressing E, O74 holds the car at deck 1: he never gets down', async () => {
    const r = await walk(world(), LIFT_TO_HUB, DECK1, { lift: 'wait', stuckS: 15 })
    expect(r.done).toBe(false)
    expect(r.stuckAt).toBe('lift car, deck 0')
  }, 60_000)

  it('KNOWN POSITIVE: with the service spokes sealed at the hull (the build before the cross) the +x dock is not reached from the hub', async () => {
    const r = await walk(world({ sealServiceSpokes: true }), [...LIFT_TO_HUB, ...hubToCollar(Math.PI / 2, 'dock 2')], DECK1, { lift: 'press', stuckS: 15 })
    expect(r.done).toBe(false)
    expect(r.stuckAt).toBe('dock 2: spoke at the hull')
  }, 60_000)

  it('pressing E in the car, down to the underdeck, then out each of the 4 passages to its collar', async () => {
    const legs: { name: string; route: Waypoint[] }[] = [
      ...EXTERIOR.docks.filter((th) => Math.abs(th - Math.PI) > 1e-9).map((th) => ({ name: `dock ${EXTERIOR.docks.indexOf(th) + 1}`, route: [...LIFT_TO_HUB, ...hubToCollar(th, `dock ${EXTERIOR.docks.indexOf(th) + 1}`)] })),
      {
        name: 'dock 3',
        // out of the car's north door, round the shaft's east side to the dock door
        route: [...LIFT_TO_HUB.slice(0, 2), { p: [0, 0, LIFT_FRONT.z], label: 'out of the lift' }, { p: [DOCK_ROUTE[0]!.p[0], 0, LIFT_FRONT.z], label: 'east of the shaft' }, ...DOCK_ROUTE],
      },
    ]
    const out: string[] = []
    for (const leg of legs) {
      const r = await walk(world(), leg.route, DECK1, { lift: 'press', stuckS: 15, run: true })
      out.push(`${leg.name}: ${r.done ? `collar in ${r.seconds.toFixed(0)} s` : r.fell ? 'fell' : `stuck at ${r.stuckAt}`}`)
    }
    console.info('[passages] deck 1 → collars:', out.join(' | '))
    expect(out.every((l) => l.includes('collar in'))).toBe(true)
    expect(legs).toHaveLength(4)
  }, 240_000)
})

describe('passages: the technical ring walked all the way round', () => {
  const start = passagePoint(Math.PI, PASSAGE.ring)

  it('KNOWN POSITIVE: with one segment’s floor left out, the loop does not close', async () => {
    const r = await walk(world({ gapSegment: 20 }), ringLoop(), start, { run: true, arrive: 10 })
    expect(r.done).toBe(false)
    expect(r.fell).toBe(true)
  }, 120_000)

  it('sprinting from the −z junction through all 32 segments, the loop closes where it started', async () => {
    const loop = ringLoop()
    const r = await walk(world(), loop, start, { run: true, arrive: 10 })
    console.info('[passages] ring loop:', r.reached, '/', loop.length, 'waypoints in', r.seconds.toFixed(1), 's sprinting')
    expect(r).toMatchObject({ done: true, fell: false })
    expect(Math.hypot(r.end[0] - start[0], r.end[2] - start[2])).toBeLessThan(1)
  }, 180_000)

  it('from the ring: into every dock’s collar chamber, to every solar bay’s window, to every service spoke’s hatch', async () => {
    const legs: { name: string; route: Waypoint[] }[] = [
      ...EXTERIOR.docks.map((th, i) => ({ name: `dock ${i + 1}`, route: legOut(th, PASSAGE.collarFace - 0.9, `dock ${i + 1} collar`) })),
      ...BAY_SEGMENTS.map((k) => ({ name: `bay ${k}`, route: legOut(segmentBearing(k), PASSAGE.bayEnd - 0.6, `bay ${k} window`) })),
      ...EXTERIOR.spokes.filter((th) => Math.abs(th - Math.PI) > 1e-9).map((th) => ({ name: `spoke ${th.toFixed(2)}`, route: [...legOut(th, PASSAGE.hull + 0.8, `hatch ${th.toFixed(2)}`)].reverse() })),
    ]
    const fails: string[] = []
    for (const leg of legs) {
      const r = await walk(world(), leg.route, leg.route[0]!.p.map((v, i) => (i === 1 ? v + 0.02 : v)) as [number, number, number], { run: true, arrive: 4 })
      if (!r.done) fails.push(`${leg.name}: ${r.fell ? 'fell' : `stuck at ${r.stuckAt}`}`)
    }
    expect(fails).toEqual([])
    expect(legs).toHaveLength(4 + 4 + 3)
  }, 180_000)
})

describe('passages: see-through skin (owner 2026-12-07: "transparent … frosted glass … X-ray along with glass")', () => {
  /** The opaque walls left in a build: [radius, bearing] of each. */
  const opaque = (o: PassageOptions = {}) => buildPassageBoxes(o).filter((b) => b.kind === 'wall' && !b.hidden).map((b) => [Math.hypot(b.center[0], b.center[2]), Math.atan2(b.center[0], b.center[2])])

  it('KNOWN POSITIVE: a solid beam planted in the spoke shows as an opaque wall besides the hatches', () => {
    expect(opaque({ lowCeiling: { r: 150, clear: 1.5 } })).toHaveLength(9)
  })

  it('every wall and ceiling is the see-through skin but the 4 collars’ outer hatch walls (2 pieces round each round hatch, 2026-12-08)', () => {
    const left = opaque()
    expect(left).toHaveLength(8)
    for (const [r] of left) expect(r).toBeCloseTo(PASSAGE.collarFace + PASSAGE.wall / 2, 1)
    expect(PASSAGE_BOXES.filter((b) => b.kind === SKIN).every((b) => b.collide)).toBe(true)
  })
})

describe('passages: the underdeck is open (owner 2026-12-07: "free the underdeck from unnecessary walls")', () => {
  /** Colliding boxes inside the hull (under deck 1) that stand taller than a rail over the cross's floor. */
  const tall = (boxes: readonly SectorBox[]) =>
    boxes.filter((b) => b.collide && b.kind !== 'floor' && b.kind !== 'step' && Math.hypot(b.center[0], b.center[2]) < PASSAGE.hull - 0.5 && b.center[1] + b.half[1] > PASSAGE.floorY + SECTOR.rail.height + 0.01)

  it('KNOWN POSITIVE: a wall planted at the hub is caught', () => {
    const planted: SectorBox = { kind: SKIN, center: [0, (PASSAGE.floorY + PASSAGE.ceilY) / 2, 3], half: [2.5, (PASSAGE.ceilY - PASSAGE.floorY) / 2, 0.15], collide: true, walkable: false }
    expect(tall([...PASSAGE_BOXES, planted])).toHaveLength(1)
  })

  it('under deck 1 the cross and the vestibule keep floors and rails only: no walls, no ceilings', () => {
    expect(tall(PASSAGE_BOXES).map((b) => b.center)).toEqual([])
  })

  /** The top of the walkable floor under (x, z) nearest the passages' floor height, station y (null: none). */
  const floorTop = (boxes: readonly SectorBox[], x: number, z: number): number | null => {
    let best: number | null = null
    for (const b of boxes) {
      if (!b.collide || !b.walkable || !boxSpanAt(b, x, z)) continue
      const top = b.center[1] + b.half[1]
      if (best === null || Math.abs(top - PASSAGE.floorY) < Math.abs(best - PASSAGE.floorY)) best = top
    }
    return best
  }
  const inHole = (x: number, z: number) => UNDERDECK_HOLES.some((r) => x > r.x0 - 0.5 && x < r.x1 + 0.5 && z > r.z0 - 0.5 && z < r.z1 + 0.5)

  it('KNOWN POSITIVES: the probe reads deck 0’s own floor in the spawn room, and nothing past the hull between the spokes', () => {
    expect(floorTop(WALK, 0, -59)).toBeCloseTo(0, 6)
    expect(floorTop(WALK, 80 * Math.sin(Math.PI / 4), 80 * Math.cos(Math.PI / 4))).toBeNull()
  })

  it('the whole level inside the hull is one walkable floor at the spokes’ height, but where the rooms and flights are sunk', () => {
    let points = 0
    const misses: [number, number][] = []
    for (let x = -71; x <= 71; x += 1.5)
      for (let z = -71; z <= 71; z += 1.5) {
        // inside the 16-gon by 0.5 m: its apothem on every facet's normal
        if (facets(PASSAGE.hull).some((f) => x * f.n[0] + z * f.n[1] > PASSAGE.hull - 0.5) || inHole(x, z)) continue
        points++
        const top = floorTop(WALK, x, z)
        if (top === null || Math.abs(top - PASSAGE.floorY) > 1e-6) misses.push([x, z])
      }
    console.log(`[passages] underdeck floor: ${points - misses.length} / ${points} points at ${PASSAGE.floorY} m`)
    expect(points).toBeGreaterThan(6000)
    expect(misses).toEqual([])
  })

  /** Floor at the passages' height inside the sunk rooms (spawn room, workshop) past their walls' inner face, m: worst depth. */
  const poke = (boxes: readonly SectorBox[]) => {
    const floors = boxes.filter((b) => b.kind === 'floor' && Math.abs(b.center[1] + b.half[1] - PASSAGE.floorY) < 1e-6)
    let worst = 0
    for (const r of UNDERDECK_HOLES.slice(0, 2))
      for (let x = r.x0 + 0.15; x <= r.x1 - 0.15; x += 0.02)
        for (let z = r.z0 + 0.15; z <= r.z1 - 0.15; z += 0.02)
          if (floors.some((b) => boxSpanAt(b, x, z))) worst = Math.max(worst, Math.min(x - r.x0 - 0.15, r.x1 - 0.15 - x, z - r.z0 - 0.15, r.z1 - 0.15 - z))
    return worst
  }

  it('KNOWN POSITIVE: a floor strip planted 0.12 m into the spawn room past its east wall is caught', () => {
    const sp = UNDERDECK_HOLES[0]!
    const planted: SectorBox = { kind: 'floor', center: [sp.x1 - 0.15 - 0.06, PASSAGE.floorY - 0.2, -61], half: [0.06 + 0.15, 0.2, 0.5], collide: true, walkable: true }
    expect(poke([...PASSAGE_BOXES, planted])).toBeGreaterThan(0.1)
  })

  it('no open-floor strip reaches into the spawn room or the workshop (review 2026-12-08: one poked 0.12 m), and none leaves a gap wider than a wall beside them', () => {
    expect(poke(PASSAGE_BOXES)).toBe(0)
    // 0.2 m out from each sunk room's wall line (its half-wall is 0.15) the floor is there all the way round
    const misses: [number, number][] = []
    for (const r of UNDERDECK_HOLES.slice(0, 2)) {
      const ring: [number, number][] = []
      for (let x = r.x0 - 0.2; x <= r.x1 + 0.2; x += 0.1) ring.push([x, r.z0 - 0.2], [x, r.z1 + 0.2])
      for (let z = r.z0 - 0.2; z <= r.z1 + 0.2; z += 0.1) ring.push([r.x0 - 0.2, z], [r.x1 + 0.2, z])
      for (const [x, z] of ring) {
        if (inHole(x, z) && UNDERDECK_HOLES.slice(2).some((q) => x > q.x0 - 0.5 && x < q.x1 + 0.5 && z > q.z0 - 0.5 && z < q.z1 + 0.5)) continue // the pits
        if (facets(PASSAGE.hull).some((f) => x * f.n[0] + z * f.n[1] > PASSAGE.hull)) continue
        if (floorTop(WALK, x, z) !== null && Math.abs(floorTop(WALK, x, z)! - PASSAGE.floorY) < 1e-6) continue
        if (floorTop(WALK, x, z) !== null) continue // the other room's own floor (the shared wall)
        misses.push([+x.toFixed(2), +z.toFixed(2)])
      }
    }
    expect(misses).toEqual([])
  })

  /** Open spans along the hull wall's inner side at height `yy` (lateral u on each facet), 0.1 m steps. */
  const hullOpenings = (boxes: readonly SectorBox[], yy: number) => {
    const walls = boxes.filter((b) => b.collide && b.kind !== 'floor' && b.center[1] - b.half[1] <= yy && b.center[1] + b.half[1] >= yy)
    const open: string[] = []
    for (const f of facets(PASSAGE.hull)) {
      const r = PASSAGE.hull + PASSAGE.wall / 2
      for (let u = -f.len / 2; u <= f.len / 2; u += 0.1) {
        const [x, z] = [r * f.n[0] + u * f.t[0], r * f.n[1] + u * f.t[1]]
        if (!walls.some((b) => boxSpanAt(b, x, z))) open.push(`${f.k}:${Math.round(u)}`)
      }
    }
    return [...new Set(open)]
  }

  it('KNOWN POSITIVE: with the hull wall’s boxes taken out, the probe finds it open everywhere', () => {
    const noHull = PASSAGE_BOXES.filter((b) => Math.abs(Math.hypot(b.center[0], b.center[2]) - (PASSAGE.hull + PASSAGE.wall / 2)) > 0.5 || b.half[1] < 0.5)
    expect(hullOpenings(noHull, 3.5).length).toBeGreaterThan(16 * 20)
  })

  it('a gate in the hull wall on every spoke (owner 2026-12-08), the wall solid between them', () => {
    const gates = passageDoors().filter((d) => d.id.startsWith('gate-'))
    expect(gates).toHaveLength(EXTERIOR.spokes.length)
    for (const g of gates) expect(Math.hypot(g.x, g.z)).toBeCloseTo(PASSAGE.hull + PASSAGE.wall / 2, 6)
    // the only openings at head height are the 4 gates' (facets 0, 4, 8, 12, |u| ≤ 2.2)
    const open = hullOpenings(PASSAGE_BOXES, 3.5)
    expect(open.every((s) => ['0', '4', '8', '12'].includes(s.split(':')[0]!) && Math.abs(Number(s.split(':')[1])) <= 2)).toBe(true)
    expect(new Set(open.map((s) => s.split(':')[0])).size).toBe(4)
  })
})

describe('passages: the ring’s rooms (owner 2026-12-08: "the corridor should enter by the windows … full width to the walls … transitional doors on the black sections")', () => {
  /** The exterior's lit slot on a module's face, station y [foot, top] (the module's base is `RING.y − h/2`). */
  const slotY = (parts = ringSegment().parts) => {
    const slot = parts.find((p) => p.name === 'slotOut')!
    const base = RING.y - RING.module[1] / 2
    return [base + slot.at[1], base + slot.at[1] + slot.size[1]]
  }
  /** The y span of the ring rooms' window glass (every 'glass' box within the module's radii). */
  const glassY = () => {
    const g = PASSAGE_BOXES.filter((b) => b.kind === 'glass' && Math.hypot(b.center[0], b.center[2]) > RING_ROOM.inner - 1 && Math.hypot(b.center[0], b.center[2]) < RING_ROOM.outer + 1)
    return { n: g.length, y: [Math.min(...g.map((b) => b.center[1] - b.half[1])), Math.max(...g.map((b) => b.center[1] + b.half[1]))] }
  }

  it('KNOWN POSITIVE: the slot as it was (base at 42 % of the module, 2.6 m) misses the glass', () => {
    const h = RING.module[1]
    const old = ringSegment().parts.map((p) => (p.name === 'slotOut' ? { ...p, at: [0, h * 0.42, 0] as [number, number, number], size: [40, 2.6, 0.4] as [number, number, number] } : p))
    expect(Math.abs(slotY(old)[0]! - glassY().y[0]!)).toBeGreaterThan(0.5)
  })

  it('the lit slot outside and the rooms’ window glass inside are one band, 0.6–3.0 m over the floor', () => {
    const { n, y } = glassY()
    expect(n).toBe(28 * 2 + 4 * 2 * 2) // 2 long walls a room; the 4 dock rooms’ walls are split by the spoke’s and the hall’s openings
    expect(y[0]).toBeCloseTo(RING_WINDOW[0], 6)
    expect(y[1]).toBeCloseTo(RING_WINDOW[1], 6)
    expect(slotY()[0]).toBeCloseTo(RING_WINDOW[0], 6)
    expect(slotY()[1]).toBeCloseTo(RING_WINDOW[1], 6)
  })

  /** Clear width across segment k's room at its middle, at hip height, out to the first colliding box each side. */
  const roomWidth = (boxes: readonly SectorBox[], k: number) => {
    const th = segmentBearing(k)
    const walls = boxes.filter((b) => b.collide && b.kind !== 'floor' && b.center[1] - b.half[1] <= PASSAGE.floorY + 1 && b.center[1] + b.half[1] >= PASSAGE.floorY + 1)
    const at = (r: number) => walls.some((b) => boxSpanAt(b, r * Math.sin(th), r * Math.cos(th)))
    let [lo, hi] = [PASSAGE.ring, PASSAGE.ring]
    while (!at(lo - 0.05) && lo > PASSAGE.ring - 20) lo -= 0.05
    while (!at(hi + 0.05) && hi < PASSAGE.ring + 20) hi += 0.05
    return hi - lo
  }

  it('KNOWN POSITIVE: a wall planted 3 m out from a room’s middle cuts the measured width by ~8 m', () => {
    const th = segmentBearing(1)
    const r = PASSAGE.ring + 3
    const planted: SectorBox = { kind: SKIN, center: [r * Math.sin(th), 3, r * Math.cos(th)], half: [0.15, 1.5, 0.15], collide: true, walkable: false }
    expect(roomWidth([...PASSAGE_BOXES, planted], 1)).toBeCloseTo(3 - 0.15 + (PASSAGE.ring - RING_ROOM.inner - PASSAGE.wall), 0)
  })

  it('each room runs face to face across the module: 21.4 m clear at every segment’s middle', () => {
    for (let k = 0; k < PASSAGE.segments; k++) {
      if (DOCK_SEGMENTS.includes(k)) continue // their middles open onto the spoke and the hall
      expect(roomWidth(PASSAGE_BOXES, k), `segment ${k}`).toBeCloseTo(RING_ROOM.outer - RING_ROOM.inner - 2 * PASSAGE.wall, 0)
    }
  })

  it('a sliding door in every joint: 32, each in a room’s end wall on the ring’s line', () => {
    const ring = passageDoors().filter((d) => d.id.startsWith('ring-'))
    expect(ring).toHaveLength(PASSAGE.segments)
    for (const d of ring) {
      const k = Number(d.id.slice(5))
      const th = segmentBearing(k)
      const u = d.x * Math.cos(th) - d.z * Math.sin(th)
      const r = d.x * Math.sin(th) + d.z * Math.cos(th)
      expect(u).toBeCloseTo(-(RING_ROOM.half + PASSAGE.wall / 2), 6)
      expect(r).toBeCloseTo(PASSAGE.ring, 6)
    }
  })
})

describe('passages: fit (Q116: 4 abreast through every passage)', () => {
  /** Lowest colliding underside over (x, z) above the passage floor, m above that floor (Infinity: open). */
  function headroom(boxes: readonly SectorBox[], x: number, z: number): number {
    let low = Infinity
    for (const b of boxes) {
      if (!b.collide) continue
      const s = boxSpanAt(b, x, z)
      if (s && s.bottom > PASSAGE.floorY + 0.05) low = Math.min(low, s.bottom - PASSAGE.floorY)
    }
    return low
  }
  const samples = () => {
    const out: [number, number, string][] = []
    for (const th of EXTERIOR.spokes) for (let r = PASSAGE.hull + 0.5; r < PASSAGE.collarFace - 0.3; r += 0.5) {
      const [x, , z] = passagePoint(th, r)
      out.push([x, z, `${th.toFixed(2)} r ${r.toFixed(1)}`])
    }
    for (const p of ringLoop()) out.push([p.p[0], p.p[2], p.label])
    return out
  }

  /** Clear width across the walk line at (x, z), measured at hip height along unit `t` to the first colliding box each side. */
  function clearWidth(boxes: readonly SectorBox[], x: number, z: number, t: [number, number]): number {
    const hip = PASSAGE.floorY + 1.0
    const blocked = (px: number, pz: number) => boxes.some((b) => b.collide && b.kind !== 'gate' && (() => { const s = boxSpanAt(b, px, pz); return !!s && s.bottom < hip && s.top > hip })())
    let w = 0
    for (const sgn of [-1, 1]) {
      let d = 0
      while (d < 10 && !blocked(x + sgn * t[0] * (d + 0.02), z + sgn * t[1] * (d + 0.02))) d += 0.02
      w += d
    }
    return w
  }

  it('4 abreast in every corridor: at least 4.36 m clear between the built walls down every spoke and arm and round the ring', () => {
    const boxes = [...SECTOR_BOXES, ...PASSAGE_BOXES]
    const narrow: string[] = []
    for (const th of EXTERIOR.spokes)
      for (const r of [PASSAGE.hull + 5, 150, PASSAGE.ring - 4, (PASSAGE.hallOut + PASSAGE.armEnd) / 2]) {
        const [x, , z] = passagePoint(th, r)
        const w = clearWidth(boxes, x, z, [Math.cos(th), -Math.sin(th)])
        if (w < 4.36) narrow.push(`${th.toFixed(2)} r ${r.toFixed(0)}: ${w.toFixed(2)}`)
      }
    for (let k = 0; k < PASSAGE.segments; k++) {
      const th = segmentBearing(k) + 0.004 // off the middle: clear of a spoke's or bay's opening
      const [x, , z] = passagePoint(th, PASSAGE.ring)
      const w = clearWidth(boxes, x, z, [Math.sin(th), Math.cos(th)])
      if (w < 4.36) narrow.push(`ring ${k}: ${w.toFixed(2)}`)
    }
    expect(narrow).toEqual([])
    expect(abreastInWidth(4.36)).toBe(4)
  })

  it('KNOWN POSITIVE: the planted low beam shows as under 2.0 m headroom', () => {
    const boxes = [...SECTOR_BOXES, ...buildPassageBoxes({ lowCeiling: { r: 150, clear: 1.5 } })]
    expect(samples().filter(([x, z]) => headroom(boxes, x, z) < 2.0).length).toBeGreaterThan(0)
  })

  it('at least 2.0 m (1.8 m walker + 0.2) of headroom down every spoke, hall, arm and round the ring', () => {
    const boxes = [...SECTOR_BOXES, ...PASSAGE_BOXES]
    const low = samples().filter(([x, z]) => headroom(boxes, x, z) < 2.0).map(([, , l]) => l)
    expect(low).toEqual([])
  })
})
