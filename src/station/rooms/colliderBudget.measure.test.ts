/**
 * Collider budget measure (docs/research/collider-budget-2026-12-05.md): what N room cuboids cost the station's Rapier
 * world and the crowd's nav grid, headless. Opt-in: `MEASURE_COLLIDERS=1 pnpm vitest run colliderBudget` (it takes
 * about a minute and its figures are machine dependent, so the normal suite skips it).
 *
 * The station world is never stepped (`StationPhysics`): the per-frame cost room cuboids can raise is
 * `updateSceneQueries()` (every step a door leaf or the lift moves), the KCC moves of every body and the camera's ray.
 * N > shipped is the shipped boxes plus jittered, shrunken copies in the same rooms (denser dressing, same places).
 */
import { Scene } from 'three'
import { describe, expect, it } from 'vitest'
import { EntityWorld, createPalette, type ColliderBox } from '@/entities'
import { PALETTE } from '@/render/palette'
import { StationPhysics } from '../StationPhysics'
import { SECTOR_BOXES, deckAt } from '../sectorLayout'
import { VenueColliders } from '../venueGates'
import { StationCrowd } from '../npc/crowd'
import { closePropCells } from '../stationProps'
import { rng } from '../npc/archetypes'
import { ROOM_DEFS, SKIN_DEFS } from './catalog'
import { outdoorPlacements, roomPlacements, skinPlacements, solveRooms } from './mount'
import { sizeCollider } from './solve'

const DT = 1 / 60
const RUN = !!process.env.MEASURE_COLLIDERS
const STEPS = Number(process.env.MEASURE_STEPS ?? 3600) // 60 s simulated

const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]
const f3 = (x: number) => +x.toFixed(3)
const stat = (a: number[]) => ({ med: f3(q(a, 0.5)), p95: f3(q(a, 0.95)), n: a.length })
const palette = () => createPalette({ slots: PALETTE })

/** The shipped room cuboids, by collider group (the same placements `mountRooms` builds). */
function shippedBoxes(): { group: string; def: string; box: ColliderBox }[] {
  const defs = [...ROOM_DEFS, ...SKIN_DEFS]
  const out: { group: string; def: string; box: ColliderBox }[] = []
  const placements = [...roomPlacements(solveRooms('base'), defs), ...skinPlacements('base'), ...outdoorPlacements('base', defs)]
  for (const pl of placements) {
    if (!pl.colliderGroup) continue
    const w = new EntityWorld({ scene: new Scene(), palette: palette(), defs, colliders: { setGroup() {}, commit() {} } })
    w.build([pl])
    for (const box of w.colliderBoxes()) out.push({ group: pl.colliderGroup, def: pl.def, box })
    w.dispose()
  }
  return out
}

/** `n` boxes: the shipped ones, then jittered copies (±0.6 m, 0.6× size) cycling through them. */
function boxesFor(shipped: readonly ColliderBox[], n: number): ColliderBox[] {
  const r = rng(11)
  const out = shipped.slice(0, n)
  for (let i = 0; out.length < n; i++) {
    const b = shipped[i % shipped.length]
    out.push({ ...b, center: [b.center[0] + (r() - 0.5) * 1.2, b.center[1], b.center[2] + (r() - 0.5) * 1.2], half: [b.half[0] * 0.6, b.half[1], b.half[2] * 0.6] })
  }
  return out
}

interface Run {
  n: number
  colliders: number
  addMs: number
  snapshotKB: number
  sceneQueries: ReturnType<typeof stat>
  crowdStep: ReturnType<typeof stat>
  kccPerStep: ReturnType<typeof stat>
  rays70: ReturnType<typeof stat>
  navBlockMs: ReturnType<typeof stat>
  navClosedCells: number
  pathMs: ReturnType<typeof stat>
  unreachable: number
  lost: number
  fell: number
  rebuildStepShare: number
  rebuildsPerStep: number
}

