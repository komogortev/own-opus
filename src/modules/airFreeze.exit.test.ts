/**
 * No steering in the air (owner 2026-12-14, flying the readouts dev server: "Once I jump and it is long until I land,
 * and I can keep walking during the flight, which should not affect my speed"; asked whether to freeze horizontal speed
 * in the air: "Yes, freeze it"). Before, `KccWalker.step` steered his velocity toward W/A/S/D at `accel` (25 m/s²) every
 * step, grounded or not: full air control, 6.2 s of it on the Moon. Airborne (the last step left him neither grounded
 * nor on the skin) his velocity across the ground keeps its take-off value; the keys act again once he lands. The
 * camera (his heading) still turns. Jumps and walking off a ledge alike (the same physics). `jumpSpeed` unchanged.
 *
 * Worlds: toy Earth's surface, the Moon's (toy), the station's floor (deck 1, its artificial 1 g).
 *
 * Gates:
 * - A jump with W held, W let go mid-air, or S pressed mid-air: his velocity across the ground at landing equals the
 *   take-off's within 1 % (in his own forward / right, which ride the sphere's turn).
 * - KNOWN POSITIVE (`airControl` on, the build before): letting go of W or pressing S mid-air changes it.
 * - A camera turn mid-air turns his heading, not his velocity (in the world, carried along his arc).
 * - Stepped off a ledge he keeps his velocity too; a riser on the stairs is not the air (`AIR_REACH_M`).
 * - Grounded he walks, runs and climbs the station's stairs as before: the same path with and without the freeze.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Quaternion, Vector3 } from 'three'
import { SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import type { KccWalker, WalkInput } from '@/player/KccWalker'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { loadHeightmaps } from '@/universe/heightmaps'
import { TOY } from '@/universe/profiles'
import type { PlanetSpec } from '@/universe/scale'
import { StationPhysics } from '@/station/StationPhysics'
import { StationWalker } from '@/station/StationWalker'
import { CONNECTIONS, SECTOR_BOXES, deckFloorY, type SectorBox } from '@/station/sectorLayout'

const DT = 1 / 60
const W: WalkInput = { forward: 1, right: 0, jump: false }
const S: WalkInput = { forward: -1, right: 0, jump: false }
const NONE: WalkInput = { forward: 0, right: 0, jump: false }

type Mid = 'release' | 'back' | 'turn'

interface World {
  walker: KccWalker
  step(input: WalkInput): Promise<void>
  dispose(): void
}

async function surfaceWorld(spec: PlanetSpec): Promise<World> {
  const service = new ManualTileBuildService()
  const s = await SurfaceLayer.create({ service, spec, haze: false })
  // a land site: ground ≥ 5 m above the sea (an airless body counts all ground)
  const d = s.desc
  let dir = new Vector3(0.3, 0.9, 0.2).normalize()
  for (let k = 0; k < 400; k++) {
    const t = k * 2.399963
    const y = 1 - (2 * (k + 0.5)) / 400
    const r = Math.sqrt(1 - y * y)
    const c = new Vector3(r * Math.cos(t), y, r * Math.sin(t))
    if (spec.airless || d.surfaceRadiusAt(c) - d.radius >= 5) {
      dir = c
      break
    }
  }
  const at = dir.clone().multiplyScalar(d.surfaceRadiusAt(dir))
  s.enter({ simTime: 0, camera: { position: [at.x, at.y, at.z], quaternion: [0, 0, 0, 1] } })
  s.walker.stopOnRelease = true // as the game's surface (owner 2026-12-05)
  const step = async (input: WalkInput) => {
    s.input.forward = input.forward
    s.input.right = input.right
    s.input.jump = input.jump
    s.input.boost = input.boost
    s.tick(DT)
    s.frame(DT)
    if (service.pending > 0) await service.flush()
  }
  for (let k = 0; k < 900 && !(s.groundReady && s.walker.grounded && k > 60); k++) await step(NONE)
  return { walker: s.walker, step, dispose: () => s.dispose() }
}

async function stationWorld(): Promise<World> {
  const ph = await StationPhysics.create(SECTOR_BOXES)
  const c = CONNECTIONS.find((k) => k.id === 'stairs 1→2 east')!
  const y = deckFloorY(c.deck)
  const w = new StationWalker(ph, SECTOR_BOXES)
  w.stopOnRelease = true
  // on deck 1, 6 m short of the flight, facing away from it (open floor ahead)
  w.placeAt({ x: (c.x0 + c.x1) / 2, y: y + 0.05, z: c.z0 - 6 }, new Vector3(0, 0, -1))
  const step = async (input: WalkInput) => w.step(DT, input)
  for (let k = 0; k < 60; k++) await step(NONE)
  return { walker: w, step, dispose: () => (w.dispose(), ph.dispose()) }
}

/** His velocity across the ground in his own forward / right. */
const local = (w: KccWalker) => {
  const right = new Vector3().crossVectors(w.heading, w.up).normalize()
  return { f: w.velocity.dot(w.heading), r: w.velocity.dot(right) }
}

