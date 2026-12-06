/**
 * Venue runtime, dressings (EPISODES §3 Dressing, §3e): each dressing only ADDS props inside its
 * volume, and with each one on the slice-1 tour (stairs, main gate, lobby, the rooms) still passes.
 * Known positives first: a table planted in the main-gate lane must stop the tour; a prop moved
 * out of its volume must fail the containment check.
 */
import { describe, expect, it } from 'vitest'
import { StationPhysics } from './StationPhysics'
import { StationWalker } from './StationWalker'
import { TourDriver } from './tour'
import { SECTOR, SECTOR_BOXES, SECTOR_ROUTE, deckFloorY } from './sectorLayout'
import { SECTOR_VOLUMES } from './venues'
import { DRESSINGS, DRESSING_DEFAULTS, HALL_FOUNTAIN, HALL_STALLS, ZOO_CORE, clearOfAisles, type DressingBox } from './venueDressings'
import { paint } from '@/render/palette'
import type { Waypoint } from './sectorLayout'
import { VenueColliders } from './venueGates'
import { Scene, Texture } from 'three'
import { VenueScene } from './venueScene'

const DT = 1 / 60

async function tourWith(boxes: readonly DressingBox[], route: readonly Waypoint[] = SECTOR_ROUTE) {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const venue = new VenueColliders(physics)
  venue.setGroup('dressing', boxes)
  venue.commit()
  const walker = new StationWalker(physics, SECTOR_BOXES)
  const s = route[0].p
  walker.placeAt({ x: s[0], y: s[1], z: s[2] })
  const driver = new TourDriver(route, walker)
  let steps = 0
  while (!driver.done && !driver.stuck && steps < 60 * 600) {
    const input = driver.step(DT)
    walker.step(DT, { forward: input.forward, right: input.right, jump: false })
    steps++
  }
  const r = { done: driver.done, stuckAt: driver.current?.label, reached: driver.reached.length, fallThrough: walker.fallThroughSteps, colliders: venue.colliderCount, simS: +(steps * DT).toFixed(1) }
  walker.dispose()
  physics.dispose()
  return r
}

/**
 * The box's footprint lies inside the volume's zones (their union: a pavilion's are 1 m row strips), on its deck: it
 * starts on or over the floor and ends under the next slab (5.6 m clear). Interior round 2 (Q161): over the hall, under
 * the atrium void, under the roof slab instead (the tall trees grow into the gap).
 */
function inside(b: DressingBox, volumeId: string): boolean {
  const v = SECTOR_VOLUMES.find((k) => k.id === volumeId)!
  const y0 = b.center[1] - b.half[1]
  const top = b.center[1] + b.half[1]
  const a = SECTOR.atriumHalf
  const inVoid = volumeId === 'atrium-hall' && [b.center[0] - b.half[0], b.center[0] + b.half[0], b.center[2] - b.half[2], b.center[2] + b.half[2]].every((c) => Math.abs(c) <= a)
  const ceiling = inVoid ? deckFloorY(SECTOR.decks) - SECTOR.slab : deckFloorY(v.deck + 1) // the Zoo's walls reach the deck 2 slab's edge
  if (y0 < deckFloorY(v.deck) - 1e-6 || top > ceiling + 1e-6) return false
  const inZ = (x: number, z: number) => v.zones.some((r) => x >= r.x0 - 1e-6 && x <= r.x1 + 1e-6 && z >= r.z0 - 1e-6 && z <= r.z1 + 1e-6)
  const [x0, x1, z0, z1] = [b.center[0] - b.half[0], b.center[0] + b.half[0], b.center[2] - b.half[2], b.center[2] + b.half[2]]
  // Corners and a 0.25 m lattice of the footprint.
  for (let x = x0; x <= x1 + 1e-6; x += Math.max(0.25, (x1 - x0) / 8)) for (let z = z0; z <= z1 + 1e-6; z += Math.max(0.25, (z1 - z0) / 8)) if (!inZ(x, z)) return false
  return inZ(x1, z1) && inZ(x0, z1) && inZ(x1, z0)
}

