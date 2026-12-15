/**
 * The Tern's helm in the station (owner 2026-12-08: "why the tern doesnt react to character I fail to sit in pilot
 * bed and fly" → "Yes, build it"). Known positives: the far end of the hall is out of the bed's reach; away from dock
 * 3 he cannot stand up; the yard pilot (L77's) clamps at its floor where the station's flies on.
 */
import { describe, expect, it } from 'vitest'
import { Group, Quaternion, Vector3 } from 'three'
import { YACHT_TERN_DRAFT, YACHT_TERN_DRAFT_CUES, YACHT_TERN_DRAFT_DOORS, YACHT_TERN_DRAFT_POSES, YACHT_TERN_DRAFT_SEATS } from '@/entities/defs/yachtTernDraft'
import { PoseClock } from '@/entities/asset'
import type { PoseSet } from '@/entities/pose'
import { BenchPilot, YARD } from '@/forge/pilot'
import { EARTH_G } from '@/universe/scale'
import { StationPhysics } from '@/station/StationPhysics'
import { StationWalker } from '@/station/StationWalker'
import { TourDriver } from '@/station/tour'
import type { Waypoint } from '@/station/sectorLayout'
import { PASSAGE, WALK_BOXES } from '@/station/passages'
import type { StationLayer } from '@/station/StationLayer'
import { berthPort, ternBerthPose } from '@/station/ternBerth'
import { ternWalkBoxes, ternWalkSkip } from '@/station/ternWalk'
import type { TernAshore } from './ternAshore'
import { CLICK_TO_STEER, DOCK_CAPTURE, HELM_POINT_ID, NO_PLANET_LINE, withTernHelm, HELM_REACH_M, HELM_STAND, HELM_STEP_OFF, SAIL_BUTTON, SAIL_CUE, SAIL_POINT_ID, SAIL_REACH_M, STATION_PILOT, TernHelm, atBerth, backAtBerth } from './ternHelm'

const DT = 1 / 60
const key = (type: string, k: string) => Object.assign(new Event(type), { key: k, repeat: false })
const BOXES = () => [...WALK_BOXES, ...ternWalkBoxes(YACHT_TERN_DRAFT[0]!, ternBerthPose(), ternWalkSkip(YACHT_TERN_DRAFT_DOORS), berthPort().marker.axis)]
const toDef = (p: Vector3) => {
  const pose = ternBerthPose()
  return p.clone().sub(new Vector3(...pose.position)).applyQuaternion(new Quaternion(...pose.quaternion).invert())
}

