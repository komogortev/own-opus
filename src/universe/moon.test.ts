/** Q100: the Moon inside Earth's reach, never across the station's orbit. */
import { describe, expect, it } from 'vitest'
import { PSEUDO_REAL_HITCHHIKER, TOY } from './profiles'
import { MOON_SKY_DEG, moonFor, skyDeg } from './moon'
import { stationOrbit } from './station'
import { circularPeriod } from './frames'
import type { ScaleProfile } from './profiles'

const parts = (p: ScaleProfile) => {
  const earth = p.planets[0]
  const moon = earth.moon!
  return { earth, moon, stationR: stationOrbit(p.station).semiMajorAxis, soi: earth.radiusM * earth.soiFactor }
}

describe('the Moon (Q100)', () => {
  it('KNOWN POSITIVE: with no bounds in the way it sits where it fills 10° of sky', () => {
    const roomy = { ...PSEUDO_REAL_HITCHHIKER.planets[0], soiFactor: 100 }
    const m = moonFor(roomy, 1)
    expect(skyDeg(m.radiusM, m.orbit.semiMajorAxis)).toBeCloseTo(MOON_SKY_DEG, 6)
  })

  it('both profiles: the planet that stands for Earth has it, and the station orbits that planet', () => {
    for (const p of [TOY, PSEUDO_REAL_HITCHHIKER]) {
      expect(p.planets[0].moon?.id).toBe('moon')
      expect(p.station.parent.moon).toBe(p.planets[0].moon)
      expect(p.planets[1].moon).toBeUndefined()
    }
  })

  it('pseudo-real: 17.4 km, about 10° of sky, inside Earth\'s SOI', () => {
    const { earth, moon, soi } = parts(PSEUDO_REAL_HITCHHIKER)
    expect(moon.radiusM / 1000).toBeCloseTo(17.37, 1)
    expect(skyDeg(moon.radiusM, moon.orbit.semiMajorAxis)).toBeCloseTo(10, 1)
    expect(moon.orbit.semiMajorAxis * (1 + moon.orbit.eccentricity)).toBeLessThan(soi)
    expect(moon.radiusM / earth.radiusM).toBeCloseTo(3475 / 12_756, 6)
  })

  it('toy: held off the station orbit (the 10° distance would cross it), inside the SOI', () => {
    const { moon, stationR, soi } = parts(TOY)
    expect(moon.orbit.semiMajorAxis * (1 - moon.orbit.eccentricity)).toBeGreaterThan(stationR + moon.radiusM)
    expect(moon.orbit.semiMajorAxis * (1 + moon.orbit.eccentricity)).toBeLessThan(soi)
    expect(skyDeg(moon.radiusM, moon.orbit.semiMajorAxis)).toBeGreaterThan(4)
  })

  it('its lap is physical round the planet and it is tidally locked', () => {
    for (const p of [TOY, PSEUDO_REAL_HITCHHIKER]) {
      const { earth, moon } = parts(p)
      expect(moon.orbit.period).toBeCloseTo(circularPeriod(earth.surfaceGravity, earth.radiusM, moon.orbit.semiMajorAxis), 6)
      expect(moon.rotationPeriodS).toBe(moon.orbit.period)
    }
  })
})
