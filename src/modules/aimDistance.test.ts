import { describe, expect, it } from 'vitest'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three'
import { formatDistance, groundHit, meshHit, type GroundShape } from './aimDistance'
import { markerPoints, projectDirection } from './flightMarkersMount'
import type { BenchPilot } from '@/forge/pilot'

const R = 2000
const smooth: GroundShape = { surfaceRadiusAt: () => R, maxRadius: R }
// hills: 120 m tall, about 300 m apart over a 2 km planet
const hills: GroundShape = { surfaceRadiusAt: (d) => { const n = d.clone().normalize(); return R + 60 + 60 * Math.sin(n.x * 21) * Math.cos(n.z * 17) }, maxRadius: R + 120 }

/** Brute force: the first 5 cm sample under the ground. */
function brute(o: Vector3, d: Vector3, g: GroundShape, to: number): number {
  const p = new Vector3()
  for (let s = 0; s <= to; s += 0.05) if (p.copy(o).addScaledVector(d, s).length() <= g.surfaceRadiusAt(p)) return s
  return Infinity
}

describe('aim distance: the ground (readouts R3)', () => {
  it('straight down onto a sphere: the height; up, or past the limb: none', () => {
    expect(groundHit(new Vector3(0, R + 100, 0), new Vector3(0, -1, 0), smooth)).toBeCloseTo(100, 2)
    expect(groundHit(new Vector3(0, R + 100, 0), new Vector3(0, 1, 0), smooth)).toBe(Infinity)
    expect(groundHit(new Vector3(0, R + 100, 0), new Vector3(1, 0, 0), smooth)).toBe(Infinity) // level: over the limb
    expect(groundHit(new Vector3(0, R - 1, 0), new Vector3(1, 0, 0), smooth)).toBe(0) // under the ground
  })

  it('over hills at shallow and steep angles: equal to a 5 cm brute-force march within 1 m', () => {
    const o = new Vector3(0, R + 400, 0)
    let hit = 0
    let miss = 0
    for (const down of [0.15, 0.3, 0.6, 1]) {
      for (const az of [0, 1.3, 2.9, 4.4]) {
        const d = new Vector3(Math.cos(az), -down, Math.sin(az)).normalize()
        const got = groundHit(o, d, hills)
        const want = brute(o, d, hills, 6000)
        if (Number.isFinite(want)) hit++
        else miss++
        expect(Number.isFinite(got)).toBe(Number.isFinite(want))
        if (Number.isFinite(want)) expect(Math.abs(got - want)).toBeLessThan(1)
      }
    }
    expect(hit).toBeGreaterThanOrEqual(8) // both kinds exercised: hits, and level rays over the limb
    expect(miss).toBeGreaterThanOrEqual(1)
  })

  it('KNOWN POSITIVE: the sphere under the hills reads a different distance (the hills are seen)', () => {
    const o = new Vector3(0, R + 400, 0)
    const d = new Vector3(1, -1.2, 0.4).normalize()
    expect(Number.isFinite(groundHit(o, d, hills))).toBe(true)
    expect(Math.abs(groundHit(o, d, hills) - groundHit(o, d, smooth))).toBeGreaterThan(5)
  })
})

describe('aim distance: meshes', () => {
  const box = (z: number) => {
    const m = new Mesh(new BoxGeometry(10, 10, 2), new MeshBasicMaterial())
    m.position.set(0, 0, z)
    m.updateMatrixWorld()
    return m
  }
  it('the nearest visible mesh, her hull skipped', () => {
    const her = new Group()
    const hull = box(-20)
    her.add(hull)
    const far = box(-50)
    const root = new Group()
    root.add(her, far)
    root.updateMatrixWorld(true)
    const o = new Vector3()
    const d = new Vector3(0, 0, -1)
    expect(meshHit(o, d, [root], [])).toBeCloseTo(19, 6) // KNOWN POSITIVE: her hull, not skipped
    expect(meshHit(o, d, [root], [her])).toBeCloseTo(49, 6)
    far.visible = false
    expect(meshHit(o, d, [root], [her])).toBe(Infinity)
  })
})

describe('the aim figure', () => {
  it('reads m under a km, km with one decimal, whole km past 100, ∞ for sky', () => {
    expect([formatDistance(340.4), formatDistance(1234), formatDistance(64_000), formatDistance(123_456), formatDistance(Infinity)]).toEqual(['340 m', '1.2 km', '64.0 km', '123 km', '∞'])
  })
})

describe('prograde and retrograde on screen', () => {
  const cam = () => {
    const c = new PerspectiveCamera(60, 2, 0.1, 1e6)
    c.position.set(5, 3, 2)
    c.lookAt(5, 3, -100)
    c.updateMatrixWorld()
    return c
  }
  it('straight ahead is the centre; behind the eye, none', () => {
    const c = cam()
    expect(projectDirection(c, new Vector3(0, 0, -1), 800, 400)).toEqual({ x: 400, y: 200 })
    expect(projectDirection(c, new Vector3(0, 0, 1), 800, 400)).toBeNull()
    const right = projectDirection(c, new Vector3(1, 0, -1).normalize(), 800, 400)!
    expect(right.x).toBeGreaterThan(400)
    expect(right.y).toBeCloseTo(200, 6)
  })
  it('stopped (under the stop share), no markers; moving, prograde ahead and retrograde behind', () => {
    const pilot = (v: Vector3, fill: number) => ({ motionInCraft: (o: Vector3) => o.copy(v), gaugeFill: () => fill }) as unknown as BenchPilot
    expect(markerPoints(pilot(new Vector3(0, 0, -5), 0.01), cam(), 800, 400)).toEqual({ pro: null, retro: null })
    const m = markerPoints(pilot(new Vector3(0, 0, -50), 0.5), cam(), 800, 400)
    expect(m.pro).toEqual({ x: 400, y: 200 })
    expect(m.retro).toBeNull()
  })
})