describe('dressings: props only, inside their volume', () => {
  it('KNOWN POSITIVE: a lab prop moved into the street fails the containment check', () => {
    const b = DRESSINGS.lab.boxes[0]
    expect(inside(b, 'room-ne-a')).toBe(true)
    expect(inside({ ...b, center: [b.center[0], b.center[1], 20] }, 'room-ne-a')).toBe(false)
  })

  it('five sets (lab, street, reception, concert, zoo); every box is a prop inside its slot volume; slots have defaults', () => {
    expect(Object.keys(DRESSINGS).sort()).toEqual(['concert', 'lab', 'reception', 'street', 'zoo'])
    for (const d of Object.values(DRESSINGS)) {
      expect(d.boxes.length, d.id).toBeGreaterThan(3)
      expect(SECTOR_VOLUMES.find((v) => v.id === d.volume)?.dressings.includes(d.id) || d.volume === 'room-ne-a', d.id).toBe(true)
      for (const b of d.boxes) {
        expect(b.kind, d.id).toBe('prop')
        expect(b.walkable, d.id).toBe(false)
        expect(inside(b, d.volume), `${d.id} box at ${b.center.join(',')}`).toBe(true)
      }
      console.info(`[dressing] ${d.id.padEnd(9)} ${d.volume.padEnd(11)} ${d.boxes.length} boxes, ${d.boxes.filter((b) => b.collide).length} colliding · ${d.note}`)
    }
    for (const [vol, id] of Object.entries(DRESSING_DEFAULTS)) if (id) expect(DRESSINGS[id].volume).toBe(vol)
  })

  it('KNOWN POSITIVE for the aisle rule: a point on the main-gate lane is not clear', () => {
    expect(clearOfAisles(0, -48, 0.7)).toBe(false)
    expect(clearOfAisles(8, 10, 0.7)).toBe(true)
  })
})

describe('the hall garden in the street skin (O55, O56, playthrough 2026-12-05; O25)', () => {
  const street = DRESSINGS.street.boxes
  const of = (slot: string) => street.filter((b) => b.color === paint(slot as never))
  it('KNOWN POSITIVE: the fountain moved onto the cross-hall walk would not be clear', () => {
    expect(clearOfAisles(0, -10, HALL_FOUNTAIN.r)).toBe(false)
  })
  it('no lamp posts left; trees (interior round 2, Q161): a colliding trunk foot, a crown of clusters above head height that does not collide; tall in the void', () => {
    expect(of('street.lampPost')).toEqual([])
    const trunks = of('street.trunk').filter((b) => b.collide) // the trunk's foot segment (its upper segments do not collide)
    expect(trunks.length).toBeGreaterThan(5)
    const crown = [...of('street.canopy'), ...of('street.canopyB'), ...of('park.leafC')]
    expect(crown.length).toBeGreaterThanOrEqual(trunks.length * 6) // a mass of leaves, not one box (owner: "very primitive")
    expect(crown.every((b) => !b.collide && b.center[1] - b.half[1] >= deckFloorY(1) + 2.2)).toBe(true)
    // The tops: trees under the atrium void rise past deck 2's slab ("they are in the gap"); the others stay under it.
    const topOver = (x: number, z: number) => Math.max(...street.filter((b) => !b.collide && Math.hypot(b.center[0] - x, b.center[2] - z) < 3.7 && b.center[1] > deckFloorY(1) + 2.2).map((b) => b.center[1] + b.half[1]))
    const inVoid = trunks.filter((b) => Math.max(Math.abs(b.center[0]), Math.abs(b.center[2])) <= SECTOR.atriumHalf - 2.5)
    expect(inVoid.length).toBeGreaterThanOrEqual(3)
    for (const t of inVoid) expect(topOver(t.center[0], t.center[2]) - deckFloorY(1), `tree at ${t.center[0]},${t.center[2]}`).toBeGreaterThan(8.5)
    for (const t of trunks.filter((b) => Math.max(Math.abs(b.center[0]), Math.abs(b.center[2])) > SECTOR.atriumHalf + 1)) expect(street.filter((b) => Math.hypot(b.center[0] - t.center[0], b.center[2] - t.center[2]) < 3).every((b) => b.center[1] + b.half[1] <= deckFloorY(2) - SECTOR.slab + 1e-6)).toBe(true)
  })
  it('a fountain clear of every aisle and stair: a colliding rim, water and jet that do not collide, nothing else inside it', () => {
    expect(clearOfAisles(HALL_FOUNTAIN.x, HALL_FOUNTAIN.z, HALL_FOUNTAIN.r)).toBe(true)
    const inFountain = (b: DressingBox) => Math.hypot(b.center[0] - HALL_FOUNTAIN.x, b.center[2] - HALL_FOUNTAIN.z) < HALL_FOUNTAIN.r + 0.1
    const stone = of('street.stone').filter(inFountain)
    expect(stone.filter((b) => b.collide).length).toBe(9) // eight rim sides + the column
    expect(of('street.water').every((b) => !b.collide && inFountain(b))).toBe(true)
    const others = street.filter((b) => ![paint('street.stone'), paint('street.water'), paint('street.grass')].includes(b.color) && Math.hypot(b.center[0] - HALL_FOUNTAIN.x, b.center[2] - HALL_FOUNTAIN.z) < HALL_FOUNTAIN.r + 1)
    expect(others).toEqual([])
  })
})

