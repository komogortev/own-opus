/**
 * Toy distances read as their real equivalents (owner 2026-12-14: "I would love to see equivalent of real distances with
 * real measurements while performing an our calculated kilometers equivalent underneath the hood", "Per target, real
 * distances"): the physics stays toy, the labels scale per target. Pseudo-real is unchanged.
 */
import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { COMBINATIONS, playedProfile } from '@/universe/combinations'
import { PSEUDO_REAL } from '@/universe/profiles'
import { SOLAR } from '@/universe/solarData'
import { UniverseFrames, stationOrbit } from '@/universe/station'
import type { StationLayer } from '@/station/StationLayer'
import { formatDistance } from './aimDistance'
import type { Target } from './bracketTargets'
import { NEAR_STATION_M, REAL_STATION_ALT_M, aimReal, realLabels, realScale } from './realDistance'
import { bracketViews } from './bracketsMount'

const toy = playedProfile(COMBINATIONS.find((c) => c.id === 'T2')!, 'toy')
const frames = new UniverseFrames(toy.planets, toy.station)
const earth = toy.planets.find((p) => p.id === 'planet-a')!
const moon = earth.moon!
const T = (id: string, cls: Target['cls']): Target => ({ id, cls, name: id, scene: new Vector3(), world: new Vector3(), velocity: new Vector3(), radius: 0 })
const real = realScale(frames, toy.station)

describe('toy: real-equivalent distances, per target', () => {
  it('the station\'s planet: height on an anchored curve (owner: "Anchored curve"): 0 → 0, the station\'s height → 400 km, the Moon\'s → its real one; KNOWN POSITIVE the old radius rule read the station\'s height as ~12,700 km', () => {
    const alt = stationOrbit(toy.station).semiMajorAxis - earth.radiusM // 4 km
    const moonH = moon.orbit.semiMajorAxis - earth.radiusM
    const h = (d: number) => real(T('planet-a', 'Planet'), d, 'planet-a')
    expect(h(0)).toBe(0)
    expect(h(alt) / 1000).toBeCloseTo(REAL_STATION_ALT_M / 1000, 6)
    expect(h(alt / 2) / 1000).toBeCloseTo(200, 6) // below the station × 100
    expect(h(moonH) / 1000).toBeCloseTo(384_400 - SOLAR.earth.diameterKm / 2, 0) // the Moon's centre's height
    const mid = h((alt + moonH) / 2)
    expect(mid).toBeGreaterThan(h(alt))
    expect(mid).toBeLessThan(h(moonH))
    for (let d = 0; d < 2 * moonH; d += 97) expect(h(d + 97)).toBeGreaterThan(h(d)) // only rises
    expect(h(2 * moonH)).toBeGreaterThan(h(moonH)) // past the Moon: the last stretch's slope
    expect(formatDistance(h(alt))).toBe('400 km')
    // review: straight between the anchors, 10 % over the station read 25,575 km on the toy tier; on a log scale ~816 km
    expect(h(alt * 1.1) / 1000).toBeLessThan(1000)
    expect(h(alt * 1.1) / 1000).toBeGreaterThan(400)
    expect(alt * ((SOLAR.earth.diameterKm / 2) * 1000 / earth.radiusM) / 1000).toBeGreaterThan(12_000) // the clash it removes
  })

  it('the curve follows the Moon tier (its anchor is the played Moon), and holds on every played toy row', () => {
    for (const c of COMBINATIONS.filter((c) => c.grade === 'toy' && c.status !== 'refused')) for (const tier of ['toy', 'adult', 'dedicated'] as const) {
      const pr = playedProfile(c, tier)
      const fr = new UniverseFrames(pr.planets, pr.station)
      const e = pr.station.parent
      const r = realScale(fr, pr.station)
      expect(r(T(e.id, 'Planet'), e.moon!.orbit.semiMajorAxis - e.radiusM, e.id) / 1000, `${c.id}/${tier}`).toBeCloseTo(384_400 - SOLAR.earth.diameterKm / 2, 0)
    }
  })

  it('a planet without the station (Mars) keeps its radius ratio: 2 km up reads 2 km × real R / toy R', () => {
    const mars = toy.planets.find((p) => p.id === 'planet-b')!
    expect(real(T('planet-b', 'Planet'), 2000, 'planet-b') / 1000).toBeCloseTo((SOLAR.mars.diameterKm / 2) * (2000 / mars.radiusM), 0)
  })

  it('the toy Earth–Moon gap reads 384,400 km (× the real Moon distance / the toy one), from near Earth', () => {
    const d = real(T('moon', 'Moon'), moon.orbit.semiMajorAxis, 'planet-a')
    expect(d / 1000).toBeCloseTo(384_400, -1)
    expect(formatDistance(d)).toBe('384400 km')
  })

  it('inside the Moon\'s SOI, its ground by the Moon\'s radius ratio; another planet by its orbit; the Sun by her planet\'s orbit (1 AU from Earth)', () => {
    expect(real(T('moon', 'Moon'), 100, 'moon') / 1000).toBeCloseTo((SOLAR.moon.diameterKm / 2) * (100 / moon.radiusM), 0)
    const mars = toy.planets.find((p) => p.id === 'planet-b')!
    expect(real(T('planet-b', 'Planet'), mars.orbit.semiMajorAxis, 'planet-a') / 1e9).toBeCloseTo(SOLAR.mars.distanceMkm, 3)
    expect(real(T('star', 'Star'), earth.orbit.semiMajorAxis, 'moon') / 1e9).toBeCloseTo(SOLAR.earth.distanceMkm, 3) // the Moon's planet
  })

  it('from the Moon\'s SOI, Earth by the Moon\'s orbit: ~384,400 km, not millions (review)', () => {
    expect(real(T('planet-a', 'Planet'), moon.orbit.semiMajorAxis, 'moon') / 1000).toBeCloseTo(384_400, -1)
  })

  it(`the station and its docks: toy metres within ${NEAR_STATION_M / 1000} km (docking), else × its real altitude (400 km) / the toy one`, () => {
    expect(real(T('station-a', 'Station'), 3000, 'planet-a')).toBe(3000)
    expect(real(T('dock-1', 'Dock'), 300, 'planet-a')).toBe(300)
    const alt = stationOrbit(toy.station).semiMajorAxis - earth.radiusM
    expect(real(T('station-a', 'Station'), 20_000, 'planet-a')).toBeCloseTo(20_000 * (REAL_STATION_ALT_M / alt), 3)
  })
})