describe('the Tern’s helm at dock 3', () => {
  it('the bed is the draft’s pilotBed', () => {
    expect(HELM_STAND).toEqual(YACHT_TERN_DRAFT_SEATS.find((s) => s.name === 'pilotBed')!.stand)
  })

  it('walks from the collar through the iris, the engine room’s starboard door and the pilot door to the bed', async () => {
    const boxes = BOXES()
    const ph = await StationPhysics.create(boxes)
    const w = new StationWalker(ph, boxes, EARTH_G)
    w.placeAt({ x: 0, y: PASSAGE.floorY + 0.05, z: -(PASSAGE.collarFace - 1) }, { x: 0, y: 0, z: -1 })
    // def points: the engine wall's doors are off the centre line (x ±1.6); the pilot section's floor ramps up
    const pts: [string, number[]][] = [['in iris', [1.2, 2, 5]], ['hall', [1.6, 2, 4]], ['engine door', [1.6, 2, 0]], ['radio door', [0, 2, -8]], ['radio room', [0, 2, -12]], ['pilot door', [0, 2.72, -19]], ['pilot room', [0, 2.85, -21.5]], ['bed', HELM_STAND]] // he walks on until the bed's pad stops him (L77: at z −25.67)
    const route: Waypoint[] = pts.map(([label, p]) => {
      const v = atBerth(p)
      return { p: [v.x, v.y, v.z], label }
    })
    const d = new TourDriver(route, w, { run: false, arriveSpeed: 4, stuckS: 4 })
    let minFeet = Infinity
    for (let i = 0; i < 60 * 60 && !d.done && !d.stuck; i++) {
      const input = d.step(DT)
      w.step(DT, { forward: input.forward, right: input.right, jump: input.jump })
      minFeet = Math.min(minFeet, w.feetY)
    }
    const at = new Vector3(w.position.x, w.feetY, w.position.z)
    const def = toDef(at)
    const stand = atBerth(HELM_STAND)
    w.dispose()
    ph.dispose()
    expect(d.reached.length).toBeGreaterThanOrEqual(7) // every waypoint but the bed itself
    expect(minFeet).toBeGreaterThan(PASSAGE.floorY - 1.2) // never fell
    expect(def.z).toBeLessThan(-24) // in the pilot room (its door is at −19.93), at the bed
    expect(Math.hypot(at.x - stand.x, at.z - stand.z)).toBeLessThanOrEqual(HELM_REACH_M) // in the helm's reach
  }, 60_000)

  it('stepping off the bed he stands on the pilot room’s floor', async () => {
    const boxes = BOXES()
    const ph = await StationPhysics.create(boxes)
    const w = new StationWalker(ph, boxes, EARTH_G)
    const at = atBerth(HELM_STEP_OFF)
    w.placeAt({ x: at.x, y: at.y, z: at.z })
    for (let i = 0; i < 60; i++) w.step(DT, { forward: 0, right: 0, jump: false })
    const r = { grounded: w.grounded, drop: at.y - w.feetY }
    w.dispose()
    ph.dispose()
    expect(r.grounded).toBe(true)
    expect(r.drop).toBeLessThan(0.3)
  }, 30_000)

  it('back at the berth: within the capture distance and slow; KNOWN NEGATIVES: too far, too fast', () => {
    const berth = new Vector3(...ternBerthPose().position)
    expect(backAtBerth(berth.clone().add(new Vector3(1, 0, 1)), 0.5)).toBe(true)
    expect(backAtBerth(berth.clone().add(new Vector3(DOCK_CAPTURE.distM + 0.5, 0, 0)), 0)).toBe(false)
    expect(backAtBerth(berth, DOCK_CAPTURE.speedMps + 0.5)).toBe(false)
  })

  it('the station pilot flies below y 0 and mounts in the station frame; KNOWN POSITIVE: the yard pilot stops at its floor', () => {
    const fly = (where = STATION_PILOT) => {
      const craft = new Group()
      craft.position.set(0, 2, 0)
      const p = new BenchPilot(craft, 60, () => 'slow', where)
      p.engage()
      p.vertical = -1
      for (let i = 0; i < 180; i++) p.applyInput({ forward: 0, right: 0, jump: false, run: false } as never, DT)
      const mount = p.cameraMount({ position: new Vector3(), target: new Vector3(), up: new Vector3() }, DT)
      p.dispose()
      return { y: craft.position.y, mountY: mount.position.y }
    }
    const station = fly()
    expect(station.y).toBeLessThan(-2) // 3 s down at up to 5 m/s
    expect(station.mountY).toBeGreaterThan(station.y) // the chase stands above the yacht, in the station frame
    expect(fly(YARD).y).toBeCloseTo(0, 6)
  })
})

