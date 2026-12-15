// @vitest-environment happy-dom
/**
 * Forge L77 (2026-12-07): the Tern at the helm flies under the game's ship. Known negatives first: with the sails
 * raised (or still folding) the thrust stays 0 and the yacht does not move while W is held; with no keys held it stays
 * put. Then the same keys fly it once folded, Shift climbs, C sinks (never below the floor), the hull turns after the
 * view, the helm seat boards him, and E leaves him on foot while the dampers bring the yacht to rest.
 * Ported from the parked draft (`claude/forge-l77-wip` 27cd957, `pilot.test.ts`); the draft refused the helm with the
 * sails out, this gates the thrust instead (plan: "folded pose gates thrust").
 */
import { describe, expect, it } from 'vitest'
import { Box3, Group, Mesh, PerspectiveCamera, Vector3 } from 'three'
import type { EntityDef } from '@/entities/types'
import { PoseClock, assetFromModule } from '@/entities/asset'
import * as draft from '@/entities/defs/yachtTernDraft'
import { TERN_FOLD_SET, TERN_FOLDED, TERN_HELM_SEAT, TERN_RAISED, TERN_SLOW_MS, speedClass, ternCap, type PoseStates } from '@/vehicles/tern'
import type { Seat } from './source'
import { BenchWalk, PILOT_HINT } from './walk'
import { yardLayout } from './yard'
import { BenchPilot } from './pilot'
import { speedCap } from '@/vehicles/shipPhysics'
import { TOY, profileFor } from '@/universe/profiles'
import { combination, comboProfile } from '@/universe/combinations'

const def: EntityDef = { def: 'x', collider: { mode: 'none' }, instancing: 'unique', parts: [{ name: 'post', prim: { kind: 'box' }, at: [8, 0, 8], size: [0.2, 1, 0.2], slot: 'yacht.hull' }] }
const HELM: Seat = { name: TERN_HELM_SEAT, zone: { center: [0, 0.9, -3], half: [0.4, 1, 0.35] }, stand: [0, 0, -2.95], facing: [0, 0, -1] }
const FOLDED: PoseStates = { sails: { pose: 'folded' } }
const RAISED: PoseStates = { sails: { pose: 'raised' } }

async function yard(states: () => PoseStates = () => FOLDED) {
  const craft = new Group()
  const figure = new Group()
  figure.add(new Mesh())
  craft.add(figure)
  const canvas = document.createElement('canvas')
  document.body.appendChild(canvas)
  const foot = new Box3(new Vector3(-1, 0, -1), new Vector3(1, 2, 1))
  const hint = document.createElement('div')
  const w = await BenchWalk.create(new PerspectiveCamera(), canvas, figure, hint, yardLayout(def, [], foot, 'all'), [], foot, foot.clone())
  w.walker.placeAt({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 })
  w.frame = craft
  const pilot = new BenchPilot(craft, 72, () => speedClass(states()))
  w.setSeats([HELM])
  w.onSeat = (s) => {
    if (s.name === TERN_HELM_SEAT) w.startPilot(pilot)
  }
  return { w, craft, pilot, hint }
}
const frames = (w: BenchWalk, n: number, pilot?: BenchPilot) => {
  for (let i = 0; i < n; i++) {
    if (pilot && w.pilot !== pilot) pilot.idle(1 / 60)
    w.update(1 / 60)
  }
}
const hold = (w: BenchWalk, code: string, n: number, pilot?: BenchPilot) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  frames(w, n, pilot)
  window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}
const press = (code: string) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}
const feet = (w: BenchWalk) => new Vector3(w.walker.position.x, w.walker.feetY, w.walker.position.z)
/** At the helm: Shift until the yacht is `y` m up, then let go (sails folded or raised, it climbs at ≤ 5 m/s here). */
const climb = (w: BenchWalk, y: number) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }))
  for (let i = 0; i < 6000 && (w.frame?.position.y ?? 0) < y; i++) w.update(1 / 60)
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft' }))
  frames(w, 1)
}
/** Walk him forward into the helm seat's zone (it locks him and the scene hook takes the helm), then let go of W. */
const board = (w: BenchWalk) => {
  hold(w, 'KeyW', 240)
  expect(w.seated?.name).toBe(TERN_HELM_SEAT)
  frames(w, 1)
}

