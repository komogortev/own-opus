/**
 * The Tern's thruster jets (owner 2026-12-14): jets fire opposite the push (W aft, S fore, A/D the sides, Shift the
 * downward ones, C the upward ones, V the upward-facing ones, the autopilot whichever match its push), only while a
 * push is applied (not from speed), always on (not behind Z), the same in air and space, frozen while paused. Exhaust
 * released in what she steers by (the gauge's frame), fading over `JETS.lifeS`; none without a push.
 */
import { describe, expect, it } from 'vitest'
import { Box3, Vector3 } from 'three'
import { BRAKE, JETS, JET_GROUPS, ThrusterJets, brakePush, jetDt, jetPower } from './thrusterJets'

const HULL = new Box3(new Vector3(-4, -1, -8), new Vector3(4, 1.5, 8))
const DT = 1 / 60
const off = (j: ThrusterJets) => JET_GROUPS.map((g) => j.power(g.id))

function rig() {
  const j = new ThrusterJets(HULL)
  const her = new Vector3(100, 0, 50) // her place in the scene
  /** `u` the steered-by frame's own velocity in the scene (0: still). */
  const frame = (push: Vector3 | null, vRel = new Vector3(), paused = false, dt = DT, u = new Vector3()) => {
    if (!paused) her.addScaledVector(vRel, dt).addScaledVector(u, dt) // she moves against what she steers by, which moves with u
    j.update(dt, { push, vRel, her, hull: { position: her, quaternion: { x: 0, y: 0, z: 0, w: 1 } }, paused })
  }
  return { j, her, frame }
}

describe('which jets fire', () => {
  it('W: the aft group alone, at full; S the fore; D the left-facing pushes right; Shift the downward; C the upward', () => {
    const by = (push: [number, number, number]) => Object.fromEntries(JET_GROUPS.map((g) => [g.id, jetPower(new Vector3(...push), g)]).filter(([, p]) => (p as number) > 0))
    expect(by([0, 0, -1])).toEqual({ aft: 1 }) // W: forward is −Z, the jets at the stern blow back
    // on screen 2026-12-15: W lit the port and down groups at 4e-13 and 2e-12, her hull's turn rounding; under the floor none
    expect(by([4.1e-13, 2.3e-12, -1])).toEqual({ aft: 1 })
    expect(by([JETS.minPower * 2, 0, -1])).toEqual({ aft: 1, port: JETS.minPower * 2 })
    expect(by([0, 0, 1])).toEqual({ fore: 1 })
    expect(by([1, 0, 0])).toEqual({ port: 1 }) // D pushes right: the jets on the left side blow left
    expect(by([-1, 0, 0])).toEqual({ starboard: 1 })
    expect(by([0, 1, 0])).toEqual({ down: 1 }) // Shift up: the downward jets
    expect(by([0, -1, 0])).toEqual({ up: 1 }) // C, and V's pull to the planet: the upward-facing ones
  })
  it('any push: the jets\' exhaust, summed, points opposite it within 1° (the autopilot\'s oblique push too); KNOWN POSITIVE the same groups for the push itself point with it', () => {
    for (const push of [new Vector3(0.6, 0.3, -0.7), new Vector3(-0.2, -0.9, 0.1), new Vector3(1, 1, 1).normalize()]) {
      const sum = new Vector3()
      for (const g of JET_GROUPS) sum.addScaledVector(g.nozzle, jetPower(push, g))
      expect(sum.angleTo(push.clone().negate())).toBeLessThan(Math.PI / 180)
      expect(sum.angleTo(push)).toBeGreaterThan(Math.PI / 2)
    }
  })
})

describe('damper braking (owner 2026-12-15: "Commanded push plus damper braking")', () => {
  it('no command, the dampers on: a push against her motion (hull axes), full above BRAKE.fullMs, easing to none as she stops; KNOWN POSITIVE moving forward it lights the fore jets', () => {
    const fwd = brakePush('damp', new Vector3(0, 0, -10))!
    expect(fwd.angleTo(new Vector3(0, 0, 1))).toBeLessThan(1e-9)
    expect(fwd.length()).toBe(1)
    expect(Object.fromEntries(JET_GROUPS.map((g) => [g.id, jetPower(fwd, g)]).filter(([, p]) => (p as number) > 0))).toEqual({ fore: 1 })
    expect(brakePush('damp', new Vector3(0, 0, -BRAKE.fullMs / 2))!.length()).toBeCloseTo(0.5, 9)
    expect(brakePush('damp', new Vector3(0, 0, -BRAKE.minMs / 2))).toBeNull() // at rest: dark
  })
  it('only the dampers brake: coasting on the orbit assist, ballistic, landed or thrusting, none', () => {
    for (const mode of ['orbit-assist', 'ballistic', 'landed', 'thrust'] as const) expect(brakePush(mode, new Vector3(0, 0, -10)), mode).toBeNull()
  })
})

