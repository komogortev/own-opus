/**
 * Venue runtime, gates (EPISODES §3 Gates, §3e): the gate sets confine him physically.
 *
 * A flood fill over 1 m cells through the Rapier interior world, across decks: within a deck as in
 * `barrier.test.ts` (a cell is open when that deck's floor is under it; neighbours connect when rays at
 * 0.5 and 1.6 m between their centres hit nothing), between decks by the stair flights (foot cell ↔
 * the cell just past the top). Gates collide only while closed (`VenueColliders`).
 *
 * Known positives: every gate of a set is necessary — the same set with one gate left out must let
 * the flood through. Plus a walker (the KCC body itself) stopped by the closed main gate.
 */
import { describe, expect, it } from 'vitest'
import { StationPhysics } from './StationPhysics'
import { StationWalker } from './StationWalker'
import { TourDriver } from './tour'
import { HULL_REACH } from '@/universe/stationShape'
import { CONNECTIONS, SECTOR, SECTOR_BOXES, deckFloorY, probeGround, type SectorBox } from './sectorLayout'
import { GATE_SETS, VenueColliders, gateBoxes } from './venueGates'

type Cell = [deck: number, x: number, z: number]
const key = (d: number, x: number, z: number) => `${d}:${x},${z}`

/** Cells reachable from `start` over decks 0–3, through the stairs. */
export function floodDecks(physics: StationPhysics, boxes: readonly SectorBox[], start: Cell): Set<string> {
  const walk = boxes.filter((b) => b.walkable)
  const lim = HULL_REACH
  const open = (d: number, x: number, z: number) => {
    const y = deckFloorY(d)
    const g = probeGround(walk, x, y + 0.05, z, 0.3)
    return g.ground !== null && Math.abs(g.ground - y) < 0.3
  }
  // Stair links: foot cell on deck d ↔ the first cell past the top on deck d + 1.
  const links = new Map<string, Cell[]>()
  const link = (a: Cell, b: Cell) => {
    links.set(key(...a), [...(links.get(key(...a)) ?? []), b])
    links.set(key(...b), [...(links.get(key(...b)) ?? []), a])
  }
  for (const c of CONNECTIONS) {
    const x = Math.floor((c.x0 + c.x1) / 2) + 0.5
    link([c.deck, x, Math.floor(c.z0) - 0.5], [c.deck + 1, x, Math.floor(c.z1) + 0.5])
  }
  const s: Cell = [start[0], Math.floor(start[1]) + 0.5, Math.floor(start[2]) + 0.5]
  const seen = new Set<string>([key(...s)])
  const queue: Cell[] = [s]
  while (queue.length) {
    const [d, cx, cz] = queue.shift()!
    const y = deckFloorY(d)
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx
      const nz = cz + dz
      if (Math.abs(nx) > lim || Math.abs(nz) > lim || seen.has(key(d, nx, nz)) || !open(d, nx, nz)) continue
      if ([0.5, 1.6].some((h) => physics.castDistance({ x: cx, y: y + h, z: cz }, { x: dx, y: 0, z: dz }, 1) < 1)) continue
      seen.add(key(d, nx, nz))
      queue.push([d, nx, nz])
    }
    for (const n of links.get(key(d, cx, cz)) ?? []) {
      if (seen.has(key(...n))) continue
      seen.add(key(...n))
      queue.push(n)
    }
  }
  return seen
}

// Sample cells (1 m grid centres), layout v3.2.
const QUARTERS: Cell = [2, -33.5, 33.5] // room-nw-a (his pavilion)
const LAB: Cell = [2, 30.5, 36.5] // room-ne-a (the lab pavilion)
const LAB_B = key(2, 20.5, 40.5) // the infirmary, through the lab's inner door (its street door is lab-door-b)
const STATION_SIDE = key(1, -4.5, -56.5) // the reception (volume `lobby`), outside the premises
const OBS_DECK = key(3, 30.5, -30.5)
const STREET = key(2, 0.5, 24.5)
const HALL = key(1, 0.5, 30.5)

async function withGates(closed: readonly string[], fn: (g: Set<string>, start: Cell) => void, start: Cell) {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const venue = new VenueColliders(physics)
  venue.setClosedGates(closed)
  fn(floodDecks(physics, SECTOR_BOXES, start), start)
  physics.dispose()
}

describe('gates: the layout carries one drawn box per gate id', () => {
  it('main gate, two observation gates, the lab block’s two street doors; none collides in the static world', () => {
    const g = gateBoxes()
    expect([...g.keys()].sort()).toEqual(['lab-door-a', 'lab-door-b', 'main-gate', 'obs-gate-east', 'obs-gate-west'])
    for (const b of g.values()) expect(b.collide).toBe(false)
    for (const set of Object.values(GATE_SETS)) for (const id of set) expect(g.has(id), id).toBe(true)
  })

  it('KNOWN POSITIVE: an unknown gate id in a set throws (a typo must not leave a gate open)', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    expect(() => new VenueColliders(physics).setClosedGates(['main-gaet'])).toThrow(/unknown gate/)
    physics.dispose()
  })
})

