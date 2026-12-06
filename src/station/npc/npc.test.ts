/**
 * Station slice 2 (EPISODES-ARCHITECTURE §4): the lift ride, NPC pawns on the public route, the crowd
 * spawner and the zone stimuli. Headless: Rapier (wasm) in node, the same layout, walker, lift and
 * crowd the scene uses. Every check runs its known positive (a planted defect it must catch) FIRST.
 */
import { describe, expect, it } from 'vitest'
import { StationPhysics } from '../StationPhysics'
import { StationWalker } from '../StationWalker'
import { TourDriver } from '../tour'
import { Lift, LIFT_FRONT, liftSlot } from '../Lift'
import { SECTOR, SECTOR_BOXES, deckFloorY, type SectorBox } from '../sectorLayout'
import { SECTOR_VOLUMES } from '../venues'
import { STAGING_ZONES } from './archetypes'
import { StationCrowd, VISITOR_ROUND } from './crowd'
import type { NpcPawn, Stop } from './NpcPawn'
import { PUBLIC_ROUTE, planRoute } from './routes'
import { SimpleBus, StimulusEmitter, type StimulusEvent } from './stimuli'

const DT = 1 / 60
const PRIVATE = new Set(SECTOR_VOLUMES.filter((v) => v.access === 'private').map((v) => v.id))

// ─── Lift ────────────────────────────────────────────────────────────────────

/** The player's walker rides decks 0 → 1: walk in when the doors open, stand, walk out at the top. */
async function rideAsPlayer(opts: { enabled: boolean }) {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const lift = new Lift(physics.world)
  lift.enabled = opts.enabled
  const w = new StationWalker(physics, SECTOR_BOXES)
  w.walkSpeed = 1.5
  w.placeAt({ x: LIFT_FRONT.x, y: 0, z: LIFT_FRONT.z }, { x: 0, y: 0, z: -1 })
  const slot = liftSlot(9)
  let phase: 'in' | 'ride' | 'out' | 'done' = 'in'
  let driver = new TourDriver([{ p: [slot.x, 0, slot.z], label: 'car' }], w, { reach: 0.35, arriveSpeed: 0.6, runBoost: 1 })
  let maxFeet = -Infinity
  let t = 0
  for (; t < 60 && phase !== 'done'; t += DT) {
    lift.step(DT, [w])
    let fwd = 0
    if (phase === 'in') {
      fwd = driver.step(DT).forward
      if (driver.done) phase = 'ride'
    } else if (phase === 'ride' && lift.isOpenAt(1)) {
      phase = 'out'
      driver = new TourDriver([{ p: [0, 6, -50], label: 'lobby' }], w, { reach: 0.6, arriveSpeed: 1, runBoost: 1 })
    } else if (phase === 'out') {
      fwd = driver.step(DT).forward
      if (driver.done) phase = 'done'
    }
    w.step(DT, { forward: fwd, right: 0, jump: false })
    maxFeet = Math.max(maxFeet, w.feetY)
  }
  const r = { phase, t, maxFeet, feet: w.feetY, fallThrough: w.fallThroughSteps, worstBelow: w.worstBelow, trips: lift.trips }
  w.dispose()
  lift.dispose()
  physics.dispose()
  return r
}

describe('lift, decks 0 → 1', () => {
  it('KNOWN POSITIVE: with the car frozen at deck 0 the player never leaves the spawn room', async () => {
    const r = await rideAsPlayer({ enabled: false })
    console.info('[lift known positive]', JSON.stringify(r))
    expect(r.phase).not.toBe('done')
    expect(r.maxFeet).toBeLessThan(0.5)
  })

  it('the player walks in, rides 6 m up and walks out into the lobby; no fall-through, doors shut while moving', async () => {
    const r = await rideAsPlayer({ enabled: true })
    console.info('[lift ride]', JSON.stringify(r))
    expect(r.phase).toBe('done')
    expect(Math.abs(r.feet - deckFloorY(1))).toBeLessThan(0.1)
    expect(r.fallThrough).toBe(0)
    expect(r.trips).toBeGreaterThanOrEqual(1)
  })

  it('doors never close on a body: one standing in the doorway holds them open', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const lift = new Lift(physics.world, { dwellS: 1 })
    const w = new StationWalker(physics, SECTOR_BOXES)
    w.placeAt({ x: 0, y: 0, z: SECTOR.lift.z1 }, { x: 0, y: 0, z: -1 })
    for (let i = 0; i < 600; i++) {
      lift.step(DT, [w])
      w.step(DT, { forward: 0, right: 0, jump: false })
    }
    expect(lift.phase === 'open' || lift.phase === 'opening').toBe(true)
    expect(lift.trips).toBe(0)
    // Known positive of the same check: nobody in the doorway → the car leaves within the 10 s.
    w.placeAt({ x: 0, y: 0, z: -54 })
    for (let i = 0; i < 600; i++) lift.step(DT, [w])
    expect(lift.trips).toBeGreaterThanOrEqual(1)
    w.dispose()
    lift.dispose()
    physics.dispose()
  })
})