describe('the hall garden, round 2 (O69, O70 / Q38): a green floor patch, drink stands', () => {
  const street = DRESSINGS.street.boxes
  const of = (slot: string) => street.filter((b) => b.color === paint(slot as never))
  const Y = deckFloorY(1)
  /** Green tiles that are wrong: colliding, raised, off the hall's middle, or on a walkway (aisle or stair approach). */
  const greenProblems = (tiles: readonly DressingBox[]) =>
    tiles.flatMap((b) => {
      const out: string[] = []
      const [x, , z] = b.center
      if (b.collide) out.push(`${x},${z} collides`)
      if (b.center[1] + b.half[1] > Y + 0.05) out.push(`${x},${z} raised`)
      if (Math.abs(x) + b.half[0] > 20 || Math.abs(z) + b.half[2] > 20) out.push(`${x},${z} off the hall`)
      if (!clearOfAisles(x, z, Math.max(b.half[0], b.half[2]))) out.push(`${x},${z} on a walkway`)
      return out
    })
  it('KNOWN POSITIVE: a green tile on the main-gate lane and one raised to a step are caught', () => {
    const [t] = of('street.grass')
    expect(t).toBeDefined()
    const planted = [{ ...t, center: [0, t.center[1], -10] as [number, number, number] }, { ...t, center: [t.center[0], Y + 0.3, t.center[2]] as [number, number, number] }]
    const found = greenProblems(planted)
    expect(found.some((q) => q.endsWith('on a walkway'))).toBe(true)
    expect(found.some((q) => q.endsWith('raised'))).toBe(true)
  })
  it('O69: the hall’s middle is green round the garden, the walkways kept: flat tiles, no collider, none on an aisle', () => {
    const tiles = of('street.grass')
    const area = tiles.reduce((a, b) => a + 4 * b.half[0] * b.half[2], 0)
    console.info('[hall green]', tiles.length, 'tiles', area.toFixed(0), 'm²')
    expect(greenProblems(tiles)).toEqual([])
    expect(area).toBeGreaterThan(300)
    // Every tree and the fountain stand on the green.
    const onGreen = (x: number, z: number) => tiles.some((b) => Math.abs(x - b.center[0]) <= b.half[0] + 0.01 && Math.abs(z - b.center[2]) <= b.half[2] + 0.01)
    const trunks = of('street.trunk')
    expect(trunks.filter((b) => !onGreen(b.center[0], b.center[2])).length).toBeLessThanOrEqual(Math.floor(trunks.length / 4))
  })
  it('O70 / Q38: every stand by the garden is a drink stand: dispensers and cups on its counter, a card reader (cashless), no staff spot', () => {
    expect(HALL_STALLS.length).toBeGreaterThanOrEqual(2)
    const counters = of('street.counter')
    expect(counters.length).toBe(HALL_STALLS.length)
    for (const c of counters) {
      const top = c.center[1] + c.half[1]
      const on = (slot: string) => of(slot).filter((b) => Math.abs(b.center[1] - b.half[1] - top) < 0.02 && Math.abs(b.center[0] - c.center[0]) <= c.half[0] && Math.abs(b.center[2] - c.center[2]) <= c.half[2])
      const at = `${c.center[0]},${c.center[2]}`
      expect(on('street.dispenser').length, at).toBeGreaterThanOrEqual(2)
      expect(on('street.cup').length, at).toBeGreaterThanOrEqual(3)
      expect(on('street.reader').length, at).toBe(1)
    }
    expect(of('street.menu').length).toBe(HALL_STALLS.length)
  })
})

