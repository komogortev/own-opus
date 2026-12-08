/**
 * Sliding doors on every pavilion doorway (owner order O40, 2026-12-04: "We need proper sliding doors for all
 * premises"). Headless: Rapier in node, the same layout, walkers and crowd the scene uses. Every runtime check runs its
 * known positive FIRST: a door that must open for an NPC route (and, planted shut, must stop that NPC), and a door that
 * must stay shut (office 3) whoever walks up to it.
 */
import { describe, expect, it } from 'vitest'
import { PAVILIONS, doorOf, inRoom } from './pavilions'
import { DOORS, buildDoors, doorFloorY, mayEnter } from './doors'
import { WALK_BOXES } from './passages'
import { SlidingDoors } from './SlidingDoors'
import { StationPhysics } from './StationPhysics'
import { StationWalker } from './StationWalker'
import { TourDriver } from './tour'
import { SECTOR_BOXES, boxPlanDistance, deckFloorY, probeGround } from './sectorLayout'
import { StationCrowd } from './npc/crowd'

const DT = 1 / 60
const pav = (id: string) => PAVILIONS.find((p) => p.id === id)!

/** A point `d` m out of pavilion `id`'s street door, on its deck. */
function outside(id: string, d: number): [number, number, number] {
  const p = pav(id)
  const s = doorOf(p)!
  const L = Math.hypot(...s.out)
  return [s.x + (s.out[0] / L) * d, deckFloorY(p.deck), s.z + (s.out[1] / L) * d]
}

