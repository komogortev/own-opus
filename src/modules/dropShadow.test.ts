/**
 * PLAN S4 H4.4 cue 2: the drop shadow's geometry on a sphere ground.
 * Gates: straight down, its centre is the ground point under her (also when her centre is under the ground sphere);
 * its fill faces the sky (front faces up: not culled from above); its span is the hull's.
 * KNOWN POSITIVE: the same fill wound the other way counts every triangle as facing the ground.
 */
import { describe, expect, it } from 'vitest'
import { Quaternion, Vector3, type Mesh } from 'three'
import { DropShadow, SHADOW_RING, hull2d, resample } from './dropShadow'

const R = 1_000
const ground = () => R
// a 72 × 10 × 6 m box hull
const box = new Float32Array([-5, -3, -36, 5, -3, -36, -5, 3, -36, 5, 3, -36, -5, -3, 36, 5, -3, 36, -5, 3, 36, 5, 3, 36])

describe('H4.4 drop shadow', () => {
  it('lies under her, faces the sky, spans her hull', () => {
    const s = new DropShadow(box)
    const her = new Vector3(0.3, 1, 0.2).normalize().multiplyScalar(R + 120)
    s.update(her, new Quaternion(), her.clone().normalize().negate(), ground)
    expect(s.centre.distanceTo(her.clone().normalize().multiplyScalar(R))).toBeLessThan(1e-6)
    expect(s.facingDown()).toBe(0)
    expect(s.extent).toBeGreaterThan(72)
    expect(s.extent).toBeLessThan(74)
    // her centre under the ground sphere (her origin below her hull, a few metres up): still the ground point under her
    const low = her.clone().normalize().multiplyScalar(R - 2)
    s.update(low, new Quaternion(), low.clone().normalize().negate(), ground)
    expect(s.centre.length()).toBeCloseTo(R, 6)
    // KNOWN POSITIVE: wound the other way, every fill triangle faces the ground
    const fill = s.group.children[0] as Mesh
    const idx = Array.from(fill.geometry.getIndex()!.array)
    const flipped: number[] = []
    for (let i = 0; i < idx.length; i += 3) flipped.push(idx[i], idx[i + 2], idx[i + 1])
    fill.geometry.setIndex(flipped)
    expect(s.facingDown()).toBe(SHADOW_RING * 3)
    s.dispose()
  })

  it('outlines and resamples', () => {
    expect(hull2d([0, 1, 1, 0, 0.5], [0, 0, 1, 1, 0.5])).toHaveLength(4)
    const ring = resample([[0, 0], [2, 0], [2, 2], [0, 2]], 8)
    expect(ring).toHaveLength(8)
    expect(ring[2]).toEqual([2, 0])
  })
})
