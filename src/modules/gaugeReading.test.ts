/**
 * The gauge on foot (owner 2026-12-14, flying R4: "The walk should show walking top speed, which is running, not switch
 * on the time"): the arc's top is the run top speed at all times, and neither the top nor the word flips with Shift.
 * Shift cannot flip it: the gauge's sources no longer read the keys at all (`GaugeSources` has no input).
 */
import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import type { KccWalker } from '@/player/KccWalker'
import type { StationLayer } from '@/station/StationLayer'
import { walkFill } from '@/vehicles/speedShare'
import { gaugeReading, stationGaugeSources, type GaugeSources } from './gaugeReading'

const walker = (speed: number) => ({ position: new Vector3(), footOffset: 0, velocity: new Vector3(speed, 0, 0), walkSpeed: 5 }) as unknown as KccWalker

function onFoot(speed: number): GaugeSources {
  const w = walker(speed)
  return { pilot: () => undefined, walker: () => w, runBoost: () => 2.5, cars: () => [] }
}

describe('the gauge on foot: one scale, the run top', () => {
  it('walking at 5 m/s reads 0.40, running at 12.5 m/s reads 1.00 (run top 5 × 2.5); the word is "foot" both', () => {
    expect(gaugeReading(onFoot(5)).fill).toBeCloseTo(0.4, 6)
    expect(gaugeReading(onFoot(12.5)).fill).toBeCloseTo(1, 6)
    expect(gaugeReading(onFoot(5)).gear).toBe('foot')
    expect(gaugeReading(onFoot(12.5)).gear).toBe('foot')
  })

  it('KNOWN POSITIVE (the old formula, by arithmetic): against the walk top, a walk at 5 m/s read 1.00', () => {
    expect(walkFill(5, 5, 1)).toBe(1)
  })

  it("the station's sources feed the pawn's run boost through: 5 m/s on the station walker reads 0.40", () => {
    const w = walker(5)
    const layer = { vehicleHeld: false, walker: w, pawn: { runBoost: 2.5 }, crowd: { lift: { phase: 'idle', onCar: () => false } }, elevator: { phase: 'idle', onCar: () => false } } as unknown as StationLayer
    const r = gaugeReading(stationGaugeSources(layer, { pilot: undefined, ashore: undefined } as never))
    expect(r.gear).toBe('foot')
    expect(r.fill).toBeCloseTo(0.4, 6)
  })
})