/** W held 1 s (up to speed), jump, `mid` a third of the way up; until he lands. */
async function jump(world: World, mid: Mid, airControl: boolean) {
  const w = world.walker
  w.airControl = airControl
  for (let k = 0; k < 60; k++) await world.step(W)
  await world.step({ ...W, jump: true })
  const takeoff = local(w)
  const takeoffWorld = w.velocity.clone()
  const up0 = w.up.clone()
  const heading0 = w.heading.clone()
  let air = 0
  let midDone = false
  let input: WalkInput = W
  let last = takeoff
  let lastWorld = takeoffWorld
  const lastUp = w.up.clone()
  for (; air < 60 * 20; air++) {
    if (!midDone && air * DT >= (w.jumpSpeed / 9.81) * 0.3) {
      midDone = true
      if (mid === 'release') input = NONE
      if (mid === 'back') input = S
      if (mid === 'turn') w.turn(0.5)
    }
    await world.step(input)
    if (w.grounded) break
    last = local(w)
    lastWorld = w.velocity.clone()
    lastUp.copy(w.up)
  }
  const speed0 = Math.hypot(takeoff.f, takeoff.r)
  const off = Math.hypot(last.f - takeoff.f, last.r - takeoff.r) / speed0
  // in the world, carried along his arc (the sphere turns his ground under him: 5.8 % over the Moon's 32 m hop)
  const carried = takeoffWorld.clone().applyQuaternion(new Quaternion().setFromUnitVectors(up0, lastUp))
  const offWorld = lastWorld.distanceTo(carried) / speed0
  const turned = heading0.angleTo(w.heading)
  return { speed0, airS: air * DT, off, offWorld, turned, landed: w.grounded }
}

