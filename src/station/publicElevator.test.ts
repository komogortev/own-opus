/**
 * The public elevator (interior round 2, Q160): it carries him between decks 1–3; its doors keep him out of the shaft
 * where the car is not; deck 3 only while its gates are open; the NPC grid never walks into the shaft. Headless: Rapier
 * in node, the scene's walker. Known positives first: without the carry he stays behind; without the shaft's boxes the
 * grid would open cells inside it.
 */
import { describe, expect, it } from 'vitest'
import { StationPhysics } from './StationPhysics'
import { StationWalker } from './StationWalker'
import { SECTOR_BOXES, deckFloorY, probeGround, slabHoles } from './sectorLayout'
import { NavGrid } from './npc/navGrid'
import { SECTOR_VOLUMES } from './venues'
import { ELEVATOR, ELEVATOR_CAR, ELEVATOR_CHOICE, ELEVATOR_FRONT, ELEVATOR_HOLE, PublicElevator } from './publicElevator'

const DT = 1 / 60
const carMid = { x: (ELEVATOR_CAR.x0 + ELEVATOR_CAR.x1) / 2, z: (ELEVATOR_CAR.z0 + ELEVATOR_CAR.z1) / 2 }

async function rig(serves?: (d: number) => boolean) {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const lift = new PublicElevator(physics.world, serves ? { serves } : {})
  const w = new StationWalker(physics, SECTOR_BOXES)
  const run = (s: number, input = { forward: 0, right: 0, jump: false }, carry = true) => {
    for (let i = 0; i < s * 60; i++) {
      if (carry) lift.step(DT, [w])
      w.step(DT, input)
    }
  }
  const done = () => (w.dispose(), lift.dispose(), physics.dispose())
  return { physics, lift, w, run, done }
}