async function measure(boxes: readonly ColliderBox[], steps = STEPS): Promise<Run> {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const base = physics.colliderCount
  const venue = new VenueColliders(physics)
  const t0 = performance.now()
  venue.setGroup('room:measure', boxes as never)
  venue.commit()
  const addMs = performance.now() - t0
  expect(physics.colliderCount - base).toBe(boxes.length) // rows exercised: every box is a collider
  const crowd = new StationCrowd(physics, { seed: 5 })
  const colliders = physics.colliderCount // + door leaves and the lift
  // Nav: the rooms' block group, as StationLayer does (closePropCells, key 'rooms').
  const port = { colliderBoxes: () => boxes as ColliderBox[] }
  const navMs: number[] = []
  for (let i = 0; i < 30; i++) {
    const a = performance.now()
    closePropCells(crowd.nav, port, 'rooms')
    navMs.push(performance.now() - a)
  }
  const navClosedCells = crowd.nav.decks.reduce((s, g) => s + g.open.reduce((c, v) => c + (v ? 0 : 1), 0), 0)
  // Paths: 300 fixed random pairs per deck, through any volume.
  const pr = rng(3)
  const pathMs: number[] = []
  let unreachable = 0
  for (let d = 0; d < crowd.nav.decks.length; d++) {
    const g = crowd.nav.decks[d]
    const span = g.nx
    for (let i = 0; i < 300; i++) {
      const [ax, az, bx, bz] = [pr(), pr(), pr(), pr()].map((v) => g.x0 + v * span)
      const a = performance.now()
      const p = crowd.nav.path(d, ax, az, bx, bz, null)
      pathMs.push(performance.now() - a)
      if (!p) unreachable++
    }
  }
  // Scene queries alone.
  const sq: number[] = []
  for (let i = 0; i < 300; i++) {
    const a = performance.now()
    physics.world.updateSceneQueries()
    sq.push(performance.now() - a)
  }
  // The Concert peak: 70 NPCs, `steps` fixed steps after a 120-step warm-up.
  crowd.measureLoad(70)
  for (let i = 0; i < 120; i++) crowd.step(DT)
  // Count every scene-query rebuild the crowd's step makes (doors, lift).
  const world = physics.world
  const rebuild = world.updateSceneQueries.bind(world)
  let calls = 0
  world.updateSceneQueries = () => {
    calls++
    rebuild()
  }
  const ms: number[] = []
  let rebuildSteps = 0
  for (let i = 0; i < steps; i++) {
    const c = calls
    crowd.step(DT)
    ms.push(crowd.stepMs)
    if (calls !== c) rebuildSteps++
  }
  world.updateSceneQueries = rebuild
  const kcc: number[] = []
  for (let r = 0; r < 300; r++) {
    const a = performance.now()
    for (const p of crowd.pawns) p.walker.mover.move(p.walker.position, p.walker.velocity.clone().multiplyScalar(DT).setY(-0.01))
    kcc.push(performance.now() - a)
  }
  const rays: number[] = []
  const rr = rng(9)
  for (let r = 0; r < 300; r++) {
    const a = performance.now()
    for (const p of crowd.pawns) {
      const th = rr() * Math.PI * 2
      physics.castDistance({ x: p.walker.position.x, y: p.walker.position.y + 0.6, z: p.walker.position.z }, { x: Math.cos(th), y: 0, z: Math.sin(th) }, 8)
    }
    rays.push(performance.now() - a)
  }
  const snapshotKB = Math.round(physics.world.takeSnapshot().byteLength / 1024)
  const lost = crowd.pawns.filter((p) => p.state === 'lost').length
  const fell = crowd.pawns.reduce((s, p) => s + p.walker.fallThroughSteps, 0)
  crowd.dispose()
  physics.dispose()
  return {
    n: boxes.length,
    colliders,
    addMs: f3(addMs),
    snapshotKB,
    sceneQueries: stat(sq),
    crowdStep: stat(ms),
    kccPerStep: stat(kcc),
    rays70: stat(rays),
    navBlockMs: stat(navMs),
    navClosedCells,
    pathMs: stat(pathMs),
    unreachable,
    lost,
    fell,
    rebuildStepShare: f3(rebuildSteps / steps),
    rebuildsPerStep: f3(calls / steps),
  }
}

describe.runIf(RUN)('measure: room cuboids vs Rapier and the nav grid', () => {
  const shipped = shippedBoxes()
  const boxes = shipped.map((s) => s.box)

  it('census: the shipped room cuboids by group, def and deck', () => {
    const by = <K extends string>(key: (s: (typeof shipped)[number]) => K) =>
      Object.entries(shipped.reduce<Record<string, number>>((m, s) => ((m[key(s)] = (m[key(s)] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1])
    console.info('[census] total', shipped.length)
    console.info('[census] by deck', JSON.stringify(by((s) => `d${deckAt(s.box.center[1] - s.box.half[1])}`)))
    console.info('[census] by group', JSON.stringify(by((s) => s.group)))
    console.info('[census] by def', JSON.stringify(by((s) => s.def)))
    const defs = new Map([...ROOM_DEFS, ...SKIN_DEFS].map((d) => [d.def, d]))
    console.info('[census] by size rule', JSON.stringify(by((s) => sizeCollider(defs.get(s.def)!))))
    console.info('[census] JSON', JSON.stringify(shipped.map((s) => ({ g: s.group, d: s.def, c: s.box.center.map(f3), h: s.box.half.map(f3) }))))
    expect(shipped.length).toBe(400)
  })

  it('KNOWN POSITIVE: 10× the cuboids (4,000) costs measurably more than 0 in scene queries and nav blocking', async () => {
    const zero = await measure([], 600)
    const ten = await measure(boxesFor(boxes, 4000), 600)
    console.info('[known positive]', JSON.stringify({ zero, ten }))
    expect(ten.sceneQueries.med).toBeGreaterThan(zero.sceneQueries.med * 2)
    expect(ten.snapshotKB).toBeGreaterThan(zero.snapshotKB + 100)
    expect(ten.navClosedCells).toBeGreaterThan(zero.navClosedCells)
  }, 300_000)

  // MEASURE_ORDER=0,1600,0,1600 runs that order instead (interleaved, to separate machine noise from the cuboids).
  const order = process.env.MEASURE_ORDER?.split(',').map(Number)
  it('0 / 400 / 800 / 1600 room cuboids (two passes: ascending, then descending)', async () => {
    const ns = [0, 400, 800, 1600]
    const runs: Run[] = []
    await measure([], 300) // warm-up, discarded
    for (const n of order ?? [...ns, ...[...ns].reverse()]) {
      const r = await measure(boxesFor(boxes, n))
      runs.push(r)
      console.info('[run]', JSON.stringify(r))
    }
    expect(runs).toHaveLength(order?.length ?? 8)
  }, 900_000)
})