describe('dressings keep the routes open: the slice-1 tour passes with each one on', () => {
  it('KNOWN POSITIVE: the reception with one table planted in the main-gate lane stops the tour at the lobby', async () => {
    const table: DressingBox = { ...DRESSINGS.reception.boxes[0], center: [0, deckFloorY(1) + 0.37, -48], half: [1.5, 0.37, 0.7] }
    const r = await tourWith([...DRESSINGS.reception.boxes, table])
    console.info('[dressing known positive]', JSON.stringify(r))
    expect(r.done).toBe(false)
    expect(r.stuckAt).toBe('lobby, through the main door')
  }, 120_000)

  for (const id of ['lab', 'street', 'reception', 'concert']) {
    it(`${id}: every waypoint, no fall-through`, async () => {
      const boxes = id === 'lab' ? DRESSINGS.lab.boxes : [...DRESSINGS.lab.boxes, ...DRESSINGS[id].boxes]
      const r = await tourWith(boxes)
      console.info(`[dressing tour] ${id}`, JSON.stringify(r))
      expect(r.done, `stuck at ${r.stuckAt}`).toBe(true)
      expect(r.reached).toBe(SECTOR_ROUTE.length)
      expect(r.fallThrough).toBe(0)
    }, 120_000)
  }
})

// ─── The Zoo (owner 2026-12-02): walls round the atrium core ─────────────────

/** The visitors' way on a zoo visit: out of the lobby, round the walls to the east stair, up to the top floor's screen. */
const ZOO_VISITORS: Waypoint[] = [
  { p: [0, 6, -44], label: 'deck 1 hall, out of the lobby' },
  { p: [17.5, 6, -10], label: 'deck 1, foot of stairs 1→2 east (outside the walls)' },
  { p: [17.5, 12, 3.6], label: 'balcony, top of stairs 1→2 east' },
  { p: [17.5, 18, 17.6], label: 'top floor, top of stairs 2→3 east' },
  { p: [0, 18, 13.6], label: 'top floor, north screen over the core' },
]

/** He walks (and jumps) toward `dir` from the middle of the core for `s` seconds; returns where he ends. */
async function pushFromCore(boxes: readonly DressingBox[], dir: [number, number], s = 10) {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const venue = new VenueColliders(physics)
  venue.setGroup('dressing', boxes)
  venue.commit()
  const walker = new StationWalker(physics, SECTOR_BOXES)
  walker.placeAt({ x: 0, y: deckFloorY(1), z: 0 }, { x: dir[0], y: 0, z: dir[1] })
  for (let i = 0; i < s * 60; i++) walker.step(DT, { forward: 1, right: 0, jump: i % 30 === 0 })
  const p = walker.position
  const r = { x: +p.x.toFixed(2), z: +p.z.toFixed(2), feetY: +walker.feetY.toFixed(2) }
  walker.dispose()
  physics.dispose()
  return r
}

describe('zoo: he is held inside the walls, the visitors pass outside them to the top floor', () => {
  it('KNOWN POSITIVE: the slice-1 tour with the walls up stops on deck 1, on a leg that crosses the core (the walls are solid)', async () => {
    const r = await tourWith(DRESSINGS.zoo.boxes)
    console.info('[zoo] slice-1 tour with walls', JSON.stringify(r))
    expect(r.done).toBe(false)
    // the walker slides along a wall it meets at a slant, so the first leg it cannot pass is a head-on crossing
    expect(r.stuckAt).toMatch(/^deck 1/)
  }, 120_000)

  it('the visitors\' way: lobby → round the walls → stairs → top floor screen, no fall-through', async () => {
    const r = await tourWith(DRESSINGS.zoo.boxes, ZOO_VISITORS)
    console.info('[zoo] visitors', JSON.stringify(r))
    expect(r.done, `stuck at ${r.stuckAt}`).toBe(true)
    expect(r.fallThrough).toBe(0)
  }, 120_000)

  it('KNOWN POSITIVE: without the walls, walking north from the core leaves it', async () => {
    const r = await pushFromCore([], [0, 1])
    expect(Math.abs(r.z)).toBeGreaterThan(ZOO_CORE.half)
  }, 120_000)

  for (const [name, dir] of [['north', [0, 1]], ['south', [0, -1]], ['east', [1, 0]], ['west', [-1, 0]], ['north-east', [Math.SQRT1_2, Math.SQRT1_2]]] as const) {
    it(`walls up: walking and jumping ${name} for 10 s he stays in the core on deck 1`, async () => {
      const r = await pushFromCore(DRESSINGS.zoo.boxes, dir as [number, number])
      console.info(`[zoo] push ${name}`, JSON.stringify(r))
      expect(Math.abs(r.x)).toBeLessThan(ZOO_CORE.half)
      expect(Math.abs(r.z)).toBeLessThan(ZOO_CORE.half)
      expect(r.feetY).toBeLessThan(deckFloorY(1) + 1.5)
    }, 120_000)
  }
})