describe('the chase camera stays on her (owner 2026-12-08: "i was able to detach cam from model")', () => {
  it('turning the mouse at 300+ m/s keeps her within 15° of where the camera looks, and at its distance', () => {
    const craft = new Group()
    const p = new BenchPilot(craft, 72, () => 'full', STATION_PILOT)
    p.engage()
    const mount = { position: new Vector3(), target: new Vector3(), up: new Vector3() }
    const off = () => {
      const toShip = craft.position.clone().sub(mount.position)
      const look = mount.target.clone().sub(mount.position)
      return { deg: (toShip.angleTo(look) * 180) / Math.PI, dist: toShip.length() }
    }
    const rest = (p.cameraMount(mount, DT), off().dist)
    for (let i = 0; i < 60 * 5; i++) {
      p.applyInput({ forward: 1, right: 0, jump: false, run: false } as never, DT)
      p.cameraMount(mount, DT)
    }
    expect(p.ship.speed).toBeGreaterThan(300)
    expect(Math.abs(off().dist - rest)).toBeLessThan(2) // KNOWN POSITIVE (old camera): it trailed ~45 m further back at speed
    p.look(-700, 0) // a sharp turn: she still slides along her old course
    let worst = 0
    for (let i = 0; i < 60; i++) {
      p.applyInput({ forward: 0, right: 0, jump: false, run: false } as never, DT)
      p.cameraMount(mount, DT)
      worst = Math.max(worst, off().deg)
    }
    p.dispose()
    expect(worst).toBeLessThan(15) // KNOWN POSITIVE (old camera): over 32°, off the screen's edge
  })
})