describe('no steering in the air', () => {
  beforeAll(loadHeightmaps)

  const earth = TOY.planets[0]!
  const moon = earth.moon!
  const worlds: [string, () => Promise<World>][] = [
    ['toy Earth', () => surfaceWorld(earth)],
    ['the Moon', () => surfaceWorld(moon)],
    ['station floor', () => stationWorld()],
  ]

  for (const [name, make] of worlds) {
    for (const mid of ['release', 'back'] as const) {
      it(`${name}: KNOWN POSITIVE: with air control (the build before), ${mid === 'release' ? 'W let go' : 'S pressed'} mid-air changes his speed`, async () => {
        const world = await make()
        const r = await jump(world, mid, true)
        world.dispose()
        console.info(`[air KP] ${name} ${mid}: take-off ${r.speed0.toFixed(2)} m/s, ${r.airS.toFixed(2)} s in the air, landing velocity off by ${(100 * r.off).toFixed(1)} %`)
        expect(r.landed).toBe(true)
        expect(r.off).toBeGreaterThan(0.1)
      }, 600_000)

      it(`${name}: ${mid === 'release' ? 'W let go' : 'S pressed'} mid-air, he lands at his take-off velocity (± 1 %)`, async () => {
        const world = await make()
        const r = await jump(world, mid, false)
        world.dispose()
        console.info(`[air] ${name} ${mid}: take-off ${r.speed0.toFixed(2)} m/s, ${r.airS.toFixed(2)} s in the air, landing velocity off by ${(100 * r.off).toFixed(3)} %`)
        expect(r.landed).toBe(true)
        expect(r.speed0).toBeGreaterThan(4)
        expect(r.off).toBeLessThan(0.01)
      }, 600_000)
    }

    it(`${name}: a camera turn mid-air turns his heading, not his velocity`, async () => {
      const world = await make()
      const r = await jump(world, 'turn', false)
      world.dispose()
      console.info(`[air turn] ${name}: heading turned ${((r.turned * 180) / Math.PI).toFixed(1)}°, velocity off by ${(100 * r.offWorld).toFixed(3)} % (world)`)
      expect(r.turned).toBeGreaterThan(0.45)
      expect(r.offWorld).toBeLessThan(0.01)
    }, 600_000)
  }

  for (const airControl of [true, false]) {
    it(`${airControl ? 'KNOWN POSITIVE: with air control, ' : ''}off a 2 m ledge with W let go as he leaves it, he ${airControl ? 'stops dead in the air' : 'lands at his velocity off the edge'}`, async () => {
      // a 2 m platform (z < 0) over a floor, as station boxes
      const boxes: SectorBox[] = [
        { kind: 'floor', center: [0, -0.5, 0], half: [20, 0.5, 20], collide: true, walkable: true },
        { kind: 'floor', center: [0, 1, -10], half: [20, 1, 10], collide: true, walkable: true },
      ]
      const ph = await StationPhysics.create(boxes)
      const w = new StationWalker(ph, boxes)
      w.stopOnRelease = true
      w.airControl = airControl
      w.placeAt({ x: 0, y: 2.05, z: -4 }, new Vector3(0, 0, 1))
      for (let k = 0; k < 30; k++) w.step(DT, NONE)
      let off = NaN
      let v0 = NaN
      let air = 0
      for (let k = 0; k < 600; k++) {
        const leaving = Number.isNaN(v0) && w.position.z > 0.6 // past the edge by more than his radius
        if (leaving) v0 = w.velocity.length()
        w.step(DT, Number.isNaN(v0) ? W : NONE)
        if (!Number.isNaN(v0)) {
          if (w.grounded && w.feetY < 0.5) break
          off = Math.abs(w.velocity.length() - v0) / v0
          air++
        }
      }
      console.info(`[air ledge] air control ${airControl}: off the edge at ${v0.toFixed(2)} m/s, ${(air * DT).toFixed(2)} s down, landing speed off by ${(100 * off).toFixed(2)} %`)
      w.dispose()
      ph.dispose()
      expect(air).toBeGreaterThan(20)
      if (airControl) expect(off).toBeGreaterThan(0.5)
      else expect(off).toBeLessThan(0.01)
    })
  }

  it('the stairs are not the air: walking and running up a flight, and sprinting down one, he is never in the air', async () => {
    const run = async (airControl: boolean) => {
      const ph = await StationPhysics.create(SECTOR_BOXES)
      const w = new StationWalker(ph, SECTOR_BOXES)
      w.stopOnRelease = true
      w.airControl = airControl
      const c = CONNECTIONS.find((k) => k.id === 'stairs 1→2 east')!
      w.placeAt({ x: (c.x0 + c.x1) / 2, y: deckFloorY(c.deck) + 0.05, z: c.z0 - 4 }, new Vector3(0, 0, 1))
      const path: number[] = []
      let air = 0
      let off = 0
      const go = (k: number, input: WalkInput) => {
        w.step(DT, input)
        path.push(w.position.x, w.position.y, w.position.z)
        if (w.inAir) air++
        if (!w.grounded) off++
        void k
      }
      for (let k = 0; k < 360; k++) go(k, k < 120 ? W : k < 240 ? { ...W, boost: 2.5 } : NONE) // walk, run up the flight, stop
      const top = w.feetY
      // turn about and sprint down the flight it came up (its treads left at a sprint), then stop
      w.heading.set(0, 0, -1)
      for (let k = 0; k < 240; k++) go(k, k < 150 ? { ...W, boost: 2.5 } : NONE)
      const r = { path, air, off, climbed: top - deckFloorY(c.deck), down: top - w.feetY }
      w.dispose()
      ph.dispose()
      return r
    }
    const free = await run(true)
    const frozen = await run(false)
    console.info(
      `[air stairs] up ${frozen.climbed.toFixed(2)} m, sprint down ${frozen.down.toFixed(2)} m; steps off the treads ${frozen.off}, in the air ${frozen.air}; ` +
        `path difference ${Math.max(...frozen.path.map((v, i) => Math.abs(v - free.path[i]!))).toExponential(2)} m`,
    )
    expect(frozen.climbed).toBeGreaterThan(2)
    expect(frozen.down).toBeGreaterThan(2)
    expect(frozen.off).toBeGreaterThan(0) // the sprint down leaves the treads: the case is exercised
    expect(frozen.air).toBe(0)
    expect(frozen.path).toEqual(free.path)
  }, 120_000)
})