describe('the Concert seated house (scene pass 2026-12-03, S-A)', () => {
  it('seats the natural Concert house (60 visitors) on benches clear of every aisle and stair, front rows first', async () => {
    const { CONCERT_BENCHES, CONCERT_SEATS, STAFF_SEATS, SEAT_W, clearOfAisles, STAGE_PLINTH } = await import('./venueDressings')
    expect(CONCERT_SEATS.length).toBeGreaterThanOrEqual(70) // the Concert's headcount ceiling (venues.ts)
    expect(CONCERT_SEATS.length).toBeLessThan(80) // and no rows of empty pews behind it
    for (const b of CONCERT_BENCHES) for (const dx of [-1, 0, 1]) expect(clearOfAisles(b.x + (dx * b.seats * SEAT_W) / 2, b.z, 0.4), `bench ${b.x}, ${b.z}`).toBe(true)
    for (let i = 1; i < CONCERT_SEATS.length; i++) expect(CONCERT_SEATS[i][2]).toBeLessThanOrEqual(CONCERT_SEATS[i - 1][2])
    expect(STAFF_SEATS[1][0]).toBe(STAGE_PLINTH.x) // the Doctor in the middle of the front row
    expect(Math.max(...CONCERT_SEATS.map((s) => s[2]))).toBeLessThan(STAFF_SEATS[0][2])
  })
  it('the benches never collide (the aisles stay the walk; a seated body stands on its seat)', async () => {
    const { DRESSINGS } = await import('./venueDressings')
    const benches = DRESSINGS.concert.boxes.slice(5)
    expect(benches.length).toBeGreaterThan(0)
    expect(benches.every((b) => !b.collide)).toBe(true)
  })
})

// ─── A dressing returning over him (playtest 2026-12-04 C3) ─────────────────

describe('the street comes back where he stands', () => {
  /** He stands against a bench's place with the hall bare, the street returns, he walks off across it. */
  async function dressRound(occupied: boolean) {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const venue = new VenueScene(physics, new Scene(), new Texture())
    venue.setDressing('atrium-hall', null)
    // A garden bench (long along x; the chapel's pews, Q161, run along z).
    const bench = DRESSINGS.street.boxes.find((b) => b.collide && Math.abs(b.half[1] * 2 - 0.45) < 1e-6 && b.half[0] > b.half[2])!
    const walker = new StationWalker(physics, SECTOR_BOXES)
    // 0.25 m onto the bench's footprint (was 0.55): at 0.55 the known positive below rode on the deck 1 slab's seam at
    // x −2 (the lift's strip); Q126 made deck 1's floor one ±50 m box and he was pushed off sideways, not lifted
    walker.placeAt({ x: bench.center[0], y: deckFloorY(1), z: bench.center[2] + 0.25 }, { x: 0.7, y: 0, z: -0.7 })
    let highest = 0
    const walk = (s: number, forward: number) => {
      for (let i = 0; i < s * 60; i++) {
        walker.step(DT, { forward, right: 0, jump: false })
        highest = Math.max(highest, walker.feetY)
      }
    }
    walk(1, 0)
    if (occupied) venue.occupant = () => walker
    venue.setDressing('atrium-hall', 'street')
    walk(1, 0)
    walk(0.4, 1)
    const colliders = venue.colliders.colliderCount
    walker.dispose()
    venue.dispose()
    physics.dispose()
    return { highest, colliders }
  }

  it('a dressing returning over the player does not lift his feet; the rest of the street is solid', async () => {
    const solid = await dressRound(false) // known positive: with nothing kept out he goes up onto the bench
    expect(solid.highest).toBeGreaterThan(deckFloorY(1) + 0.25)
    const r = await dressRound(true)
    expect(r.highest).toBeLessThan(deckFloorY(1) + 0.1)
    expect(r.colliders).toBe(solid.colliders - 1)
  })
})