describe('the speed classes (owner 2026-12-07)', () => {
  it('raised: full; folded, a change still moving, or no sails set: slow (≤ TERN_SLOW_MS)', () => {
    expect(speedClass(RAISED)).toBe('full')
    expect(speedClass(FOLDED)).toBe('slow')
    expect(speedClass({ sails: { from: 'folded', to: 'raised', t: 0.9 } })).toBe('slow')
    expect(speedClass({})).toBe('slow')
    expect(ternCap('slow').max).toBe(TERN_SLOW_MS)
    expect(ternCap('full').max).toBeGreaterThan(1000)
  })

  it('folded top speed 10 m/s on every grade (owner 2026-12-13: "increase the max speed without sails by half", then "increase base speed to 10"); near the ground the altitude cap still binds. KNOWN POSITIVE: the old 7.5 m/s fails it', () => {
    const OLD = 7.5
    const grades = [TOY, profileFor('pseudo-real')!, comboProfile(combination('PS'))]
    for (const g of grades) {
      const atStation = speedCap(g.station.altitudeM, ternCap('slow'))
      expect(atStation).toBe(10)
      expect(speedCap(g.station.altitudeM, { ...ternCap('slow'), max: OLD })).not.toBe(10) // KNOWN POSITIVE
      expect(speedCap(g.station.altitudeM, ternCap('full'))).toBeGreaterThan(10) // raised: unchanged, far above
    }
    expect(ternCap('full').max).toBe(24000) // the sails-raised top, untouched
    expect(speedCap(10, ternCap('slow'))).toBe(4) // 10 m up: 0.4 × altitude, as before
    expect(speedCap(2, ternCap('slow'))).toBe(2) // touchdown: the 2 m/s floor, as before
    expect(speedCap(25, ternCap('slow'))).toBe(10) // where the altitude cap stops binding (was 18.75 m at 7.5, 12.5 m at 5)
    expect(speedCap(18.75, ternCap('slow'))).toBe(7.5) // below 25 m the altitude cap, as before
  })

  it('keys on the rev-47 def: its `sails` set starts `folded` and has `raised`; its seat `pilotBed` exists', () => {
    const asset = assetFromModule('YACHT_TERN_DRAFT', draft as unknown as Record<string, unknown>)
    const set = asset.poses!.find((s) => s.name === TERN_FOLD_SET)!
    expect(Object.keys(set.poses)).toEqual([TERN_FOLDED, TERN_RAISED])
    expect(asset.seats!.map((s) => s.name)).toContain(TERN_HELM_SEAT)
    // through the game's clock: the def pose is slow, the sail button's toggle raises to full, folding back is slow
    const clock = new PoseClock()
    const st = (now: number) => ({ [set.name]: clock.state(set, now) })
    expect(speedClass(st(0))).toBe('slow')
    clock.toggle(set, 0)
    expect(speedClass(st(1000))).toBe('slow') // raising
    expect(speedClass(st(5000))).toBe('full') // raised
    clock.toggle(set, 5000)
    expect(speedClass(st(6000))).toBe('slow') // folding
    expect(speedClass(st(7100))).toBe('slow') // folded
  })
})