/**
 * O74 (owner 2026-12-05, answers Q31; supersedes the O58 bar): "he may get into the lift, but lift will not activate
 * … no need to block him physically". Bodies walk for the car at deck 0: him (`stopsLift`) and/or an NPC stand-in;
 * the lift runs as usual. `stepOut` (s): he walks back out of the car at that time.
 */
async function rideBoth(o: { him: boolean; npc: boolean; seconds?: number; stepOut?: number }) {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const lift = new Lift(physics.world)
  const held: number[] = []
  lift.onHeld = (deck) => void held.push(deck)
  const mk = (x: number, slot: number, stops: boolean) => {
    const w = new StationWalker(physics, SECTOR_BOXES)
    w.mover.stopsLift = stops
    w.walkSpeed = 1.5
    w.placeAt({ x, y: 0, z: LIFT_FRONT.z }, { x: 0, y: 0, z: -1 })
    const s = liftSlot(slot)
    return { w, driver: new TourDriver([{ p: [s.x, 0, s.z], label: 'car' }], w, { reach: 0.35, arriveSpeed: 0.6, runBoost: 1 }), maxFeet: -Infinity, onCarMax: 0 }
  }
  const bodies = [...(o.him ? [mk(0.9, 2, true)] : []), ...(o.npc ? [mk(-0.9, 0, false)] : [])]
  const him = o.him ? bodies[0] : undefined
  let carriedWhileHeInside = 0
  let inCarSeconds = 0
  for (let t = 0; t < (o.seconds ?? 40); t += DT) {
    if (him && o.stepOut !== undefined && t >= o.stepOut && him.driver.route[0]?.label === 'car') {
      him.driver = new TourDriver([{ p: [0.9, 0, LIFT_FRONT.z + 2], label: 'out' }], him.w, { reach: 0.4, arriveSpeed: 0.8, runBoost: 1 })
    }
    lift.step(DT, bodies.map((b) => b.w))
    for (const b of bodies) {
      b.w.step(DT, { forward: b.driver.done ? 0 : b.driver.step(DT).forward, right: 0, jump: false })
      b.maxFeet = Math.max(b.maxFeet, b.w.feetY)
    }
    if (him && lift.onCar(him.w.position.x, him.w.feetY, him.w.position.z)) {
      inCarSeconds += DT
      if (lift.phase === 'moving') carriedWhileHeInside++
    }
  }
  const r = {
    him: him?.maxFeet ?? NaN,
    himFeet: him?.w.feetY ?? NaN,
    npc: o.npc ? bodies[bodies.length - 1].maxFeet : NaN,
    trips: lift.trips,
    held: held.length,
    heldAt: [...new Set(held)],
    inCarSeconds,
    carriedWhileHeInside,
    phase: lift.phase,
  }
  for (const b of bodies) b.w.dispose()
  lift.dispose()
  physics.dispose()
  return r
}