describe('TernHelm: take and leave', () => {
  function fakeLayer() {
    const group = new Group()
    const pose = ternBerthPose()
    group.position.set(...pose.position)
    group.quaternion.set(...pose.quaternion)
    const pawn = { slotId: 'pawn' }
    const calls: string[] = []
    const clock = new PoseClock()
    const set = YACHT_TERN_DRAFT_POSES.find((p) => p.name === 'sails') as unknown as PoseSet
    const time = { now: 0 }
    const layer = {
      outside: {
        tern: {
          loaded: { def: YACHT_TERN_DRAFT[0]!, doors: YACHT_TERN_DRAFT_DOORS, group },
          toggleSails: () => clock.toggle(set, time.now),
          sails: () => clock.state(set, time.now),
        },
      },
      rig: { slot: pawn as unknown, setSlot(s: unknown) { this.slot = s } },
      pawn,
      vehicleHeld: false,
      exteriorOnly: false,
      figure: { group: new Group() },
      walker: { placeAt: (p: { x: number; y: number; z: number }) => calls.push(`placed ${p.x.toFixed(1)}`) },
      setTernWalk: (on: boolean) => calls.push(`walk ${on}`),
      ternFeet: null as (() => Vector3) | null,
    }
    return { layer, group, pawn, calls, time }
  }

  it('the interact key at the bed takes the helm; away from dock 3 he stays; back at it he stands up', () => {
    const { layer, group, pawn, calls } = fakeLayer()
    const keys = new EventTarget()
    const helm = new TernHelm(layer as unknown as StationLayer, keys)
    const bed = atBerth(HELM_STAND)
    const hall = atBerth([1.6, 2, 4])
    expect(helm.reach({ x: hall.x, y: hall.y, z: hall.z })).toBeUndefined() // KNOWN POSITIVE: out of reach
    expect(helm.reach({ x: bed.x, y: bed.y, z: bed.z })?.prompt).toBe('Take the helm')
    expect(helm.use()).toBe('took')
    expect([layer.vehicleHeld, layer.exteriorOnly, layer.figure.group.visible, layer.rig.slot === helm.pilot]).toEqual([true, true, false, true])
    expect(calls).toEqual(['walk false'])
    // C held: she sinks away from the berth
    helm.pilot!.applyInput({ forward: 0, right: 0, jump: false, run: false } as never, DT) // a step with every key up first
    keys.dispatchEvent(key('keydown', 'c'))
    for (let i = 0; i < 240; i++) helm.pilot!.applyInput({ forward: 0, right: 0, jump: false, run: false } as never, DT)
    keys.dispatchEvent(key('keyup', 'c'))
    expect(group.position.y).toBeLessThan(ternBerthPose().position[1] - DOCK_CAPTURE.distM)
    expect(helm.use()).toBe('not docked') // KNOWN POSITIVE: away from dock 3 he cannot stand up
    expect(layer.vehicleHeld).toBe(true)
    // back near the berth, stopped: he stands up, she snaps to the berth
    group.position.set(...ternBerthPose().position).add(new Vector3(0.5, 0.5, 0))
    helm.pilot!.ship.vel.set(0, 0, 0)
    expect(helm.reach({ x: 0, y: 0, z: 0 })?.prompt).toBe('Leave the helm')
    expect(helm.use()).toBe('left')
    expect(group.position.toArray()).toEqual(ternBerthPose().position)
    expect([layer.vehicleHeld, layer.exteriorOnly, layer.figure.group.visible, layer.rig.slot === pawn]).toEqual([false, false, true, true])
    expect(calls.slice(1, 2)).toEqual(['walk true'])
    expect(calls).toHaveLength(3) // and he was placed
    helm.dispose()
  })

  it('keys held as he takes the helm do not fly her until let go (owner 2026-12-13: "using shift as run on ship and it does lift instead"); KNOWN POSITIVE: pressed after, they do', () => {
    const IDLE = { forward: 0, right: 0, jump: false, run: false } as never
    const W = { forward: 1, right: 0, jump: false, run: true } as never
    const { layer, group } = fakeLayer()
    const keys = new EventTarget()
    const helm = new TernHelm(layer as unknown as StationLayer, keys)
    const y0 = group.position.y
    keys.dispatchEvent(key('keydown', 'Shift')) // on foot, running: the helm hears it but is not held
    expect(helm.take()).toBe(true)
    const p = helm.pilot!
    keys.dispatchEvent(key('keydown', 'w')) // any key event after the take (it set vertical from the held keys before)
    for (let i = 0; i < 120; i++) p.applyInput(W, DT) // still running in: W and Shift down
    expect(p.lastThrust.length()).toBe(0)
    expect(group.position.y).toBeCloseTo(y0, 6)
    keys.dispatchEvent(key('keyup', 'Shift'))
    p.applyInput(IDLE, DT) // every key up: armed
    keys.dispatchEvent(key('keydown', 'Shift'))
    for (let i = 0; i < 120; i++) p.applyInput(W, DT)
    expect(p.lastThrust.y).toBe(1 / Math.SQRT2) // KNOWN POSITIVE: pressed at the helm, Shift climbs and W thrusts
    expect(group.position.y).toBeGreaterThan(y0 + 0.1)
    helm.dispose()
  })

  it('a contact without V is no teleport: the helm sets no smash reset (owner 2026-12-13: "remove the tp for now"); she stays landed where she touched', () => {
    const { layer, group } = fakeLayer()
    const helm = new TernHelm(layer as unknown as StationLayer, new EventTarget())
    helm.take()
    const p = helm.pilot!
    expect(p.onSmash).toBeUndefined()
    group.position.set(0, -500, 0) // where she touched, far from dock 3
    p.ship.landed = true
    expect(helm.reach({ x: 0, y: 0, z: 0 })?.prompt).toBe('Step out') // no smash line; landed, he may step out
    helm.dispose()
  })

  it('arming reads each key (review): Shift and C held together, or Shift held through the orbit view, keep her unarmed; a lost window clears them. KNOWN POSITIVE: let go, she climbs', () => {
    const IDLE = { forward: 0, right: 0, jump: false, run: false } as never
    const { layer } = fakeLayer()
    const keys = new EventTarget()
    const helm = new TernHelm(layer as unknown as StationLayer, keys)
    keys.dispatchEvent(key('keydown', 'Shift'))
    keys.dispatchEvent(key('keydown', 'c'))
    helm.take()
    const p = helm.pilot!
    p.applyInput(IDLE, DT) // net vertical 0, both still down
    keys.dispatchEvent(key('keyup', 'c')) // Shift alone now: would lift if she had armed
    p.applyInput(IDLE, DT)
    expect(p.lastThrust.y).toBe(0)
    helm.watch(true) // the orbit view zeroes vertical
    p.applyInput(IDLE, DT)
    helm.watch(false) // back in, Shift never let go
    p.applyInput(IDLE, DT)
    expect(p.lastThrust.y).toBe(0)
    keys.dispatchEvent(new Event('blur')) // Alt-Tab: the keyup never comes
    p.applyInput(IDLE, DT) // every key counts as up: armed
    keys.dispatchEvent(key('keydown', 'Shift'))
    p.applyInput(IDLE, DT)
    expect(p.lastThrust.y).toBeGreaterThan(0.99) // KNOWN POSITIVE (world axes: her berth tilt)
    helm.dispose()
  })

  it('stepped out (H4.5): only her prompts, from his feet as at the berth; the bed retakes the helm; KNOWN POSITIVE: aboard at the station the nearer other prompt wins', () => {
    const { layer } = fakeLayer()
    const helm = new TernHelm(layer as unknown as StationLayer, new EventTarget())
    const other = { id: 'other', x: 0, y: 0, z: 0, r: 1, prompt: 'Talk', d: 0.01 }
    const farFeet = { x: 1e4, y: 0, z: 1e4 }
    const said: string[] = []
    const o = { point: () => other, usePoint: () => said.push('other used'), feet: () => farFeet, story: { say: (s: string) => said.push(s) } } as unknown as Parameters<typeof withTernHelm>[1]
    const backCalls: string[] = []
    // his feet 0.5 m from the bed: the other prompt (0.01 m) would win if the helm did not take over while he is out
    const ashore = { on: false, feetInDef: () => new Vector3(...HELM_STAND).add(new Vector3(0.5, 0, 0)), back: () => backCalls.push('back') }
    helm.ashore = ashore as unknown as TernAshore
    helm.pilot = { slotId: 'pilot', dispose() {}, holdUntilLetGo() {} } as unknown as BenchPilot
    const wrapped = withTernHelm(helm, o)
    expect(wrapped.point()?.id).toBe('other') // KNOWN POSITIVE: aboard the station, his station feet far from the bed
    ashore.on = true
    layer.ternFeet = () => new Vector3()
    const p = wrapped.point()
    expect([p?.id, p?.prompt]).toEqual([HELM_POINT_ID, 'Take the helm'])
    wrapped.usePoint()
    expect(said).toEqual(['tern helm: took'])
    expect([backCalls, layer.vehicleHeld, layer.ternFeet, layer.rig.slot === helm.pilot]).toEqual([['back'], true, null, true])
    helm.ashore = undefined
    helm.dispose()
  })

  it('the button raises the sails; raised and settled, the helm flies past 10 m/s; KNOWN POSITIVE: folded it holds 10 (owner 2026-12-13: "increase base speed to 10")', () => {
    const fly = (raise: boolean) => {
      const { layer, time } = fakeLayer()
      const helm = new TernHelm(layer as unknown as StationLayer, new EventTarget())
      const b = atBerth(SAIL_BUTTON)
      const by = atBerth([0.71, 3.35, -28.14]) // where the walk round the bed ends
      const p = helm.reach({ x: by.x, y: by.y, z: by.z })
      expect([p?.id, p?.prompt]).toEqual([SAIL_POINT_ID, 'Raise the sails'])
      expect(Math.hypot(b.x - by.x, b.z - by.z)).toBeLessThanOrEqual(SAIL_REACH_M)
      if (raise) {
        expect(helm.use(SAIL_POINT_ID)).toBe('raised')
        expect(helm.reach({ x: by.x, y: by.y, z: by.z })?.prompt).toBe('Fold the sails')
        time.now = 2500 // the set's 2 s change has settled
      }
      helm.take()
      expect(helm.pilot!.speedClass()).toBe(raise ? 'full' : 'slow')
      helm.pilot!.applyInput({ forward: 0, right: 0, jump: false, run: false } as never, DT) // W pressed after F
      for (let i = 0; i < 60 * 6; i++) helm.pilot!.applyInput({ forward: 1, right: 0, jump: false, run: false } as never, DT)
      const v = helm.pilot!.ship.speed
      helm.dispose()
      return v
    }
    const folded = fly(false)
    expect(folded).toBeLessThanOrEqual(10.01)
    expect(folded).toBeGreaterThan(7.5 * 1.1) // past the old 7.5 m/s
    expect(fly(true)).toBeGreaterThan(10)
  })

  it('mid-change the class stays slow (L77: a change in progress is slow)', () => {
    const { layer, time } = fakeLayer()
    const helm = new TernHelm(layer as unknown as StationLayer, new EventTarget())
    helm.use(SAIL_POINT_ID)
    time.now = 1000
    helm.take()
    expect(helm.pilot!.speedClass()).toBe('slow')
    time.now = 2500
    expect(helm.pilot!.speedClass()).toBe('full')
    helm.dispose()
  })

  it('1 at the helm raises and folds the sails; KNOWN POSITIVE: on foot 1 does nothing to them', () => {
    const { layer, time } = fakeLayer()
    const keys = new EventTarget()
    const helm = new TernHelm(layer as unknown as StationLayer, keys)
    const sails = () => {
      const st = layer.outside.tern.sails()
      return 'pose' in st ? st.pose : `${st.from}->${st.to}`
    }
    keys.dispatchEvent(key('keydown', '1'))
    keys.dispatchEvent(key('keyup', '1'))
    expect(sails()).toBe('folded')
    helm.take()
    keys.dispatchEvent(key('keydown', '1'))
    keys.dispatchEvent(key('keyup', '1'))
    time.now = 2500
    expect(sails()).toBe('raised')
    expect(helm.pilot!.speedClass()).toBe('full')
    keys.dispatchEvent(key('keydown', '1'))
    time.now = 5000
    expect(sails()).toBe('folded')
    expect(helm.pilot!.speedClass()).toBe('slow')
    helm.dispose()
  })

  it('G toggles the autopilot only at the helm', () => {
    const { layer } = fakeLayer()
    const keys = new EventTarget()
    const helm = new TernHelm(layer as unknown as StationLayer, keys)
    keys.dispatchEvent(key('keydown', 'g'))
    expect(helm.pilot).toBeUndefined()
    helm.take()
    keys.dispatchEvent(key('keydown', 'g'))
    expect(helm.pilot!.autopilot).toBe('stop')
    helm.dispose()
  })

  it('watched from the orbit view, G, 1 and Shift rest; going out drops a held climb, back in it waits to be let go. KNOWN POSITIVE: inside they act', () => {
    const { layer } = fakeLayer()
    const keys = new EventTarget()
    const helm = new TernHelm(layer as unknown as StationLayer, keys)
    helm.take()
    const p = helm.pilot!
    keys.dispatchEvent(key('keydown', 'Shift'))
    expect(p.vertical).toBe(1) // KNOWN POSITIVE: inside, Shift climbs
    helm.watch(true) // Tab: the orbit view
    expect(p.vertical).toBe(0) // the held climb stops
    keys.dispatchEvent(key('keydown', 'g'))
    expect(p.autopilot).toBe('off')
    const sails = layer.outside.tern.sails()
    keys.dispatchEvent(key('keydown', '1'))
    expect(layer.outside.tern.sails()).toEqual(sails)
    helm.watch(false) // back in, Shift still down
    expect(p.vertical).toBe(1)
    keys.dispatchEvent(key('keydown', 'g'))
    expect(p.autopilot).toBe('stop') // KNOWN POSITIVE: inside, G acts
    helm.dispose()
  })

  it('back from the orbit view, W and Shift held through the close do not fly her until let go (owner 2026-12-13: "New line after Tab"); KNOWN POSITIVE: pressed again, they do', () => {
    const IDLE = { forward: 0, right: 0, jump: false, run: false } as never
    const W = { forward: 1, right: 0, jump: false, run: false } as never
    const { layer } = fakeLayer()
    const keys = new EventTarget()
    const helm = new TernHelm(layer as unknown as StationLayer, keys)
    helm.take()
    const p = helm.pilot!
    p.applyInput(IDLE, DT) // armed at the helm
    helm.watch(true) // Tab out
    keys.dispatchEvent(key('keydown', 'Shift'))
    helm.watch(false) // Tab back, W and Shift down through the close
    for (let i = 0; i < 30; i++) p.applyInput(W, DT)
    expect(p.lastThrust.length()).toBe(0)
    keys.dispatchEvent(key('keyup', 'Shift'))
    p.applyInput(IDLE, DT) // every key up: armed
    keys.dispatchEvent(key('keydown', 'Shift'))
    p.applyInput(W, DT)
    expect(p.lastThrust.length()).toBeGreaterThan(0.99) // KNOWN POSITIVE: pressed again, W and Shift act
    helm.dispose()
  })

  it('while the mouse waits for a click the helm line says so (owner 2026-12-13: "Click to steer"); KNOWN POSITIVE: steering, it does not', () => {
    const { layer } = fakeLayer()
    const helm = new TernHelm(layer as unknown as StationLayer, new EventTarget())
    helm.take()
    const at = { x: 0, y: 0, z: 0 }
    const steering = helm.reach(at)?.prompt
    expect(steering).not.toContain(CLICK_TO_STEER) // KNOWN POSITIVE
    let paused = true
    helm.steerPaused = () => paused
    expect(helm.reach(at)?.prompt).toBe(`${CLICK_TO_STEER} · ${steering}`)
    paused = false
    expect(helm.reach(at)?.prompt).toBe(steering)
    helm.dispose()
  })
})

