/**
 * Wiring of the scale profile (owner 2026-12-03, "Wire it"). Known positive first: the guard that every game module
 * builds its layer from `activeProfile()` failed before the wiring (none of the three did).
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadHeightmaps } from './heightmaps'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { activeProfileFor } from './activeProfile'
import { PSEUDO_REAL, PSEUDO_REAL_HITCHHIKER, TOY } from './profiles'
import { combination, comboProfile, playedProfile } from './combinations'
import { TimeSettings } from './timeSettings'
import { SystemLayer } from '@/layers/system/SystemLayer'
import { StationLayer } from '@/station/StationLayer'

const mem = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}

describe('the game modules build their layers from the active profile', () => {
  for (const mod of ['PlayboxModule', 'SurfaceModule', 'StationModule']) {
    it(mod, () => {
      const src = readFileSync(fileURLToPath(new URL(`../modules/${mod}.ts`, import.meta.url)), 'utf8')
      // the station, the surface and the Playbox borrow the session's world (docs/architecture/UNIVERSE-RUNTIME.md), whose profile() reads it
      expect(src).toMatch(/activeProfile\(\)|world\.profile\(\)|surfacePart\(world|systemWithService\(world/)
    })
  }
  for (const part of ['surfacePart', 'parts']) {
    it(`the world part file ${part}.ts the views borrow (UNIVERSE-RUNTIME S4, S5)`, () => {
      const src = readFileSync(fileURLToPath(new URL(`../world/${part}.ts`, import.meta.url)), 'utf8') // a read, not an import
      expect(src).toMatch(/world\.profile\(\)/)
    })
  }
  it('the world runtime the views borrow', () => {
    const src = readFileSync(fileURLToPath(new URL(`../world/WorldRuntime.ts`, import.meta.url)), 'utf8') // a read, not an import
    expect(src).toMatch(/profile\(\): Promise<ScaleProfile> \{\s+const p = activeProfile\(\)/)
  })
})

describe('activeProfile follows Settings → Time & scale', () => {
  const T2 = playedProfile(combination('T2'), 'adult')
  const T3 = playedProfile(combination('T3'), 'adult')
  const PS = comboProfile(combination('PS')) // pseudo-real's default since 2026-12-08 (owner "ok, all approved")
  it('toy plays T2 by default (owner 2026-12-07), pseudo-real once picked, back to T2 on reset', () => {
    const s = new TimeSettings(mem())
    expect(activeProfileFor(s)).toBe(T2)
    expect(activeProfileFor(s)).not.toBe(TOY) // planted: the old toy (T1) is no longer what the game plays
    expect(activeProfileFor(s)).not.toBe(comboProfile(combination('T2'))) // the Moon carries the 5 min tier
    expect(s.set({ grade: 'pseudo-real' })).toBe(true)
    expect(activeProfileFor(s)).toBe(PS)
    expect(s.set({ combo: 'P1' })).toBe(true) // real time, offered beside PS
    expect(activeProfileFor(s)).toBe(PSEUDO_REAL)
    expect(s.set({ grade: 'real' })).toBe(false) // no profile yet
    s.reset()
    expect(activeProfileFor(s)).toBe(T2)
  })
  it('the travel tier moves the toy Moon, not the pseudo-real one', () => {
    const s = new TimeSettings(mem())
    expect(s.set({ tier: 'dedicated' })).toBe(true)
    expect(activeProfileFor(s)).toBe(playedProfile(combination('T2'), 'dedicated'))
    expect(s.set({ grade: 'pseudo-real' })).toBe(true)
    expect(activeProfileFor(s)).toBe(PS)
  })
  it('T3 once picked; it gives way to PS under pseudo-real and comes back with toy', () => {
    const s = new TimeSettings(mem())
    expect(s.set({ combo: 'T3' })).toBe(true)
    expect(activeProfileFor(s)).toBe(T3)
    expect(s.set({ grade: 'pseudo-real' })).toBe(true)
    expect(activeProfileFor(s)).toBe(PS)
    expect(s.set({ combo: 'T2' })).toBe(false) // not a pseudo-real row
    expect(s.set({ grade: 'toy' })).toBe(true)
    expect(activeProfileFor(s)).toBe(T3)
  })
})

describe('layers take the profile', () => {
  beforeAll(loadHeightmaps)
  it('system layer: pseudo-real planet-a is 63.78 km at 1,496 km; toy stays 2 km at 100 km', () => {
    const at = (p: typeof TOY) => {
      const l = new SystemLayer({ star: p.star, planets: p.planets })
      const b = l.describe().bodies.find((x) => x.id === 'planet-a')!
      l.dispose()
      return b
    }
    const toy = at(TOY)
    const pr = at(PSEUDO_REAL_HITCHHIKER)
    expect(JSON.stringify(toy)).not.toBe(JSON.stringify(pr))
    expect(Math.hypot(...pr.positionM) / 1000).toBeGreaterThan(1_400)
    expect(Math.hypot(...toy.positionM) / 1000).toBeLessThan(110)
  })

  it('station layer: orbit 4 km above a 63.78 km planet laps in ≈ 555 s (toy ≈ 466 s), star from the profile', async () => {
    const toy = await StationLayer.create()
    const pr = await StationLayer.create({ spec: PSEUDO_REAL_HITCHHIKER.station, star: PSEUDO_REAL_HITCHHIKER.star })
    expect(toy.orbitInfo().periodS).toBeCloseTo(466, 0)
    expect(pr.orbitInfo().periodS).toBeGreaterThan(540)
    expect(pr.orbitInfo().periodS).toBeLessThan(570)
    expect(pr.orbitInfo().altitudeM).toBeCloseTo(4000, 0)
    expect(pr.starRadiusM).toBeCloseTo(PSEUDO_REAL_HITCHHIKER.star.radiusM, 3)
    expect(toy.starRadiusM).toBe(TOY.star.radiusM)
    toy.dispose()
    pr.dispose()
  }, 60_000)
})
