/**
 * Ship, spectator and transition measurements, reported in metres and seconds (system layer
 * 1 unit = 250 m since S3c; the adapter converts). Needs a DOM (happy-dom) for the Player /
 * FreeFlyCamera input listeners.
 */
import type { ShipSpec } from '@/vehicles/Ship'
import { DT, PerspectiveCamera, Player, ShipPilot, Vector3, circularSpeed, makeFlightRig, runTransfer } from './adapters/shipAdapter'
import type { Measurement } from './harness'

const UP = new Vector3(0, 1, 0)

export interface FlightOptions {
  ship?: Partial<ShipSpec>
}

export function measureShip(o: FlightOptions = {}): Measurement[] {
  const out: Measurement[] = []
  const rig = makeFlightRig()
  const a = rig.body('planet-a')
  const m = rig.m
  const g = a.mu / (a.radius * a.radius)

  // Lift-off: thrust straight up from the surface, one step.
  {
    const s = rig.ship(o.ship)
    // At sea level + one hull length (the altitude the cap reads is above sea level, so a ship on
    // a 60 m peak sees a higher cap: 3.8 g there with rampS 0.75, 3.0 g with today's numbers).
    const r0 = a.radius + s.spec.length * 1.01
    s.place(a.position.clone().addScaledVector(UP, r0))
    s.update(DT, { thrust: UP.clone() })
    out.push({ id: 'ship.twr', value: s.speed / DT / g, note: 'gravity is not applied while thrusting (open owner question)' })
  }
  // Time to cruise in open space (above the ecliptic, far from every body).
  {
    const s = rig.ship(o.ship)
    s.place(new Vector3(0, 600, 0))
    let t = NaN
    for (let i = 1; i <= 60 * 60; i++) {
      s.update(DT, { thrust: UP.clone() })
      if (s.speed >= 0.9 * s.cap) {
        t = i * DT
        break
      }
    }
    out.push({ id: 'ship.cruiseT', value: Number.isNaN(t) ? null : t })
  }
  // Caps near the surface and in low orbit (frame locked), thrusting straight down.
  const capAt = (alt: number) => {
    const s = rig.ship(o.ship)
    const r = a.radius + alt
    s.place(a.position.clone().addScaledVector(UP, r))
    s.update(DT, { thrust: UP.clone().negate() })
    return { cap: s.cap, capT: s.capTangential, vc: circularSpeed(a.mu, r) }
  }
  const c100 = capAt(100 / m)
  out.push({ id: 'ship.approach', value: c100.cap * m, note: 'radial (descent) cap' })
  out.push({ id: 'ship.capDescent', value: c100.cap / c100.vc })
  out.push({ id: 'ship.touch', value: capAt(0).cap * m })
  const low = capAt(a.radius * 0.1)
  out.push({ id: 'ship.capHand', value: low.capT / low.vc, note: `altitude cap alone ${(low.cap / low.vc).toFixed(2)} ×` })
  const v0 = circularSpeed(a.mu, a.radius)
  out.push({ id: 'ship.vOrbit', value: v0 * m, note: `R ${((a.radius * m) / 1000).toFixed(1)} km` })
  out.push({ id: 'ship.period', value: (2 * Math.PI * a.radius) / v0 })
  rig.dispose()

  // a → b trip (orbit phase t = 0, the slower of the two S3a phases).
  const rig2 = makeFlightRig(0)
  const tr = runTransfer(rig2.layer)
  out.push({ id: 'ship.trip', value: Number.isFinite(tr.releaseS) ? tr.releaseS : null, note: tr.reason })
  out.push({ id: 'ship.cruiseV', value: tr.peakSpeed * rig2.m })
  rig2.dispose()

  out.push(measureSoiKick(o))
  return out
}

/** Autopilot a → b; largest one-step world-velocity change around the SOI lock, over thrust · dt. */
export function measureSoiKick(o: FlightOptions = {}): Measurement {
  const rig = makeFlightRig(0)
  const from = rig.body('planet-a')
  const to = rig.body('planet-b')
  const s = rig.ship(o.ship)
  const r0 = from.radius * 3
  s.place(new Vector3(0, 0, r0).add(from.position), new Vector3(circularSpeed(from.mu, r0), 0, 0))
  const pilot = new ShipPilot(to)
  let prevPos = s.worldPosition.clone()
  let prevV: Vector3 | null = null
  // The body's motion used to land in the step AFTER the lock: judge the lock step through 30 after.
  let lockAt = -1
  let kick = 0
  for (let i = 0; i < 60 * 60; i++) {
    const wasLocked = s.frame === to
    rig.layer.tick(DT)
    const inp = pilot.steer(s, DT)
    s.update(DT, inp ?? undefined)
    const v = s.worldPosition.clone().sub(prevPos).divideScalar(DT)
    prevPos = s.worldPosition.clone()
    if (lockAt < 0 && !wasLocked && s.frame === to) lockAt = i
    if (prevV && lockAt >= 0) kick = Math.max(kick, v.clone().sub(prevV).length() / (s.accel * DT))
    prevV = v
    if (lockAt >= 0 && i >= lockAt + 30) break
  }
  rig.dispose()
  return lockAt < 0 ? { id: 'tr.soiKick', value: null, note: 'no SOI lock in 60 s' } : { id: 'tr.soiKick', value: kick }
}

function keyed(dom: HTMLElement) {
  return {
    down: (code: string) => dom.dispatchEvent(new KeyboardEvent('keydown', { code })),
    up: (code: string) => dom.dispatchEvent(new KeyboardEvent('keyup', { code })),
    drag: (dx: number) => {
      dom.dispatchEvent(new PointerEvent('pointerdown'))
      window.dispatchEvent(new PointerEvent('pointermove', { movementX: dx }))
      window.dispatchEvent(new PointerEvent('pointerup'))
    },
    wheel: (deltaY: number) => dom.dispatchEvent(new WheelEvent('wheel', { deltaY })),
  }
}