describe('the jets\' clock', () => {
  it('her steps are real seconds: the universe time stepped, over the pace (review: at ×4 a still puff shot back at 3× her speed); paused or a long jump, at most the puffs\' life', () => {
    expect(jetDt(4 / 60, 4)).toBeCloseTo(1 / 60, 12)
    expect(jetDt(0.25 / 60, 0.25)).toBeCloseTo(1 / 60, 12)
    expect(jetDt(1 / 60, 0)).toBe(0)
    expect(jetDt(3600, 1)).toBe(JETS.lifeS) // a sleep's skip: the puffs end, no clump of 400
    expect(jetDt(-1, 1)).toBe(0)
  })
})

describe('the jets over time', () => {
  it('no push at speed: no jet and no exhaust (they read the push, not her speed); KNOWN POSITIVE with W they fire', () => {
    const r = rig()
    for (let i = 0; i < 60; i++) r.frame(null, new Vector3(0, 0, -300))
    expect(off(r.j).every((p) => p === 0)).toBe(true)
    expect(r.j.live()).toBe(0)
    for (let i = 0; i < 10; i++) r.frame(new Vector3(0, 0, -1), new Vector3(0, 0, -300))
    expect(r.j.power('aft')).toBe(1)
    expect(r.j.live()).toBeGreaterThan(0)
  })

  it(`exhaust: fixed where it was released in her frame while she flies on; faded to nothing within ${JETS.lifeS} s once the push stops`, () => {
    const r = rig()
    for (let i = 0; i < 6; i++) r.frame(new Vector3(0, 0, -1), new Vector3(0, 0, -40))
    const first = r.j.particle(0)!.at.clone()
    for (let i = 0; i < 12; i++) r.frame(null, new Vector3(0, 0, -40))
    expect(r.j.particle(0)!.at.distanceTo(first)).toBeLessThan(1e-9) // she went 8 m on; it stayed
    expect(r.her.z).toBeLessThan(50 - 7)
    expect(r.j.particle(0)!.alpha).toBeLessThan(1)
    for (let t = 0; t < JETS.lifeS; t += DT) r.frame(null, new Vector3(0, 0, -40))
    expect(r.j.live()).toBe(0)
  })

  it('the frame she steers by moving in the scene (the ground under her turning past the station): the puffs move with it, not with her (review: a still frame could not tell)', () => {
    const r = rig()
    const u = new Vector3(5, 0, 2)
    for (let i = 0; i < 6; i++) r.frame(new Vector3(0, 0, -1), new Vector3(0, 0, -40), false, DT, u)
    const p0 = r.j.particle(0)!.at.clone()
    for (let i = 0; i < 12; i++) r.frame(null, new Vector3(0, 0, -40), false, DT, u)
    expect(r.j.particle(0)!.at.distanceTo(p0.clone().addScaledVector(u, 12 * DT))).toBeLessThan(1e-9)
    expect(r.j.particle(0)!.at.distanceTo(p0)).toBeGreaterThan(0.5) // KNOWN POSITIVE: it did move
  })

  it('paused: the jets and the exhaust stand (no fade, no new puffs, nothing moves) whatever is held; resumed, they go on', () => {
    const r = rig()
    for (let i = 0; i < 6; i++) r.frame(new Vector3(0, 0, -1), new Vector3(0, 0, -40))
    const n = r.j.live()
    const p0 = { ...r.j.particle(0)!, at: r.j.particle(0)!.at.clone() }
    const powers = off(r.j)
    for (let i = 0; i < 120; i++) r.frame(new Vector3(1, 0, 0), new Vector3(0, 0, -40), true) // he holds D during the pause
    expect(r.j.live()).toBe(n)
    expect(r.j.particle(0)!.alpha).toBe(p0.alpha)
    expect(r.j.particle(0)!.at.equals(p0.at)).toBe(true)
    expect(off(r.j)).toEqual(powers)
    r.frame(new Vector3(1, 0, 0), new Vector3(0, 0, -40)) // KNOWN POSITIVE resumed: D's jets now
    expect(r.j.power('port')).toBe(1)
    expect(r.j.particle(0)!.alpha).toBeLessThan(p0.alpha)
  })

  it('the jets sit on the hull: the aft group at the stern, the fore at the bow (the hull\'s box), each blowing out of it', () => {
    const j = new ThrusterJets(HULL)
    const aft = JET_GROUPS.find((g) => g.id === 'aft')!
    expect(j.mount('aft').z).toBeCloseTo(HULL.max.z, 6)
    expect(j.mount('fore').z).toBeCloseTo(HULL.min.z, 6)
    expect(aft.nozzle.z).toBe(1)
  })
})

