/**
 * The Sun as a target (owner 2026-12-14: "Why is Sun not targetable?"): class 'Star', name "Sun", at the system's
 * origin (the frames are star-centred), still, its radius the profile's; lockable like a planet; distances at AU scale
 * read in AU. KNOWN POSITIVE: main (`30b4425`) lists no star target (the first test fails there).
 */
import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Sphere, Vector3 } from 'three'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { UniverseFrames } from '@/universe/station'
import { bracketTargets, lockReadout, selectBrackets } from './bracketTargets'
import { formatDistance } from './aimDistance'

const AU = 149_597_870_700

function at(profile: ScaleProfile, t = 5000) {
  const frames = new UniverseFrames(profile.planets, profile.station)
  const ts = bracketTargets(frames, profile.station.id, new Sphere(new Vector3(), 800), t, profile.star)
  return { frames, ts, sun: ts.find((t) => t.id === 'star') }
}

describe('the Sun is a target', () => {
  for (const profile of [TOY, PSEUDO_REAL]) {
    it(`${profile.grade}: listed as "Sun", class Star, at the origin, still, the profile's radius`, () => {
      const { sun } = at(profile)
      expect(sun).toBeDefined()
      expect(sun!.cls).toBe('Star')
      expect(sun!.name).toBe('Sun')
      expect(sun!.world.length()).toBe(0)
      expect(sun!.velocity.length()).toBe(0)
      expect(sun!.radius).toBe(profile.star.radiusM)
    })
  }

  it('pseudo-real: from the station on its day side it is small on screen and gets a bracket; locked, its distance is the station\'s from the origin less its radius (0.01 AU on this grade)', () => {
    const { ts, sun } = at(PSEUDO_REAL, 7700) // at t 5000 the station is in Earth's shadow: Earth hides the Sun, as it should
    const station = ts.find((t) => t.cls === 'Station')!
    const cam = new PerspectiveCamera(65, 16 / 9, 0.05, 1e14)
    cam.lookAt(sun!.scene)
    cam.updateMatrixWorld()
    const W = 1600, H = 900
    const project = (p: Vector3) => {
      const v = p.clone().project(cam)
      return v.z > 1 || v.z < -1 ? null : { x: ((v.x + 1) * W) / 2, y: ((1 - v.y) * H) / 2 }
    }
    const pxPerRad = H / 2 / Math.tan((65 / 2) * (Math.PI / 180))
    const got = selectBrackets(ts, new Vector3(), project, pxPerRad, 'star')
    expect(got[0]?.t.id).toBe('star')
    expect(selectBrackets(ts, new Vector3(), project, pxPerRad).some((g) => g.t.id === 'star')).toBe(true) // unlocked too: small
    const r = lockReadout(sun!.world.clone().sub(station.world), sun!.velocity.clone().sub(station.velocity), sun!.radius)
    expect(r.distance).toBeCloseTo(station.world.length() - sun!.radius, 0)
    expect(r.distance / AU).toBeCloseTo(0.01, 3)
    expect(formatDistance(r.distance)).toMatch(/^1\.\d\d million km$/)
  })

  it('pseudo-real: with the station in Earth\'s shadow (t 5000) Earth hides the Sun, locked or not', () => {
    const { ts, sun } = at(PSEUDO_REAL, 5000)
    const cam = new PerspectiveCamera(65, 16 / 9, 0.05, 1e14)
    cam.lookAt(sun!.scene)
    cam.updateMatrixWorld()
    const project = (p: Vector3) => {
      const v = p.clone().project(cam)
      return v.z > 1 || v.z < -1 ? null : { x: ((v.x + 1) * 800), y: ((1 - v.y) * 450) }
    }
    expect(selectBrackets(ts, new Vector3(), project, 700, 'star').some((g) => g.t.id === 'star')).toBe(false)
  })

  it('the Sun hides what lies behind it from the eye, and not what lies in front (it is a body among the occluders)', () => {
    const sun = { id: 'star', cls: 'Star' as const, name: 'Sun', scene: new Vector3(0, 0, -10_000), world: new Vector3(), velocity: new Vector3(), radius: 100 }
    const back = { id: 'b', cls: 'Station' as const, name: 'b', scene: new Vector3(0, 0, -20_000), world: new Vector3(), velocity: new Vector3(), radius: 5 }
    const front = { ...back, id: 'f', scene: new Vector3(0, 0, -5_000) }
    const project = (p: Vector3) => ({ x: 800 + (p.x / -p.z) * 700, y: 450 - (p.y / -p.z) * 700 })
    const ids = selectBrackets([sun, back, front], new Vector3(), project, 700).map((g) => g.t.id)
    expect(ids).toContain('f')
    expect(ids).not.toContain('b')
    // KNOWN POSITIVE: the same target off the Sun's disc is shown
    expect(selectBrackets([sun, { ...back, scene: new Vector3(3_000, 0, -20_000) }], new Vector3(), project, 700).map((g) => g.t.id)).toContain('b')
  })
})

describe('distances at AU scale', () => {
  it('from 0.1 AU in AU; from a million km in millions; below, km as before', () => {
    expect(formatDistance(AU)).toBe('1.00 AU')
    expect(formatDistance(0.1 * AU)).toBe('0.10 AU')
    expect(formatDistance(0.01 * AU)).toBe('1.50 million km')
    expect(formatDistance(384_400_000)).toBe('384400 km')
    expect(formatDistance(12_345)).toBe('12.3 km')
  })
})