describe('public elevator (Q160)', () => {
  it('KNOWN POSITIVE: with the car stepped but not handed him, he is left on deck 1 when it goes up', async () => {
    const r = await rig()
    r.w.placeAt({ x: carMid.x, y: deckFloorY(1), z: carMid.z })
    r.run(0.5)
    r.lift.call(3)
    for (let i = 0; i < 20 * 60; i++) {
      r.lift.step(DT, []) // the car moves, nobody is carried
      r.w.step(DT, { forward: 0, right: 0, jump: false })
    }
    expect(r.lift.carY).toBe(deckFloorY(3))
    expect(r.w.feetY).toBeLessThan(deckFloorY(1) + 0.5) // he fell back to deck 1's floor under the car's place
    r.done()
  })

  it('calls, rides 1 → 3 → 2 → 1 with him on board, arrives level with each floor and the doors open there', async () => {
    const r = await rig()
    r.w.placeAt({ x: ELEVATOR_FRONT.x, y: deckFloorY(1), z: ELEVATOR_FRONT.z }, { x: 0, y: 0, z: -1 })
    r.run(0.3)
    expect(r.lift.phase).toBe('idle')
    expect(r.lift.call(1)).toBe(true) // the car is here: the doors open
    r.run(1.5)
    expect(r.lift.isOpenAt(1)).toBe(true)
    r.w.placeAt({ x: carMid.x, y: deckFloorY(1), z: carMid.z })
    for (const d of [3, 2, 1]) {
      expect(r.lift.answer(`${ELEVATOR_CHOICE}${r.lift.destinations().join(',')}`, r.lift.destinations().indexOf(d))).toBe(true)
      let worst = 0
      for (let i = 0; i < 20 * 60 && !(r.lift.isOpenAt(d) && r.lift.door === 1); i++) {
        r.run(DT)
        if (r.lift.phase === 'moving') worst = Math.max(worst, Math.abs(r.w.feetY - r.lift.carY))
      }
      expect(r.lift.isOpenAt(d), `open at ${d}`).toBe(true)
      expect(Math.abs(r.w.feetY - deckFloorY(d)), `feet at deck ${d}`).toBeLessThan(0.1)
      expect(worst, `riding to ${d}`).toBeLessThan(0.3)
      expect(r.lift.onCar(r.w.position.x, r.w.feetY, r.w.position.z)).toBe(true)
    }
    expect(r.lift.trips).toBe(3)
    r.done()
  })

  it('walks out at deck 2 onto the floor; the doors close behind him and idle shut', async () => {
    const r = await rig()
    r.w.placeAt({ x: carMid.x, y: deckFloorY(1), z: carMid.z }, { x: 0, y: 0, z: 1 })
    r.lift.call(2)
    r.run(8)
    expect(r.lift.isOpenAt(2)).toBe(true)
    r.run(2.5, { forward: 1, right: 0, jump: false }) // north, out of the door
    expect(r.w.position.z).toBeGreaterThan(ELEVATOR.z1 + 0.5)
    expect(Math.abs(r.w.feetY - deckFloorY(2))).toBeLessThan(0.1)
    r.run(10)
    expect(r.lift.phase).toBe('idle')
    expect(r.lift.doorSolid(2)).toBe(true)
    r.done()
  })

  it('a shut door keeps him out of the shaft: walking into deck 2’s door while the car is on deck 1 he stays on deck 2', async () => {
    const r = await rig()
    expect(r.lift.doorSolid(2)).toBe(true)
    r.w.placeAt({ x: ELEVATOR_FRONT.x, y: deckFloorY(2), z: ELEVATOR_FRONT.z }, { x: 0, y: 0, z: -1 })
    r.run(3, { forward: 1, right: 0, jump: false })
    expect(r.w.position.z).toBeGreaterThan(ELEVATOR.z1 - 0.2)
    expect(Math.abs(r.w.feetY - deckFloorY(2))).toBeLessThan(0.1)
    r.done()
  })

  it('deck 3 only while it is served (its gates open): no call there, and it is not offered as a floor', async () => {
    let open = false
    const r = await rig((d) => d !== 3 || open)
    expect(r.lift.call(3)).toBe(false)
    expect(r.lift.destinations()).toEqual([2])
    expect(r.lift.floorQuestion().options.map((o) => o.text)).toEqual(['Deck 2, the quarters', 'Stay'])
    open = true
    expect(r.lift.destinations()).toEqual([2, 3])
    expect(r.lift.call(3)).toBe(true)
    r.done()
  })

  it('the NPC grid: no open cell inside the shaft on decks 1–3, the cell at its door open; KNOWN POSITIVE: deck 1 has floor in the shaft’s middle', () => {
    const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
    const cellOpen = (deck: number, x: number, z: number) => {
      const g = nav.decks[deck]
      const i = Math.floor((x - g.x0) / 1)
      const k = Math.floor((z - g.z0) / 1)
      return g.open[k * g.nx + i] === 1
    }
    for (const d of ELEVATOR.decks) {
      for (let x = ELEVATOR.x0 + 0.5; x < ELEVATOR.x1; x += 1) for (let z = ELEVATOR.z0 + 0.5; z < ELEVATOR.z1; z += 1) expect(cellOpen(d, x, z), `deck ${d} ${x},${z}`).toBe(false)
      expect(cellOpen(d, ELEVATOR_FRONT.x, ELEVATOR_FRONT.z + 0.8), `deck ${d} before the door`).toBe(true)
      if (d > 1) expect(slabHoles(d)).toContainEqual(ELEVATOR_HOLE)
    }
    // Known positive: deck 1 has floor under the shaft (no slab hole there) and the walls leave its middle clear of their
    // inflation, so only the grid's own exclusion closes it (found when this test first ran without it: open cells).
    expect(probeGround(SECTOR_BOXES, carMid.x, deckFloorY(1), carMid.z).ground).toBe(deckFloorY(1))
    expect(Math.min(carMid.x - ELEVATOR.x0, carMid.z - ELEVATOR.z0)).toBeGreaterThan(nav.opts.inflate + 0.5)
  })
})