describe('at the helm', () => {
  it('on her hull: W lights the aft flame, read through her hull\'s turn; the AR switch (Z) does not hide it; off the helm, none', async () => {
    const { BoxGeometry, Group, Mesh, PerspectiveCamera, Quaternion, Scene } = await import('three')
    const { mountTernJets } = await import('./thrusterJets')
    const { arView } = await import('@/ui/arView')
    const scene = new Scene()
    const group = new Group()
    group.add(new Mesh(new BoxGeometry(8, 2.5, 16)))
    group.position.set(30, 0, -20)
    scene.add(group)
    const beforeOutside = new Set<(dt: number, eye: InstanceType<typeof PerspectiveCamera>) => void>()
    const layer = { beforeOutside, outside: { scene, tern: { loaded: { group } } }, simTime: 100, time: { scale: 1 } } as { simTime: number }
    // her hull turned 90° left in the flight frame: W (forward, her −Z) is flight −X
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2)
    const pilot = { lastThrust: new Vector3(0, 0, -1).applyQuaternion(turn), ship: { object: { quaternion: turn } }, motionInCraft: (o: Vector3) => o.set(0, 0, 0) }
    let held: typeof pilot | undefined = pilot
    const dispose = mountTernJets(layer as never, () => held as never, { paused: false })
    const frame = () => { layer.simTime += DT; for (const f of beforeOutside) f(DT, new PerspectiveCamera()) }
    const flame = (id: string) => scene.getObjectByName(`tern-jet:${id}`)!
    for (let i = 0; i < 4; i++) frame()
    expect(group.getObjectByName('tern-jets')).toBeUndefined() // not in her hull: `hullPoints` must not bake a flame in
    const jets = scene.getObjectByName('tern-jets')!
    expect(jets.position.equals(group.position)).toBe(true) // it follows her
    const exhaust = scene.getObjectByName('tern-exhaust') as unknown as { geometry: { drawRange: { count: number } } }
    expect(exhaust.geometry.drawRange.count).toBeGreaterThan(0) // puffs, at the simulated time stepped
    expect(flame('aft').visible).toBe(true)
    expect(JET_GROUPS.filter((g) => flame(g.id).visible).map((g) => g.id)).toEqual(['aft'])
    arView.set(false)
    frame()
    expect(flame('aft').visible).toBe(true) // always on
    arView.set(true)
    // he lets go moving forward: the dampers brake her, the fore jets fire (her motion read through her hull's turn)
    pilot.lastThrust.set(0, 0, 0)
    ;(pilot.ship as { mode?: string }).mode = 'damp'
    pilot.motionInCraft = (o: Vector3) => o.set(0, 0, -20).applyQuaternion(turn)
    group.quaternion.copy(turn)
    frame()
    expect(JET_GROUPS.filter((g) => flame(g.id).visible).map((g) => g.id)).toEqual(['fore'])
    // landed: a push the ground ignores lights nothing; one that lifts her does (as `Ship`: up part over 0.05)
    const ship = pilot.ship as { mode?: string; rel?: Vector3 }
    ship.mode = 'landed'
    ship.rel = new Vector3(0, 7000, 0) // her up: flight +Y
    pilot.lastThrust.set(0, 0, -1).applyQuaternion(turn)
    frame()
    expect(JET_GROUPS.some((g) => flame(g.id).visible)).toBe(false)
    pilot.lastThrust.set(0, 1, 0) // Shift: up
    frame()
    expect(flame('down').visible).toBe(true)
    // a fresh take: no braking until her first step (review: a stale reference flashed full brake jets for a frame)
    held = undefined
    frame()
    expect(JET_GROUPS.some((g) => flame(g.id).visible)).toBe(false)
    pilot.lastThrust.set(0, 0, 0)
    ship.mode = 'damp'
    held = pilot
    for (const f of beforeOutside) f(DT, new PerspectiveCamera()) // a frame, no step since the take
    expect(JET_GROUPS.some((g) => flame(g.id).visible)).toBe(false)
    frame() // a step: braking now
    expect(flame('fore').visible).toBe(true)
    held = undefined
    frame()
    expect(JET_GROUPS.some((g) => flame(g.id).visible)).toBe(false)
    dispose()
    expect(scene.getObjectByName('tern-jets')).toBeUndefined()
    expect(scene.getObjectByName('tern-exhaust')).toBeUndefined()
  })
})