describe('door data: one door per street door and per inner door', () => {
  it('89 doors: 37 street (one the main gate) + 9 inner + 43 technical (the underdeck, O98; the passages’ dock door, cross door and 4 hall doors, 2026-12-07; 4 hull gates and 32 ring joint doors, 2026-12-08); office 3 locked, every other door open to all', () => {
    expect(DOORS.filter((d) => d.kind === 'street' || d.kind === 'main')).toHaveLength(37)
    expect(DOORS.filter((d) => d.kind === 'technical').map((d) => d.id)).toEqual(['underdeck', 'dock', 'cross', 'hall-1', 'hall-2', 'hall-3', 'hall-4', 'gate-1', 'gate-2', 'gate-3', 'gate-4', ...Array.from({ length: 32 }, (_, k) => `ring-${k}`)])
    expect(DOORS.filter((d) => d.kind === 'main').map((d) => d.id)).toEqual(['rec'])
    expect(DOORS.filter((d) => d.kind === 'inner')).toHaveLength(9)
    // O61/O64/O65 (2026-12-05): the minibar has its own street door (no longer the reception's inner door), the moved
    // cinema keeps its street door and lost the bar's inner door, the arcade has none (removed).
    expect(DOORS.filter((d) => ['mini', 'cine'].includes(d.id)).map((d) => d.kind)).toEqual(['street', 'street'])
    expect(DOORS.filter((d) => d.pavilions.some((id) => id === 'arc') || d.id === 'rec|mini')).toEqual([])
    // O81 (round 2): the bar joins the cinema again, an inner door between them; O82: the café is a deck 2 canteen.
    expect(DOORS.filter((d) => d.kind === 'inner' && d.pavilions.includes('bar') && d.pavilions.includes('cine'))).toHaveLength(1)
    expect(DOORS.find((d) => d.id === 'cafe')).toMatchObject({ kind: 'street', deck: 2 })
    expect(DOORS.filter((d) => d.rule === 'locked').map((d) => d.id)).toEqual(['off3'])
    expect(DOORS.filter((d) => d.rule !== 'all' && d.rule !== 'locked')).toEqual([])
    expect(new Set(DOORS.map((d) => d.id)).size).toBe(DOORS.length)
  })

  it('the gated street doors carry their gate id (lab, infirmary, the main gate)', () => {
    const gated = Object.fromEntries(DOORS.filter((d) => d.gate).map((d) => [d.id, d.gate]))
    expect(gated).toEqual({ lab: 'lab-door-a', inf: 'lab-door-b', rec: 'main-gate' })
  })

  it('KNOWN POSITIVE: a door centre moved 1.5 m along its wall lands on a wall panel', () => {
    const d = DOORS.find((q) => q.id === 'lib')!
    const x = d.x + d.t[0] * 1.5
    const z = d.z + d.t[1] * 1.5
    const walls = SECTOR_BOXES.filter((b) => b.pavilion === 'lib')
    expect(Math.min(...walls.map((b) => boxPlanDistance(b, x, z)))).toBeLessThan(0.15)
  })

  it('every door sits in its wall gap: no panel of either pavilion within 0.9 m of its centre', () => {
    const bad: string[] = []
    for (const d of DOORS) {
      const walls = SECTOR_BOXES.filter((b) => b.pavilion && d.pavilions.includes(b.pavilion) && Math.abs(b.center[1] - b.half[1] - deckFloorY(d.deck)) < 0.05)
      const near = Math.min(...walls.map((b) => boxPlanDistance(b, d.x, d.z)))
      if (near < 0.9) bad.push(`${d.id}: ${near.toFixed(2)}`)
    }
    expect(bad).toEqual([])
  })

  it('access is data: a rule per door; a rules override relocks a door; a closed gate admits only keyholders', () => {
    const lib = buildDoors(PAVILIONS, { lib: 'locked' }).find((d) => d.id === 'lib')!
    expect(lib.rule).toBe('locked')
    const lab = DOORS.find((d) => d.id === 'lab')!
    const open = () => false
    const shut = (id: string) => id === 'lab-door-a'
    expect(mayEnter(lab, { keys: false }, open)).toBe(true)
    expect(mayEnter(lab, { keys: false }, shut)).toBe(false)
    expect(mayEnter(lab, { keys: true }, shut)).toBe(true)
    expect(mayEnter(DOORS.find((d) => d.id === 'off3')!, { keys: true }, open)).toBe(false)
  })

  it('unlocking office 3 by a rule is refused (its fixed leaf is static until the key-card slice)', () => {
    expect(() => buildDoors(PAVILIONS, { off3: 'all' })).toThrow(/key-card/)
  })

  it('a shut leaf stops the chase camera only without passDoors; sight passes it like glass', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const crowd = new StationCrowd(physics)
    const d = crowd.doors.get('lib')!.spec
    const y = deckFloorY(d.deck) + 1.6
    const from = { x: d.x + d.n[0] * 2, y, z: d.z + d.n[1] * 2 }
    const dir = { x: -d.n[0], y: 0, z: -d.n[1] }
    expect(physics.castDistance(from, dir, 4)).toBeLessThan(2.1) // KNOWN POSITIVE: the plain cast hits the shut leaf
    expect(physics.castDistance(from, dir, 4, undefined, false, true)).toBeGreaterThan(2.1)
    expect(physics.castDistance(from, dir, 4, undefined, true)).toBeGreaterThan(2.1)
    crowd.dispose()
    physics.dispose()
  }, 30_000)

  it('the key-card light mount (plan §7, O19): every street door with a nameplate has one, office 3 included', () => {
    const street = DOORS.filter((d) => d.kind !== 'inner')
    expect(street.find((d) => d.id === 'off3')!.light).not.toBeNull()
    for (const d of street) if (d.light) expect(Math.abs(d.light.y - deckFloorY(d.deck) - 2.79)).toBeLessThan(0.01)
  })
})

/** A resident spawned outside the library walks to its floor; returns where it ended and how far the door opened. */
async function residentToLibrary(rules: Record<string, 'locked'> = {}) {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const crowd = new StationCrowd(physics, { seed: 3, doors: { rules } })
  const npc = crowd.spawn('resident', outside('lib', 5), [{ volume: 'library', zone: ['floor'], dwell: [60, 60] }])
  const door = crowd.doors.get('lib')!
  const shutAtStart = door.open
  let maxOpen = 0
  let t = 0
  for (; t < 45 && npc.state !== 'dwell' && npc.state !== 'lost'; t += DT) {
    crowd.step(DT)
    maxOpen = Math.max(maxOpen, door.open)
  }
  const f = npc.feet
  const r = { state: npc.state, t: +t.toFixed(1), inside: inRoom(pav('lib'), f[0], f[2]), shutAtStart, maxOpen }
  crowd.dispose()
  physics.dispose()
  return r
}

describe('a door opens for an NPC whose route passes it', () => {
  it('KNOWN POSITIVE: the library door planted locked stops the resident outside', async () => {
    const r = await residentToLibrary({ lib: 'locked' })
    console.info('[doors: library locked]', JSON.stringify(r))
    expect(r.inside).toBe(false)
    expect(r.maxOpen).toBe(0)
  }, 60_000)

  it('the library door, shut at the start, opens for the resident, who reaches its floor', async () => {
    const r = await residentToLibrary()
    console.info('[doors: library]', JSON.stringify(r))
    expect(r.shutAtStart).toBe(0)
    expect(r.maxOpen).toBe(1)
    expect(r.state).toBe('dwell')
    expect(r.inside).toBe(true)
  }, 60_000)
})