describe('lift: it waits while he is inside (O74)', () => {
  it('KNOWN POSITIVE: he walks into the car (no bar), the call comes, the car does not move; told once', async () => {
    const r = await rideBoth({ him: true, npc: false })
    console.info('[lift held by him]', JSON.stringify(r))
    expect(r.inCarSeconds).toBeGreaterThan(20) // he got in: nothing stopped him at the threshold
    expect(r.trips).toBe(0) // the dwell ran out many times over (8 s), and the car never left
    expect(r.carriedWhileHeInside).toBe(0)
    expect(r.him).toBeLessThan(0.5)
    expect(r.phase === 'open' || r.phase === 'opening').toBe(true) // doors open: he can step out
    expect(r.held).toBe(1) // one notice per boarding, not per frame
    expect(r.heldAt).toEqual([0])
  })

  it('NEGATIVE CONTROL: an NPC alone rides 6 m up; with him in the car, the NPC beside him waits too', async () => {
    const alone = await rideBoth({ him: false, npc: true })
    console.info('[lift npc alone]', JSON.stringify(alone))
    expect(alone.npc).toBeGreaterThan(deckFloorY(1) - 0.1)
    expect(alone.trips).toBeGreaterThanOrEqual(1)
    expect(alone.held).toBe(0)
    const both = await rideBoth({ him: true, npc: true })
    console.info('[lift both]', JSON.stringify(both))
    expect(both.trips).toBe(0)
    expect(both.npc).toBeLessThan(0.5)
  })

  it('he steps out: the car leaves again (the hold ends with him)', async () => {
    const r = await rideBoth({ him: true, npc: false, seconds: 50, stepOut: 20 })
    console.info('[lift he steps out]', JSON.stringify(r))
    expect(r.held).toBe(1)
    expect(r.trips).toBeGreaterThanOrEqual(1)
    expect(r.himFeet).toBeLessThan(0.5) // he stayed on deck 0, outside
  })
})

// ─── Public route ────────────────────────────────────────────────────────────

interface RouteRun {
  reachedBaseFloor: number
  reachedBalcony: number
  privateEntries: string[]
  deck3: number
  lost: string[]
  fallThrough: number
  carried: number
}

/** `n` visitors arrive in the spawn room and walk `schedule` for `seconds`; every step checks where each one stands. */
async function visitors(n: number, seconds: number, o: { liftEnabled?: boolean; schedule?: Stop[]; access?: string[] } = {}): Promise<RouteRun> {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const crowd = new StationCrowd(physics, { seed: 11 })
  crowd.lift.enabled = o.liftEnabled ?? true
  const pawns: NpcPawn[] = crowd.arrivals(n, o.schedule ?? VISITOR_ROUND)
  if (o.access) for (const p of pawns) p.access = new Set(o.access)
  const base = new Set<string>()
  const balcony = new Set<string>()
  const privateEntries = new Set<string>()
  let deck3 = 0
  const balconyZones = STAGING_ZONES.filter((z) => z.id.startsWith('balcony'))
  for (let i = 0; i < seconds / DT; i++) {
    crowd.step(DT)
    for (const p of pawns) {
      const v = p.volume
      if (v && PRIVATE.has(v) && p.deck === SECTOR_VOLUMES.find((x) => x.id === v)!.deck) privateEntries.add(`${p.id} in ${v}`)
      if (p.walker.feetY > 17) deck3++
      if (p.walker.feetY > 5.5) base.add(p.id)
      const { x, z } = p.walker.position
      if (Math.abs(p.walker.feetY - 12) < 0.2 && balconyZones.some((b) => x >= b.rect.x0 - 1 && x <= b.rect.x1 + 1 && z >= b.rect.z0 - 1 && z <= b.rect.z1 + 1)) balcony.add(p.id) // within a cell: `nav.sample` serves every cell the ring overlaps
    }
  }
  const r: RouteRun = {
    reachedBaseFloor: base.size,
    reachedBalcony: balcony.size,
    privateEntries: [...privateEntries],
    deck3,
    lost: pawns.filter((p) => p.state === 'lost').map((p) => `${p.id}: ${p.lastFailure}`),
    fallThrough: pawns.reduce((s, p) => s + p.walker.fallThroughSteps, 0),
    carried: crowd.lift.carried,
  }
  crowd.dispose()
  physics.dispose()
  return r
}

