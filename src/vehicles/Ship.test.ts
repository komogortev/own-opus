import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import type { Attractor } from '@/layers/system/SystemLayer'
import { Ship } from './Ship'
import { SPEED_CAP } from './shipPhysics'

const planet = (x = 0): Attractor => ({
  id: 'p',
  kind: 'planet',
  position: new Vector3(x, 0, 0),
  radius: 10,
  surfaceRadius: 10.5,
  soiRadius: 80,
  mu: 1000,
  velocity: new Vector3(),
})
const dt = 1 / 60

describe('Ship', () => {
  it('locks to a planet inside its SOI, keeps the world position continuous, releases outside', () => {
    const p = planet()
    const ship = new Ship(() => [p])
    ship.place(new Vector3(0, 0, 100)) // outside (SOI 80)
    expect(ship.frame).toBeNull()
    const changes: (string | null)[] = []
    ship.onFrameChange = (f) => changes.push(f?.id ?? null)
    for (let i = 0; i < 600 && !ship.frame; i++) ship.update(dt, { thrust: new Vector3(0, 0, -1) })
    expect(ship.frame).toBe(p)
    const before = ship.worldPosition.clone()
    const relVel = ship.vel.clone()
    // The frame carries the ship: move the planet, the ship moves with it.
    p.position.x += 5
    ship.update(dt)
    expect(ship.worldPosition.x - before.x).toBeCloseTo(5 + relVel.x * dt, 1)
    // Fly out: released only beyond 1.05 × SOI.
    for (let i = 0; i < 2000 && ship.frame; i++) ship.update(dt, { thrust: new Vector3(0, 0, 1) })
    expect(ship.frame).toBeNull()
    expect(ship.worldPosition.distanceTo(p.position)).toBeGreaterThan(80 * 1.05 - 1)
    expect(changes).toEqual(['p', null])
  })

  it('hysteresis: hovering between SOI and 1.05 × SOI does not toggle the lock', () => {
    const p = planet()
    const ship = new Ship(() => [p])
    ship.place(new Vector3(0, 0, 79)) // inside: locked
    expect(ship.frame).toBe(p)
    let n = 0
    ship.onFrameChange = () => n++
    ship.assist = false
    // Pin the ship at 82 (between enter 80 and exit 84) and step: no release.
    for (let i = 0; i < 60; i++) {
      ship.rel.set(0, 0, 82)
      ship.vel.set(0, 0, 0)
      ship.update(dt)
    }
    expect(n).toBe(0)
    // Negative control: placed fresh at 82, it is NOT locked (entry needs ≤ 80).
    const fresh = new Ship(() => [p])
    fresh.place(new Vector3(0, 0, 82))
    expect(fresh.frame).toBeNull()
  })

  it('speed: full thrust reaches the altitude cap, which is lower near the planet; dampers stop it', () => {
    const p = planet()
    const far = new Ship(() => [p])
    far.place(new Vector3(0, 0, 600))
    for (let i = 0; i < 300; i++) far.update(dt, { thrust: new Vector3(1, 0, 0) })
    expect(far.speed / far.cap).toBeCloseTo(1, 2)
    expect(far.cap).toBe(SPEED_CAP.max) // deep space: at the ceiling
    const near = new Ship(() => [p])
    near.place(new Vector3(0, 0, 30)) // altitude 20: cap 10 units/s
    for (let i = 0; i < 400; i++) near.update(dt, { thrust: new Vector3(1, 0, 0) }) // rampS 3.3 s
    // Tangential thrust inside the SOI runs up to the tangential cap (≥ 1.5 × circular speed). A
    // straight +X thrust gains a radial part as the ship moves, which the lower altitude cap bounds.
    expect(near.speed / near.capTangential).toBeCloseTo(1, 1)
    expect(near.capTangential).toBeGreaterThanOrEqual(near.cap)
    expect(near.cap).toBeLessThan(SPEED_CAP.max) // proportional regime, below the ceiling
    expect(near.speed).toBeLessThan(far.speed / 2)
    // No input outside any SOI: the dampers stop the ship (exponential, τ = rampS 3.3 s, then the
    // minAccel floor: ≈ 22 s from the 100 units/s ceiling).
    for (let i = 0; i < 60 * 30; i++) far.update(dt)
    expect(far.mode).toBe('damp')
    expect(far.speed).toBeLessThan(1e-6)
  })
})
