// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { PerspectiveCamera } from 'three'
import { DEFAULT_SHIP } from '@/vehicles/Ship'
import { FreeFlyCamera } from '@/layers/system/FreeFlyCamera'
import { SurfaceModule } from '@/modules/SurfaceModule'
import { SYSTEM_UNITS_PER_METRE } from '@/universe/scale'
import { makeWalkerRig } from './adapters/walkerAdapter'
import { TUNABLE_SPECS, defaultTunables, exportTunables, importTunables, setTunable } from './tunables'

describe('tunables', () => {
  it('defaults mirror the code today (drift guard)', async () => {
    const t = defaultTunables()
    const rig = await makeWalkerRig()
    const w = rig.walker
    expect([t.walker.walkSpeed, t.walker.jumpSpeed, t.walker.accel]).toEqual([w.walkSpeed, w.jumpSpeed, w.accel])
    expect(w.stopOnRelease).toBe(true) // the rig measures his body: no stop deceleration to tune (char.stop retired)
    expect(t.walker.slopeClimbDeg).toBe(w.profile.slopeClimbDeg)
    rig.dispose()
    expect(t.walker.runBoost).toBe(new SurfaceModule().runBoost)
    expect(t.footCamera.lookPerPx).toBe(new SurfaceModule().lookPerPx)
    expect(t.ship.accel * SYSTEM_UNITS_PER_METRE).toBeCloseTo(DEFAULT_SHIP.thrust / DEFAULT_SHIP.mass, 9)
    expect(t.ship.minAccel * SYSTEM_UNITS_PER_METRE).toBeCloseTo(DEFAULT_SHIP.minAccel, 12)
    expect(t.ship.turnRateDeg).toBeCloseTo((DEFAULT_SHIP.turnRate * 180) / Math.PI, 9)
    expect([t.ship.rampS, t.ship.boostCap]).toEqual([DEFAULT_SHIP.rampS, DEFAULT_SHIP.boostCap])
    expect(t.ship.capPerSecond).toBe(DEFAULT_SHIP.cap.perSecond)
    expect(t.ship.capMin * SYSTEM_UNITS_PER_METRE).toBeCloseTo(DEFAULT_SHIP.cap.min, 12)
    expect(t.ship.capMax * SYSTEM_UNITS_PER_METRE).toBeCloseTo(DEFAULT_SHIP.cap.max, 9)
    const fly = new FreeFlyCamera(new PerspectiveCamera(), document.createElement('div'))
    expect([t.fly.lookPerPx, t.fly.boost, t.fly.wheelStep]).toEqual([fly.lookPerPx, fly.boostFactor, fly.wheelStep])
    fly.dispose()
  })

  it('every spec addresses an existing number, inside its own range', () => {
    const t = defaultTunables() as unknown as Record<string, Record<string, unknown>>
    for (const s of TUNABLE_SPECS) {
      const v = t[s.group][s.key]
      expect(typeof v, `${s.group}.${s.key}`).toBe('number')
      expect((v as number) >= s.min && (v as number) <= s.max, `${s.group}.${s.key}`).toBe(true)
    }
  })

  it('set clamps; export then import round-trips; unknown keys are dropped', () => {
    const t = defaultTunables()
    const spec = TUNABLE_SPECS.find((s) => s.key === 'walkSpeed')!
    setTunable(t, spec, 999)
    expect(t.walker.walkSpeed).toBe(spec.max)
    setTunable(t, spec, 4.2)
    expect(importTunables(exportTunables(t))).toEqual(t)
    const extra = importTunables(JSON.stringify({ walker: { walkSpeed: 3, bogus: 1 } }))
    expect(extra.walker.walkSpeed).toBe(3)
    expect((extra.walker as Record<string, unknown>).bogus).toBeUndefined()
  })
})