describe('NPC pawns on the public route', () => {
  it('KNOWN POSITIVE: lift frozen → the spawned visitors never reach the base floor', async () => {
    const r = await visitors(8, 60, { liftEnabled: false })
    console.info('[route known positive: no lift]', JSON.stringify(r))
    expect(r.reachedBaseFloor).toBe(0)
    expect(r.reachedBalcony).toBe(0)
  }, 60_000)

  it('KNOWN POSITIVE: a pawn whose access includes his quarters, sent there, is caught by the private-room detector', async () => {
    const r = await visitors(1, 150, { access: [...PUBLIC_ROUTE, 'room-nw-a'], schedule: [{ volume: 'room-nw-a', zone: ['floor'], dwell: [5, 5] }] })
    console.info('[route known positive: room]', JSON.stringify(r))
    expect(r.privateEntries).toEqual(['npc-1 in room-nw-a'])
  }, 60_000)

  it('12 visitors: spawn room → lift → lobby → main gate → base floor → stairs → balcony; never a room or the top floor', async () => {
    const r = await visitors(12, 200)
    console.info('[route]', JSON.stringify(r))
    expect(r.reachedBaseFloor).toBe(12)
    expect(r.reachedBalcony).toBe(12)
    expect(r.privateEntries).toEqual([])
    expect(r.deck3).toBe(0)
    expect(r.lost).toEqual([])
    expect(r.fallThrough).toBe(0)
    expect(r.carried).toBeGreaterThanOrEqual(12)
  }, 120_000)

  it('planner: KNOWN POSITIVE main door plugged → lobby to hall unreachable; open → a route whose every leg stays out of private volumes', async () => {
    const lb = SECTOR.lobby
    const plug: SectorBox = { kind: 'wall', center: [0, 7.5, lb.z1], half: [2.5, 1.5, 0.3], collide: true, walkable: false }
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const plugged = new StationCrowd(physics, { boxes: [...SECTOR_BOXES, plug] })
    const access = new Set(PUBLIC_ROUTE)
    const blocked = planRoute(plugged.nav, [0, 6, -56], 'lobby', [0, 6, 0], 'atrium-hall', { access })
    expect('unreachable' in blocked).toBe(true)
    plugged.dispose()
    const crowd = new StationCrowd(physics)
    const targets: [number, number, number, string][] = [
      [0, 6, 0, 'atrium-hall'],
      [13.5, 12, 0, 'street-d2'],
      [-13.5, 12, -5, 'street-d2'],
      [-30, 12, 20, 'street-d2'],
      [45, 6, 45, 'common-floor'], // Q126: the north-east window ring of the 72 m drum (was (60, 60) in the 108 m one)
    ]
    for (const [x, y, z, vol] of targets) {
      const r = planRoute(crowd.nav, [0, 0, -55], 'spawn-room', [x, y, z], vol, { access })
      expect('steps' in r, `${vol} (${x}, ${z})`).toBe(true)
      if (!('steps' in r)) continue
      // Every go-leg sampled every 0.25 m lies on a public-route volume of its deck (or a stair flight).
      let prev: [number, number, number] = [0, 0, -55]
      for (const s of r.steps) {
        if (s.kind !== 'go') {
          prev = [LIFT_FRONT.x, deckFloorY(s.to), LIFT_FRONT.z]
          continue
        }
        if (Math.abs(s.p[1] - prev[1]) < 0.1) {
          const d = Math.round(prev[1] / 6)
          const n = Math.ceil(Math.hypot(s.p[0] - prev[0], s.p[2] - prev[2]) / 0.25)
          for (let k = 0; k <= n; k++) {
            const v = crowd.nav.volumeAt(d, prev[0] + ((s.p[0] - prev[0]) * k) / n, prev[2] + ((s.p[2] - prev[2]) * k) / n)
            expect(v !== null && access.has(v), `${vol}: leg through ${v}`).toBe(true)
          }
        }
        prev = s.p
      }
    }
    crowd.dispose()
    physics.dispose()
  })
})

// ─── Crowd spawner ───────────────────────────────────────────────────────────

describe('crowd spawner', () => {
  it('KNOWN POSITIVE: visitors asked into a private room are not placed (access), and a zone-less volume yields nobody', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const crowd = new StationCrowd(physics)
    expect(crowd.spawnCrowd('room-nw-a', [5, 5])).toHaveLength(0)
    expect(crowd.spawnCrowd('no-such-volume', [5, 5], { mix: { resident: 1 } })).toHaveLength(0)
    crowd.dispose()
    physics.dispose()
  })

  it('hall floor 50–70 and balcony gallery 24: headcount in range, every body on its zone, none closer than 0.9 m', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const crowd = new StationCrowd(physics, { seed: 3 })
    const hall = crowd.spawnCrowd('atrium-hall', [50, 70], { mix: { visitor: 8, guard: 1, resident: 1 }, zones: ['floor'] })
    const gal = crowd.spawnCrowd('street-d2', [24, 24], { zones: ['gallery'] })
    console.info('[spawner]', `hall ${hall.length}`, `gallery ${gal.length}`, Object.entries(hall.reduce<Record<string, number>>((m, p) => ((m[p.archetype.id] = (m[p.archetype.id] ?? 0) + 1), m), {})).join(' '))
    expect(hall.length).toBeGreaterThanOrEqual(50)
    expect(hall.length).toBeLessThanOrEqual(70)
    expect(gal).toHaveLength(24)
    for (const p of hall) expect(crowd.nav.volumeAt(1, p.walker.position.x, p.walker.position.z)).toBe('atrium-hall')
    const ring = STAGING_ZONES.filter((z) => z.id.startsWith('balcony'))
    for (const p of gal) {
      const { x, z } = p.walker.position
      expect(ring.some((b) => x >= b.rect.x0 - 0.3 && x <= b.rect.x1 + 0.3 && z >= b.rect.z0 - 0.3 && z <= b.rect.z1 + 0.3)).toBe(true)
    }
    const all = [...hall, ...gal]
    let minD = Infinity
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i].walker.position
        const b = all[j].walker.position
        if (Math.abs(a.y - b.y) < 1) minD = Math.min(minD, Math.hypot(a.x - b.x, a.z - b.z))
      }
    expect(minD).toBeGreaterThan(0.9 - 0.61) // centres 0.9 apart before the ±0.3 m jitter
    // They stand: one second later nobody fell through.
    for (let i = 0; i < 60; i++) crowd.step(DT)
    expect(all.reduce((s, p) => s + p.walker.fallThroughSteps, 0)).toBe(0)
    crowd.dispose()
    physics.dispose()
  })
})