describe('a locked door stays shut (office 3)', () => {
  it('the player walking into office 3’s door and a keyholder standing at it: the door never opens, nobody enters', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const crowd = new StationCrowd(physics, { seed: 5 })
    const w = new StationWalker(physics, SECTOR_BOXES)
    w.walkSpeed = 1.5
    const start = outside('off3', 4)
    w.placeAt({ x: start[0], y: start[1], z: start[2] }, { x: 0, y: 0, z: -1 })
    const npc = crowd.spawn('staff', outside('off3', 1.2), [{ volume: 'street-d2', zone: ['floor'], dwell: [60, 60] }])
    npc.loop = false
    const off3 = pav('off3')
    const driver = new TourDriver([{ p: [off3.x, start[1], off3.z], label: 'office 3' }], w, { reach: 0.3, arriveSpeed: 1, runBoost: 1, stuckS: 60 })
    const door = crowd.doors.get('off3')!
    let maxOpen = 0
    let entered = false
    let minDoorDist = Infinity
    for (let t = 0; t < 12; t += DT) {
      crowd.step(DT, [w])
      w.step(DT, { forward: driver.step(DT).forward, right: 0, jump: false })
      maxOpen = Math.max(maxOpen, door.open)
      entered ||= inRoom(off3, w.position.x, w.position.z)
      minDoorDist = Math.min(minDoorDist, Math.hypot(w.position.x - door.spec.x, w.position.z - door.spec.z))
    }
    console.info('[doors: office 3]', JSON.stringify({ maxOpen, entered, minDoorDist: +minDoorDist.toFixed(2) }))
    expect(maxOpen).toBe(0)
    expect(entered).toBe(false)
    expect(minDoorDist).toBeLessThan(1) // he did walk up to it
    w.dispose()
    crowd.dispose()
    physics.dispose()
  }, 60_000)
})

describe('runtime: approach, gates, hold, close', () => {
  async function rig() {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const doors = new SlidingDoors(physics.world)
    const w = new StationWalker(physics, SECTOR_BOXES)
    return { physics, doors, w, done: () => (w.dispose(), doors.dispose(), physics.dispose()) }
  }
  const run = (doors: SlidingDoors, w: StationWalker, s: number) => {
    for (let t = 0; t < s; t += DT) doors.step(DT, [w])
  }

  it('the player 2 m out of the library door opens it; walked away 10 m, it shuts', async () => {
    const { doors, w, done } = await rig()
    const a = outside('lib', 2)
    w.placeAt({ x: a[0], y: a[1], z: a[2] }, { x: 0, y: 0, z: 1 })
    run(doors, w, 1.5)
    expect(doors.get('lib')!.open).toBe(1)
    const b = outside('lib', 10)
    w.placeAt({ x: b[0], y: b[1], z: b[2] }, { x: 0, y: 0, z: 1 })
    run(doors, w, 1.5)
    expect(doors.get('lib')!.open).toBe(0)
    done()
  }, 30_000)

  it('the lab door with its gate closed (Opening, lab only): shut for him; open for a keyholder', async () => {
    const { doors, w, done } = await rig()
    doors.gateClosed = (id) => id === 'lab-door-a'
    const a = outside('lab', 1.5)
    w.placeAt({ x: a[0], y: a[1], z: a[2] }, { x: 0, y: 0, z: 1 })
    run(doors, w, 1.5)
    expect(doors.get('lab')!.open).toBe(0)
    w.mover.holdsKeys = true
    run(doors, w, 1.5)
    expect(doors.get('lab')!.open).toBe(1)
    done()
  }, 30_000)

  it('never closes on a body: one standing in the doorway after its gate shuts holds the door open', async () => {
    const { doors, w, done } = await rig()
    const d = doors.get('lab')!.spec
    w.placeAt({ x: d.x, y: deckFloorY(d.deck), z: d.z }, { x: 0, y: 0, z: 1 })
    run(doors, w, 1.5)
    expect(doors.get('lab')!.open).toBe(1)
    doors.gateClosed = (id) => id === 'lab-door-a'
    run(doors, w, 2)
    expect(doors.get('lab')!.open).toBe(1)
    done()
  }, 30_000)

  it('the key-card light hook fires on a change of state with the door and its mount', async () => {
    const { doors, w, done } = await rig()
    const seen: string[] = []
    doors.onLight = (d, light) => seen.push(`${d.id}:${light}`)
    const a = outside('lib', 2)
    w.placeAt({ x: a[0], y: a[1], z: a[2] }, { x: 0, y: 0, z: 1 })
    run(doors, w, 1)
    expect(seen).toContain('lib:open')
    expect(seen.filter((s) => s.startsWith('off3:'))).toEqual(['off3:locked'])
    done()
  }, 30_000)
})