describe('boarding and flying the Tern (L77)', () => {
  it('slow frames (several fixed steps each): boarding with W held hands no thrust over, and a held course survives', async () => {
    const { w, craft, pilot } = await yard(() => RAISED)
    board(w)
    climb(w, 40)
    hold(w, 'KeyW', 300)
    press('KeyX')
    press('KeyF')
    const v = pilot.ship.speed
    expect(pilot.autopilot).toBe('hold')
    w.walker.placeAt({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 })
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
    for (let i = 0; i < 60 && w.pilot !== pilot; i++) {
      pilot.idle(0.1)
      w.update(0.1)
    }
    expect(w.pilot).toBe(pilot)
    w.update(0.1)
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }))
    expect(pilot.autopilot).toBe('hold')
    expect(pilot.ship.speed).toBeGreaterThan(0.98 * v)
    expect(craft.position.y).toBeGreaterThan(30)
    w.dispose()
  })

  it('the W that walked him into the helm does not launch the yacht: the helm takes keys once they are let go', async () => {
    const { w, craft, pilot } = await yard()
    hold(w, 'KeyW', 400) // walks in and keeps W held long after the seat locks
    expect(w.pilot).toBe(pilot)
    expect(craft.position.length()).toBeLessThan(1e-9)
    frames(w, 1)
    hold(w, 'KeyW', 60)
    expect(craft.position.length()).toBeGreaterThan(0.1)
    w.dispose()
  })

  it('known negative: sails folded, W high up stays at manoeuvring speed; raised, the same W runs past it', async () => {
    let states = FOLDED
    const { w, craft, pilot } = await yard(() => states)
    board(w)
    climb(w, 40)
    hold(w, 'KeyW', 300)
    expect(pilot.ship.mode).toBe('thrust')
    expect(pilot.ship.speed).toBeGreaterThan(TERN_SLOW_MS * 0.9)
    expect(pilot.ship.speed).toBeLessThanOrEqual(TERN_SLOW_MS + 1e-6)
    expect(pilot.ship.speed).toBeGreaterThan(7.5 * 1.1) // flown past the old 7.5 m/s cap (owner 2026-12-13: "increase base speed to 10")
    expect(craft.position.y).toBeGreaterThan(30)
    states = RAISED
    hold(w, 'KeyW', 300)
    expect(pilot.ship.speed).toBeGreaterThan(1.5 * TERN_SLOW_MS) // 15 m/s: at 40 m up the raised speed is the altitude cap's 16
    w.dispose()
  })

  it('folding at speed brings it back down to manoeuvring speed', async () => {
    let states = RAISED
    const { w, pilot } = await yard(() => states)
    board(w)
    climb(w, 40)
    hold(w, 'KeyW', 300)
    expect(pilot.ship.speed).toBeGreaterThan(1.5 * TERN_SLOW_MS) // 15 m/s: at 40 m up the raised speed is the altitude cap's 16
    states = { sails: { from: 'raised', to: 'folded', t: 0.1 } }
    hold(w, 'KeyW', 300)
    expect(pilot.ship.speed).toBeLessThanOrEqual(TERN_SLOW_MS + 1e-3)
    w.dispose()
  })

  it('no keys: the yacht stays put; his body stays in the seat while it flies; the hint is the helm\'s', async () => {
    const { w, craft, pilot, hint } = await yard()
    board(w)
    const him = feet(w)
    frames(w, 60)
    expect(craft.position.length()).toBeLessThan(1e-9)
    expect(hint.textContent).toContain(PILOT_HINT)
    hold(w, 'KeyW', 120)
    expect(craft.position.length()).toBeGreaterThan(1)
    expect(feet(w).distanceTo(him)).toBeLessThan(1e-3) // the walker did not take the keys
    expect(w.toggleView()).toBe(false) // no inspect from the helm
    w.dispose()
  })

  it('Shift climbs, C sinks but never below the floor; a turn target swings the hull at the ship\'s own rate', async () => {
    const { w, craft, pilot } = await yard()
    board(w)
    hold(w, 'ShiftLeft', 120)
    expect(craft.position.y).toBeGreaterThan(1)
    frames(w, 300)
    const before = craft.position.y
    hold(w, 'KeyC', 60)
    expect(craft.position.y).toBeLessThan(before)
    hold(w, 'KeyC', 600)
    expect(craft.position.y).toBe(0)
    pilot.look(-(Math.PI / 2) / 0.003, 0)
    frames(w, 6)
    const yawOf = () => 2 * Math.atan2(craft.quaternion.y, craft.quaternion.w)
    expect(yawOf()).toBeGreaterThan(0.05)
    expect(yawOf()).toBeLessThan(Math.PI / 2 - 0.3) // a lag, not a snap
    frames(w, 90)
    expect(yawOf()).toBeCloseTo(Math.PI / 2, 2)
    const x0 = craft.position.x
    hold(w, 'KeyW', 60)
    expect(craft.position.x).toBeLessThan(x0 - 0.5) // W along the turned hull: −x
    w.dispose()
  })

  it('E leaves the helm on foot, autopilot off: keys walk him, the yacht keeps its speed then coasts out', async () => {
    const { w, craft, pilot } = await yard()
    board(w)
    hold(w, 'KeyW', 90)
    const v = pilot.ship.speed
    expect(v).toBeGreaterThan(1)
    press('KeyF')
    expect(w.pilot).toBeNull()
    expect(w.seated).toBeNull()
    frames(w, 1, pilot)
    expect(pilot.ship.speed).toBeGreaterThan(0.9 * v) // no dead stop (tr.leaveV)
    frames(w, 180, pilot)
    expect(pilot.ship.speed).toBeGreaterThan(0.2 * v) // coasting over leaveCoastS, not stopped
    frames(w, 1800, pilot)
    expect(pilot.ship.speed).toBe(0)
    const rest = craft.position.clone()
    const p0 = feet(w)
    hold(w, 'KeyS', 60, pilot)
    expect(feet(w).distanceTo(p0)).toBeGreaterThan(0.5) // on foot again
    expect(craft.position.distanceTo(rest)).toBeLessThan(1e-6) // his walking does not move the yacht
    w.dispose()
  })

  it('autopilot at speed keeps the course taken; known negative: without it the dampers stop the yacht', async () => {
    for (const on of [false, true]) {
      const { w, pilot } = await yard(() => RAISED)
      board(w)
      climb(w, 40)
      hold(w, 'KeyW', 300)
      const v = pilot.ship.vel.clone()
      expect(v.length()).toBeGreaterThan(1.5 * TERN_SLOW_MS) // 15 m/s: at 40 m up the raised speed is the altitude cap's 16
      if (on) press('KeyX')
      expect(pilot.autopilot).toBe(on ? 'hold' : 'off')
      frames(w, 300)
      if (on) {
        expect(pilot.ship.vel.distanceTo(v)).toBeLessThan(0.02 * v.length()) // same direction, same speed
        expect(w.pilot).toBe(pilot)
      } else expect(pilot.ship.speed).toBeLessThan(0.5 * v.length())
      w.dispose()
    }
  })

  it('autopilot at manoeuvring speed slows to a stop and hovers; a thrust key takes it back', async () => {
    const { w, craft, pilot, hint } = await yard(() => FOLDED)
    board(w)
    climb(w, 10)
    hold(w, 'KeyW', 120)
    expect(pilot.ship.speed).toBeGreaterThan(1)
    press('KeyX')
    expect(pilot.autopilot).toBe('stop')
    frames(w, 300)
    expect(hint.textContent).toContain('autopilot: stopping')
    expect(pilot.ship.speed).toBeLessThan(1e-3)
    const y = craft.position.y
    expect(y).toBeGreaterThan(5) // it hovers where it stopped
    frames(w, 120)
    expect(craft.position.y).toBeCloseTo(y, 6)
    hold(w, 'KeyW', 30)
    expect(pilot.autopilot).toBe('off')
    expect(pilot.ship.speed).toBeGreaterThan(0.5)
    w.dispose()
  })

  it('he may leave the helm in flight: with the autopilot holding course the yacht flies on without him', async () => {
    const { w, craft, pilot } = await yard(() => RAISED)
    board(w)
    climb(w, 40)
    hold(w, 'KeyW', 300)
    press('KeyX')
    const v = pilot.ship.speed
    press('KeyF')
    expect(w.pilot).toBeNull()
    expect(w.seated).toBeNull()
    const z0 = craft.position.z
    frames(w, 180, pilot)
    expect(pilot.ship.speed).toBeGreaterThan(0.98 * v) // flying on, not coasting out
    expect(z0 - craft.position.z).toBeGreaterThan(2.5 * v) // 3 s at speed
    w.dispose()
  })

  it('the camera rides the craft: after a flight the walk camera is in the world beside the moved yacht', async () => {
    const { w, craft } = await yard()
    board(w)
    hold(w, 'ShiftLeft', 360)
    press('KeyF')
    frames(w, 60)
    const cam = (w as unknown as { camera: PerspectiveCamera }).camera
    expect(craft.position.y).toBeGreaterThan(8)
    expect(cam.position.y).toBeGreaterThan(craft.position.y) // his chase above the raised deck, not at the yard floor
    expect(cam.position.distanceTo(craft.position)).toBeLessThan(15)
    w.dispose()
  })
})