describe('the sail button (owner 2026-12-08: "Yes, wire sails")', () => {
  it('is the draft’s pilot_sailButton and its cue', () => {
    expect(SAIL_BUTTON).toEqual(YACHT_TERN_DRAFT[0]!.parts.find((p) => p.name === 'pilot_sailButton')!.at)
    expect(SAIL_CUE).toEqual(YACHT_TERN_DRAFT_CUES.find((c) => c.name === 'sailButton'))
  })

  it('round the bed’s right side he comes within its reach; KNOWN POSITIVE: from the bed it is out of reach', async () => {
    const boxes = BOXES()
    const ph = await StationPhysics.create(boxes)
    const w = new StationWalker(ph, boxes, EARTH_G)
    const s = atBerth(HELM_STEP_OFF)
    w.placeAt({ x: s.x, y: s.y, z: s.z })
    const route: Waypoint[] = [[0.9, 3.3, -25.6], [0.9, 3.3, -28.8]].map((p, i) => {
      const v = atBerth(p)
      return { p: [v.x, v.y, v.z], label: `p${i}` }
    })
    const d = new TourDriver(route, w, { run: false, arriveSpeed: 4, stuckS: 3 })
    for (let i = 0; i < 60 * 20 && !d.done && !d.stuck; i++) {
      const k = d.step(DT)
      w.step(DT, { forward: k.forward, right: k.right, jump: k.jump })
    }
    const b = atBerth(SAIL_BUTTON)
    const flat = Math.hypot(w.position.x - b.x, w.position.z - b.z)
    w.dispose()
    ph.dispose()
    expect(flat).toBeLessThanOrEqual(SAIL_REACH_M)
    const bed = atBerth(HELM_STAND)
    expect(Math.hypot(bed.x - b.x, bed.z - b.z)).toBeGreaterThan(SAIL_REACH_M)
  }, 30_000)
})


describe('between planets (H4.6, owner 2026-12-13: "Nothing, line says why")', () => {
  it('V held out of every SOI: the helm line says there is no planet near; KNOWN POSITIVES: locked to a planet, or V up, it does not', () => {
    const helm = new TernHelm({} as unknown as StationLayer, new EventTarget())
    const ship: { frame: unknown; ground: null; altitude: number; landed: boolean } = { frame: null, ground: null, altitude: 1e6, landed: false }
    const pilot = { descend: true, where: { frame: {} }, ship }
    helm.pilot = pilot as unknown as BenchPilot
    expect(helm.flyingHint()).toContain(NO_PLANET_LINE)
    ship.frame = { id: 'planet-b' }
    expect(helm.flyingHint()).not.toContain(NO_PLANET_LINE)
    ship.frame = null
    pilot.descend = false
    expect(helm.flyingHint()).not.toContain(NO_PLANET_LINE)
  })
})
