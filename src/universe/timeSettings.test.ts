import { describe, expect, it } from 'vitest'
import { TIME_STORAGE_KEY, TimeSettings } from './timeSettings'

const mem = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init))
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}

describe('TimeSettings', () => {
  it('defaults: pace ×1; crowd ×4 in dev builds, ×1 in release', () => {
    expect(new TimeSettings(mem(), true).get()).toEqual({ timeScale: 1, crowdSpeed: null, grade: 'toy', combo: null, tier: 'adult' })
    expect(new TimeSettings(mem(), true).crowdSpeed()).toBe(4)
    expect(new TimeSettings(mem(), false).crowdSpeed()).toBe(1)
  })

  it('refuses a value outside the lists and changes nothing', () => {
    const s = new TimeSettings(mem())
    expect(s.set({ timeScale: 3 })).toBe(false)
    expect(s.set({ crowdSpeed: 8 })).toBe(false)
    expect(s.get()).toEqual({ timeScale: 1, crowdSpeed: null, grade: 'toy', combo: null, tier: 'adult' })
  })

  it('stores only overrides, reloads them, and tells subscribers', () => {
    const st = mem()
    const s = new TimeSettings(st)
    let calls = 0
    s.subscribe(() => calls++)
    expect(s.set({ timeScale: 2, crowdSpeed: 1 })).toBe(true)
    expect(JSON.parse(st.m.get(TIME_STORAGE_KEY)!)).toEqual({ timeScale: 2, crowdSpeed: 1 })
    expect(new TimeSettings(st, true).get()).toEqual({ timeScale: 2, crowdSpeed: 1, grade: 'toy', combo: null, tier: 'adult' })
    expect(new TimeSettings(st, true).crowdSpeed()).toBe(1) // the player's ×1 beats the dev default
    s.reset()
    expect(st.m.has(TIME_STORAGE_KEY)).toBe(false)
    expect(calls).toBe(2)
  })

  it('scale grade: toy and pseudo-real are selectable, real (no profile yet) is refused', () => {
    const s = new TimeSettings(mem())
    expect(s.set({ grade: 'real' })).toBe(false)
    expect(s.set({ grade: 'pseudo-real' })).toBe(true)
    expect(s.get().grade).toBe('pseudo-real')
    expect(s.set({ grade: 'toy', combo: null, tier: 'adult' })).toBe(true)
  })

  it('a stored grade survives a reload (the pane once dropped it from a stale dev transform)', () => {
    const st = mem()
    expect(new TimeSettings(st).set({ grade: 'pseudo-real' })).toBe(true)
    expect(JSON.parse(st.m.get(TIME_STORAGE_KEY)!)).toEqual({ grade: 'pseudo-real' })
    expect(new TimeSettings(st).get().grade).toBe('pseudo-real')
  })

  it('universe combination (owner 2026-12-07): T3 picked, stored and reloaded; refused rows are refused', () => {
    const st = mem()
    const s = new TimeSettings(st)
    for (const bad of ['T1', 'M1', 'R1', 'P1']) expect(s.set({ combo: bad })).toBe(false)
    expect(s.set({ combo: 'T3' })).toBe(true)
    expect(JSON.parse(st.m.get(TIME_STORAGE_KEY)!)).toEqual({ combo: 'T3' })
    expect(new TimeSettings(st).get().combo).toBe('T3')
    expect(s.set({ combo: null, tier: 'adult' })).toBe(true)
    expect(st.m.get(TIME_STORAGE_KEY)).toBe('{}')
  })

  it('travel tier (owner 2026-12-07): adult by default; dedicated stored and reloaded; an unknown tier is refused', () => {
    const st = mem()
    const s = new TimeSettings(st)
    expect(s.get().tier).toBe('adult')
    expect(s.set({ tier: 'arcade' as never })).toBe(false)
    expect(s.set({ tier: 'dedicated' })).toBe(true)
    expect(JSON.parse(st.m.get(TIME_STORAGE_KEY)!)).toEqual({ tier: 'dedicated' })
    expect(new TimeSettings(st).get().tier).toBe('dedicated')
  })

  it('a stored combination no longer offered falls back to the default and keeps the rest', () => {
    for (const raw of ['{"timeScale":2,"combo":"T1"}', '{"timeScale":2,"combo":"M1"}', '{"timeScale":2,"combo":7}']) {
      expect(new TimeSettings(mem({ [TIME_STORAGE_KEY]: raw })).get()).toEqual({ timeScale: 2, crowdSpeed: null, grade: 'toy', combo: null, tier: 'adult' })
    }
  })

  it('a bad stored map is dropped (defaults win)', () => {
    for (const raw of ['{"timeScale":3}', '{"pace":2}', 'not json', '{"grade":"real"}', '{"tier":"arcade"}']) {
      const st = mem({ [TIME_STORAGE_KEY]: raw })
      expect(new TimeSettings(st).get()).toEqual({ timeScale: 1, crowdSpeed: null, grade: 'toy', combo: null, tier: 'adult' })
      expect(st.m.has(TIME_STORAGE_KEY)).toBe(false)
    }
  })

  it('Q113: dev builds offer x16 and x64; release refuses them, and a stored dev pace drops there', () => {
    const st = mem()
    const devS = new TimeSettings(st, true)
    expect(devS.paces()).toEqual([0.25, 0.5, 1, 2, 4, 16, 64])
    expect(devS.set({ timeScale: 64 })).toBe(true)
    expect(new TimeSettings(st, true).get().timeScale).toBe(64)
    const rel = new TimeSettings(st, false) // KNOWN NEGATIVE: release reads the same storage
    expect(rel.paces()).toEqual([0.25, 0.5, 1, 2, 4])
    expect(rel.get().timeScale).toBe(1)
    expect(rel.set({ timeScale: 16 })).toBe(false)
    expect(new TimeSettings(mem(), true).set({ timeScale: 32 })).toBe(false)
  })
})