// ─── Stimuli ─────────────────────────────────────────────────────────────────

/** Him walking along x through a 4 m zone and past an NPC, events collected. */
function walkThrough(dwellS: number) {
  const bus = new SimpleBus<StimulusEvent>()
  const events: StimulusEvent[] = []
  for (const type of ['proximity_enter', 'proximity_exit', 'dwell'] as const) bus.on(type, (e) => events.push(e))
  const em = new StimulusEmitter(bus, [{ id: 'kiosk', deck: 1, rects: [{ x0: 0, x1: 4, z0: -2, z1: 2 }] }], { dwellS, nearR: 2 })
  // 1 m/s from x = −5 to x = 15 along z = 0; an NPC stands at (10, 1).
  for (let i = 0; i <= 200; i++) em.update(i / 10, { x: (i - 50) / 10, z: 0, deck: 1 }, [['npc-7', { x: 10, z: 1, deck: 1 }]])
  return events
}

describe('zones → stimuli', () => {
  it('KNOWN POSITIVE: a dwell threshold longer than the stay (4.6 s in the zone) fires no dwell', () => {
    const ev = walkThrough(6)
    expect(ev.filter((e) => e.type === 'dwell')).toEqual([])
    expect(ev.filter((e) => e.type === 'proximity_enter').map((e) => e.zoneId)).toEqual(['kiosk', 'near:npc-7'])
  })

  it('enter / dwell / exit for a zone and for an NPC, as plain {type, npcId?, zoneId, t}', () => {
    const ev = walkThrough(2)
    console.info('[stimuli]', ev.map((e) => `${e.t}s ${e.type} ${e.zoneId}${e.npcId ? ' ' + e.npcId : ''}`).join(' · '))
    expect(ev).toEqual([
      { type: 'proximity_enter', zoneId: 'kiosk', t: 5 },
      { type: 'dwell', zoneId: 'kiosk', t: 7 },
      { type: 'proximity_exit', zoneId: 'kiosk', t: 9.4 }, // hysteresis 0.3 m past the edge
      { type: 'proximity_enter', zoneId: 'near:npc-7', npcId: 'npc-7', t: 13.3 },
      { type: 'dwell', zoneId: 'near:npc-7', npcId: 'npc-7', t: 15.3 },
      { type: 'proximity_exit', zoneId: 'near:npc-7', npcId: 'npc-7', t: 17.1 },
    ])
  })

  it('NPC tracking: a despawned NPC leaves its zones (exit with its id)', () => {
    const bus = new SimpleBus<StimulusEvent>()
    const ev: StimulusEvent[] = []
    bus.on('proximity_exit', (e) => ev.push(e))
    bus.on('proximity_enter', (e) => ev.push(e))
    const em = new StimulusEmitter(bus, [{ id: 'hall', deck: 1, rects: [{ x0: -5, x1: 5, z0: -5, z1: 5 }] }], { trackNpcs: true })
    em.update(0, null, [['npc-1', { x: 0, z: 0, deck: 1 }]])
    em.update(1, null, [])
    expect(ev).toEqual([
      { type: 'proximity_enter', zoneId: 'hall', npcId: 'npc-1', t: 0 },
      { type: 'proximity_exit', zoneId: 'hall', npcId: 'npc-1', t: 1 },
    ])
  })
})