describe('which grades convert', () => {
  const on = (spec: unknown) => realLabels({ spec, system: { frames } } as unknown as StationLayer)
  it('the played toy rows convert; the played pseudo-real rows do not (no scale passed: their labels as before)', () => {
    for (const c of COMBINATIONS.filter((c) => c.status !== 'refused')) {
      if (c.grade === 'toy') expect(on(playedProfile(c, 'toy').station), c.id).not.toBeNull()
      else if (c.grade === 'pseudo-real') expect(on(playedProfile(c, 'toy').station), c.id).toBeNull()
    }
    expect(on(PSEUDO_REAL.station)).toBeNull()
  })
})

describe('the labels that convert', () => {
  it('a bracket and the lock: the distance scales, the lock line (speed, time) stays toy; without a scale as before', () => {
    const g = { t: { ...T('moon', 'Moon'), name: 'Moon' }, x: 0, y: 0, px: 4, distance: moon.orbit.semiMajorAxis }
    const her = { pos: new Vector3(), vel: new Vector3() }
    expect(bracketViews([g], null, her, real, 'planet-a')[0]!.label).toBe('Moon · 384400 km')
    expect(bracketViews([g], null, her)[0]!.label).toBe(`Moon · ${formatDistance(moon.orbit.semiMajorAxis)}`) // KNOWN POSITIVE toy
    const locked = bracketViews([g], 'moon', her, real, 'planet-a')[0]!
    expect(locked.lock).toBe(bracketViews([g], 'moon', her)[0]!.lock) // speed and time unconverted
  })
  it('the aim: a ground hit by her height\'s scale (the ray is not a height: review, a horizon look read 104,677 km); a hull hit as the station; no scale, as is', () => {
    const alt = stationOrbit(toy.station).semiMajorAxis - earth.radiusM
    const h = (d: number) => real(T('planet-a', 'Planet'), d, 'planet-a')
    expect(aimReal({ d: alt, ground: true }, real, 'planet-a', alt) / 1000).toBeCloseTo(400, 6) // straight down
    expect(aimReal({ d: alt * Math.SQRT2, ground: true }, real, 'planet-a', alt) / 1000).toBeCloseTo(400 * Math.SQRT2, 6) // slant: the same scale
    expect(h(alt * Math.SQRT2) / 1000).toBeGreaterThan(5000) // KNOWN POSITIVE the ray fed to the curve
    expect(aimReal({ d: 10, ground: true }, real, 'planet-a', 0) / 1000).toBeCloseTo(1, 6) // on the ground: × 100
    expect(aimReal({ d: 3000, ground: false }, real, 'planet-a', alt)).toBe(3000) // review: the docking approach read 9567 km
    expect(aimReal({ d: 20_000, ground: false }, real, 'planet-a', alt)).toBeCloseTo(real(T('station-a', 'Station'), 20_000, 'planet-a'), 6)
    expect(aimReal({ d: 400, ground: true }, null, 'planet-a', alt)).toBe(400)
    expect(aimReal({ d: alt, ground: true }, real, 'planet-a', Infinity) / 1000).toBeCloseTo(400, 6) // no altitude known: as if straight down
    expect(aimReal({ d: Infinity, ground: false }, real, 'planet-a', alt)).toBe(Infinity)
  })
})
