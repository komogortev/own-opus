import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { SPEED_CAP, circularSpeed, orbitStep, speedCap, steerVelocity } from './shipPhysics'

describe('speedCap', () => {
  it('is proportional to altitude between the floor and the ceiling', () => {
    expect(speedCap(100)).toBeCloseTo(100 * SPEED_CAP.perSecond, 9)
    expect(speedCap(200)).toBeCloseTo(2 * speedCap(100), 9)
    // Fast far out, slow near a planet: the ratio is the altitude ratio.
    expect(speedCap(200) / speedCap(2)).toBeCloseTo(100, 9) // both inside the proportional band
  })

  it('clamps: never below the floor (even inside a body), never above the ceiling', () => {
    expect(speedCap(0)).toBe(SPEED_CAP.min)
    expect(speedCap(-5)).toBe(SPEED_CAP.min)
    expect(speedCap(1e9)).toBe(SPEED_CAP.max)
    // Negative control: a mid altitude is neither clamp.
    const mid = speedCap(50)
    expect(mid).toBeGreaterThan(SPEED_CAP.min)
    expect(mid).toBeLessThan(SPEED_CAP.max)
  })
})

describe('steerVelocity', () => {
  it('moves toward the target by at most accel·dt', () => {
    const v = new Vector3(0, 0, 0)
    steerVelocity(v, new Vector3(10, 0, 0), 30, 0.1)
    expect(v.x).toBeCloseTo(3, 9)
    steerVelocity(v, new Vector3(10, 0, 0), 1000, 0.1) // limit not binding: lands on target
    expect(v.x).toBeCloseTo(10, 9)
  })
})

describe('orbitStep (orbit assist)', () => {
  const mu = 1923 // planet-b: G·M with G = 1, surface gravity 9.81, radius 14
  const run = (assist: boolean, seconds: number) => {
    const rel = new Vector3(30, 0, 0)
    // Bad entry: half circular speed tangentially, falling in at 3 units/s.
    const vel = new Vector3(-3, 0, 0.5 * circularSpeed(mu, 30))
    const dt = 1 / 60
    let rMin = Infinity
    let rMax = 0
    for (let t = 0; t < seconds; t += dt) {
      orbitStep(
        rel,
        vel,
        mu,
        dt,
        assist ? { tau: 1, radialTau: 4, targetRadius: 30, minRadius: 18, maxRadius: 95, accel: 100 } : null,
      )
      rel.addScaledVector(vel, dt)
      if (t > seconds - 20) {
        rMin = Math.min(rMin, rel.length())
        rMax = Math.max(rMax, rel.length())
      }
    }
    const r = rel.length()
    const vr = vel.dot(rel.clone().normalize())
    return { r, vr, speed: vel.length(), vc: circularSpeed(mu, r), rMin, rMax }
  }

  it('converges to a circular orbit at sqrt(mu/r) near the target radius', () => {
    const o = run(true, 60)
    expect(Math.abs(o.speed - o.vc) / o.vc).toBeLessThan(0.01)
    expect(Math.abs(o.vr) / o.vc).toBeLessThan(0.01)
    expect(Math.abs(o.r - 30) / 30).toBeLessThan(0.02)
    expect((o.rMax - o.rMin) / o.r).toBeLessThan(0.01) // the last 20 s are round
  })

  it('known positive: without the assist the same entry is not circular', () => {
    const o = run(false, 60)
    // Ballistic: an eccentric orbit; the roundness check above must fail on it.
    expect((o.rMax - o.rMin) / o.r).toBeGreaterThan(0.2)
  })
})