describe('gate set "premises": from his quarters the station side and the observation deck are out of reach', () => {
  it('all open (known positive for the flood): the quarters reach the lobby and the observation deck', async () => {
    await withGates([], (g) => {
      console.info('[gates] all open: region from the quarters', g.size, 'cells')
      expect(g.has(STATION_SIDE)).toBe(true)
      expect(g.has(OBS_DECK)).toBe(true)
    }, QUARTERS)
  }, 60_000)

  for (const missing of GATE_SETS.premises) {
    it(`KNOWN POSITIVE: the premises set without ${missing} lets him through`, async () => {
      await withGates(GATE_SETS.premises.filter((id) => id !== missing), (g) => {
        expect(missing === 'main-gate' ? g.has(STATION_SIDE) : g.has(OBS_DECK)).toBe(true)
      }, QUARTERS)
    }, 60_000)
  }

  it('closed: the quarters reach the hall and the deck 2 street, never the lobby or the observation deck', async () => {
    await withGates(GATE_SETS.premises, (g) => {
      console.info('[gates] premises closed: region from the quarters', g.size, 'cells, decks', [...new Set([...g].map((k) => k[0]))].join(','))
      expect(g.has(HALL)).toBe(true)
      expect(g.has(STREET)).toBe(true)
      expect(g.has(STATION_SIDE)).toBe(false)
      expect(g.has(OBS_DECK)).toBe(false)
      // On deck 3 only the two stair landings (inside the closed gates) are reached.
      expect([...g].filter((k) => k.startsWith('3:')).sort()).toEqual(['3:-17.5,16.5', '3:17.5,16.5'])
    }, QUARTERS)
  }, 60_000)

  it('"+ obs-deck" (after obs_deck_open): the observation deck opens, the station side stays shut', async () => {
    await withGates(GATE_SETS['premises+obs'], (g) => {
      expect(g.has(OBS_DECK)).toBe(true)
      expect(g.has(STATION_SIDE)).toBe(false)
    }, QUARTERS)
  }, 60_000)
})

describe('gate set "lab only": the Opening keeps him in the lab block', () => {
  for (const missing of ['lab-door-a', 'lab-door-b']) {
    it(`KNOWN POSITIVE: without ${missing} the lab reaches the street`, async () => {
      await withGates(GATE_SETS['lab-only'].filter((id) => id !== missing), (g) => expect(g.has(STREET)).toBe(true), LAB)
    }, 60_000)
  }

  it('closed: the lab unit (lab, apparatus, infirmary), nothing else', async () => {
    await withGates(GATE_SETS['lab-only'], (g) => {
      console.info('[gates] lab only: region from the lab', g.size, 'cells')
      expect(g.has(LAB_B)).toBe(true)
      expect(g.has(STREET)).toBe(false)
      expect(g.size).toBeLessThan(24 * 24 + 10)
    }, LAB)
  }, 60_000)
})

describe('the body itself: the KCC walker is stopped by a closed gate', () => {
  async function walkToLobby(closed: readonly string[]) {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const venue = new VenueColliders(physics)
    const walker = new StationWalker(physics, SECTOR_BOXES)
    venue.setClosedGates(closed) // after the capsule exists, as in the scene
    walker.placeAt({ x: 0, y: 6, z: -40 })
    const driver = new TourDriver([{ p: [0, 6, -56], label: 'lobby' }], walker)
    for (let i = 0; i < 60 * 60 && !driver.done && !driver.stuck; i++) {
      const input = driver.step(1 / 60)
      walker.step(1 / 60, { forward: input.forward, right: 0, jump: false })
    }
    const r = { done: driver.done, z: +walker.position.z.toFixed(2), fallThrough: walker.fallThroughSteps }
    walker.dispose()
    physics.dispose()
    return r
  }

  it('KNOWN POSITIVE: main gate open → the body walks into the lobby', async () => {
    const r = await walkToLobby([])
    expect(r.done).toBe(true)
  }, 30_000)

  it('main gate closed → stuck in front of it; opened again → through (colliders removed cleanly)', async () => {
    const r = await walkToLobby(['main-gate'])
    console.info('[gates] walker vs closed main gate', JSON.stringify(r))
    expect(r.done).toBe(false)
    expect(r.z).toBeGreaterThan(SECTOR.lobby.z1)
    expect(r.fallThrough).toBe(0)
    // Close then open: the group is removed from the world and the query pipeline.
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const venue = new VenueColliders(physics)
    const before = physics.colliderCount
    venue.applyGateSet('premises')
    expect(physics.colliderCount).toBe(before + 3)
    venue.applyGateSet('open')
    expect(physics.colliderCount).toBe(before)
    expect(physics.castDistance({ x: 0, y: 7.5, z: -45 }, { x: 0, y: 0, z: -1 }, 10)).toBe(10)
    venue.applyGateSet('premises')
    expect(physics.castDistance({ x: 0, y: 7.5, z: -45 }, { x: 0, y: 0, z: -1 }, 10)).toBeLessThan(7)
    physics.dispose()
  }, 30_000)
})