const yawOf = (q: { x: number; y: number; z: number; w: number }) => {
  const f = new Vector3(0, 0, -1).applyQuaternion(q as never)
  return Math.atan2(-f.x, -f.z)
}

/** The Playbox spectator: a Player with altitude-scaled speed, wired as `PlayboxModule` wires it. */
export function measureFly(): Measurement[] {
  const out: Measurement[] = []
  const rig = makeFlightRig()
  const m = rig.m
  const a = rig.body('planet-a')
  const cam = new PerspectiveCamera()
  const dom = document.createElement('div')
  const player = new Player(cam, dom, 1)
  player.useAltitudeSpeed(() => rig.layer.attractors(), rig.layer.params.unitsPerMetre)
  const k = keyed(dom)
  /** Puts the eye `altM` above planet-a's north pole (or at `at`), looking along +X. */
  const put = (altM: number, at?: Vector3) => {
    const p = at ?? a.position.clone().addScaledVector(UP, a.radius + altM / m)
    player.teleport([p.x, p.y, p.z], [p.x + 1, p.y, p.z])
  }
  const hold = (codes: string[], s: number) => {
    const p0 = cam.position.clone()
    codes.forEach(k.down)
    for (let i = 0; i < s * 60; i++) player.update(DT)
    codes.forEach(k.up)
    return (cam.position.distanceTo(p0) / s) * m
  }
  put(100)
  const base = hold(['KeyW'], 1)
  out.push({ id: 'fly.base', value: base })
  put(100)
  // Over 3 steps each: over a second the eye climbs off the tangent plane and the altitude scale grows.
  put(100)
  const base3 = hold(['KeyW'], 0.05)
  put(100)
  out.push({ id: 'fly.boost', value: hold(['ShiftLeft', 'KeyW'], 0.05) / base3 })
  const s0 = player.controller.speed
  k.wheel(-100)
  out.push({ id: 'fly.wheel', value: player.controller.speed / s0 })
  for (let i = 0; i < 300; i++) k.wheel(100)
  put(1)
  out.push({ id: 'fly.min', value: hold(['KeyW'], 0.5) })
  for (let i = 0; i < 300; i++) k.wheel(-100)
  put(0, new Vector3(0, 4000, 0)) // 1,000 km above the ecliptic
  out.push({ id: 'fly.max', value: hold(['KeyW'], 0.1) })
  const y0 = yawOf(cam.quaternion)
  k.drag(100)
  player.update(DT)
  const dy = Math.abs(yawOf(cam.quaternion) - y0)
  out.push({ id: 'fly.look', value: dy > 0 ? dy / 100 : null, note: dy > 0 ? undefined : 'drag did not turn the view' })
  player.dispose()
  rig.dispose()
  return out
}

/** Boarding, leaving, hull turn rate: Player possessing a ship in open space. */
export function measureTransitions(o: FlightOptions = {}): Measurement[] {
  const out: Measurement[] = []
  const rig = makeFlightRig()
  const s = rig.ship(o.ship)
  s.place(new Vector3(0, 600, 0))
  const L = s.spec.length
  const cam = new PerspectiveCamera()
  const dom = document.createElement('div')
  cam.position.set(0, 600, 50 * L) // 50 hull lengths behind: a spectator watching the ship
  cam.lookAt(0, 600, 0)
  const player = new Player(cam, dom, 1)
  player.ship = s
  const k = keyed(dom)

  // Board: largest one-frame camera move relative to the hull over 2 s, / the start distance.
  const startDist = cam.position.distanceTo(s.worldPosition)
  // `prevRel` is read before the key: a cut board() makes inside the handler lands in the first step.
  let prevRel = cam.position.clone().sub(s.worldPosition)
  k.down('KeyB')
  k.up('KeyB')
  let jump = 0
  for (let i = 0; i < 120; i++) {
    rig.layer.tick(DT)
    player.update(DT)
    const rel = cam.position.clone().sub(s.worldPosition)
    jump = Math.max(jump, rel.distanceTo(prevRel))
    prevRel = rel
  }
  out.push({ id: 'tr.boardJump', value: player.aboard ? jump / startDist : null, note: player.aboard ? undefined : 'B did not board' })

  // Hull turn for a 1,000 px flick: the hull's yaw change in the next step.
  for (let i = 0; i < 180; i++) player.update(DT) // hull settles on the view
  const y0 = yawOf(s.object.quaternion)
  k.drag(1000)
  player.update(DT)
  let turned = Math.abs(yawOf(s.object.quaternion) - y0)
  if (turned > Math.PI) turned = 2 * Math.PI - turned
  out.push({ id: 'ship.turn', value: (turned / DT) * (180 / Math.PI) })

  // Leave at speed: thrust 2 s, then B; the spectator's speed three steps later.
  for (let i = 0; i < 180; i++) player.update(DT) // hull catches up with the view
  k.down('KeyW')
  for (let i = 0; i < 120; i++) {
    rig.layer.tick(DT)
    player.update(DT)
  }
  k.up('KeyW')
  const vShip = s.speed
  k.down('KeyB')
  k.up('KeyB')
  for (let i = 0; i < 3; i++) {
    rig.layer.tick(DT)
    player.update(DT)
    s.update(DT)
  }
  out.push({ id: 'tr.leaveV', value: vShip > 0 ? player.speed / vShip : null, note: `ship ${(vShip * rig.m).toFixed(0)} m/s at leave` })
  player.dispose()
  rig.dispose()
  return out
}
