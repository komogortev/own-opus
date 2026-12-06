/**
 * PLAN §5 S3a exit test: fly planet-a → planet-b; captured into orbit with no input; the orbit holds
 * for one full period. Known positive first: with the assist disabled the capture check must fail.
 */
import { describe, expect, it } from 'vitest'
import { SYSTEM_LAYER_PARAMS, SystemLayer } from '@/layers/system/SystemLayer'
import { captureCheck, runTransfer } from './flightTest'
import { PLANET_B } from '@/universe/scale'

const layerAt = (simTime: number) => {
  const layer = new SystemLayer()
  layer.enter({ simTime, camera: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } })
  return layer
}

describe('S3a exit test', () => {
  it('captureCheck: known positive and negative controls on synthetic orbits', () => {
    const N = 600
    const circle = Array.from({ length: N }, () => 30)
    const ellipse = Array.from({ length: N }, (_, i) => 30 * (1 + 0.2 * Math.cos((2 * Math.PI * i) / N)))
    const base = { surfaceRadius: 15, stayedLocked: true, contacts: 0 }
    expect(captureCheck(circle, base).captured).toBe(true)
    expect(captureCheck(ellipse, base).captured).toBe(false)
    expect(captureCheck(circle, { ...base, stayedLocked: false }).captured).toBe(false)
    expect(captureCheck(circle, { ...base, contacts: 1 }).captured).toBe(false)
  })

  it('known positive: with the orbit assist disabled the same flight is NOT captured', () => {
    const layer = layerAt(0)
    const r = runTransfer(layer, { assist: false })
    layer.dispose()
    console.log('[S3a] assist off:', r.reason, `contacts ${r.surfaceContacts}`)
    expect(Number.isFinite(r.releaseS)).toBe(true) // the flight itself happened
    expect(r.captured).toBe(false)
  })

  for (const simTime of [0, 45]) {
    it(`planet-a → planet-b, released, captured; orbit holds one period (orbit phase t=${simTime})`, () => {
      const layer = layerAt(simTime)
      const r = runTransfer(layer)
      layer.dispose()
      // S3c: the layer runs at 1 unit = 250 m; report in metres.
      const m = 1 / SYSTEM_LAYER_PARAMS.unitsPerMetre
      console.log(
        `[S3a] t0=${simTime}: SOI at ${r.soiS.toFixed(1)} s, released at ${r.releaseS.toFixed(1)} s, ` +
          `orbit r=${(r.orbitRadius * m).toFixed(0)} m (${((r.orbitRadius * m) / PLANET_B.radiusM).toFixed(2)} R), period ${r.periodS.toFixed(1)} s, drift ${(r.drift * 100).toFixed(2)} %, ` +
          `max |r-r0|/r0 ${(r.maxRadiusError * 100).toFixed(2)} %, peak ${(r.peakSpeed * m / 1000).toFixed(1)} km/s, contacts ${r.surfaceContacts}`,
      )
      expect(r.reason).toBe('ok')
      expect(r.captured).toBe(true)
      expect(r.releaseS).toBeGreaterThanOrEqual(10)
      expect(r.releaseS).toBeLessThanOrEqual(30)
      expect(r.drift).toBeLessThan(0.01)
    })
  }
})