describe('every unlocked door lets a body through (the layout door walk, with the leaves in)', () => {
  /** A walker from 2 m out across each door to 1.5 m in, the doors stepping; returns the doors it failed to cross. */
  async function sweep(rules: Record<string, 'locked'> = {}) {
    const physics = await StationPhysics.create(WALK_BOXES)
    const doors = new SlidingDoors(physics.world, undefined, { rules })
    const w = new StationWalker(physics, WALK_BOXES)
    w.walkSpeed = 1.4
    const failed: string[] = []
    let crossed = 0
    for (const d of doors.doors) {
      const s = d.spec
      if (s.rule === 'locked') continue
      const y = doorFloorY(s)
      // stood on whatever floor is 2 m out (the cross door has its flight there, 2026-12-07)
      const sx = s.x + s.n[0] * 2
      const sz = s.z + s.n[1] * 2
      const y0 = probeGround(WALK_BOXES, sx, y + 2, sz, 0).ground ?? y
      w.placeAt({ x: sx, y: y0, z: sz }, { x: -s.n[0], y: 0, z: -s.n[1] })
      const driver = new TourDriver([{ p: [s.x - s.n[0] * 1.5, y, s.z - s.n[1] * 1.5], label: s.id }], w, { reach: 0.4, arriveSpeed: 1, runBoost: 1, stuckS: 3 })
      for (let t = 0; t < 8 && !driver.done && !driver.stuck; t += DT) {
        doors.step(DT, [w])
        w.step(DT, { forward: driver.step(DT).forward, right: 0, jump: false })
      }
      if (driver.done) crossed++
      else failed.push(s.id)
    }
    w.dispose()
    doors.dispose()
    physics.dispose()
    return { crossed, failed }
  }

  it('KNOWN POSITIVE: the café and one inner door planted locked are not crossed', async () => {
    const r = await sweep({ cafe: 'locked', 'obs|obsw': 'locked' })
    expect(r.failed).toEqual([])
    expect(r.crossed).toBe(86)
    // Locked doors are skipped by the sweep; walk them explicitly.
    const physics = await StationPhysics.create(WALK_BOXES)
    const doors = new SlidingDoors(physics.world, undefined, { rules: { cafe: 'locked', 'obs|obsw': 'locked' } })
    const w = new StationWalker(physics, WALK_BOXES)
    const stopped: string[] = []
    for (const id of ['cafe', 'obs|obsw']) {
      const s = doors.get(id)!.spec
      const y = doorFloorY(s)
      w.placeAt({ x: s.x + s.n[0] * 2, y, z: s.z + s.n[1] * 2 }, { x: -s.n[0], y: 0, z: -s.n[1] })
      const driver = new TourDriver([{ p: [s.x - s.n[0] * 1.5, y, s.z - s.n[1] * 1.5], label: id }], w, { reach: 0.4, arriveSpeed: 1, runBoost: 1, stuckS: 3 })
      for (let t = 0; t < 8 && !driver.done && !driver.stuck; t += DT) {
        doors.step(DT, [w])
        w.step(DT, { forward: driver.step(DT).forward, right: 0, jump: false })
      }
      if (!driver.done) stopped.push(id)
    }
    expect(stopped).toEqual(['cafe', 'obs|obsw'])
    w.dispose()
    doors.dispose()
    physics.dispose()
  }, 120_000)

  it('all 88 unlocked doors (36 street + 9 inner + the underdeck’s technical door + the passages’ dock door, cross door and 4 hall doors, 2026-12-07, and 4 hull gates and 32 ring joint doors, 2026-12-08) are crossed, the moved minibar, cinema, bar and canteen among them', async () => {
    const r = await sweep()
    console.info('[doors: sweep]', JSON.stringify(r))
    expect(r.failed).toEqual([])
    expect(r.crossed).toBe(88)
  }, 120_000)
})
