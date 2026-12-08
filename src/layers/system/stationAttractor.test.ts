/**
 * The station's own pull in the system layer (owner 2026-12-07: "(a) Station pulls ships", "1 % of planet-a"): an
 * attractor of kind 'station' that rides the frame tree, kept out of `attractors()` so no vessel's frame lock or speed
 * cap changes until a vessel wires the pull in (waits on Forge L77).
 */
import { describe, expect, it } from 'vitest'
import { SystemLayer } from './SystemLayer'
import { TOY } from '@/universe/profiles'
import { stationMu } from '@/universe/stationGravity'

describe('station attractor', () => {
  const make = () => {
    const layer = new SystemLayer({ star: TOY.star, planets: TOY.planets, station: TOY.station, evict: false })
    layer.enter({ simTime: 100, camera: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } })
    return layer
  }

  it('sits where the frame tree puts the station, with 1 % of its planet\'s μ, no SOI, outside attractors()', () => {
    const layer = make()
    const u = layer.params.unitsPerMetre
    const s = layer.stationAttractor()!
    expect(s.kind).toBe('station')
    expect(s.soiRadius).toBeUndefined()
    const want = layer.frames.pose(TOY.station.id, 100).position.multiplyScalar(u)
    expect(s.position.distanceTo(want)).toBeLessThan(1e-9 * want.length() + 1e-9)
    const planet = layer.attractors().find((a) => a.id === TOY.station.parent.id)!
    expect(s.mu / planet.mu).toBeCloseTo(0.01, 6)
    expect(s.mu).toBeCloseTo(stationMu(TOY.station) * u ** 3, 6)
    expect(layer.attractors().some((a) => a.kind === 'station')).toBe(false)
    expect(s.radius / u).toBeCloseTo(345.6, 6)
    layer.dispose()
  })

  it('moves with the station: after a tick its velocity is the station\'s orbital speed round the planet', () => {
    const layer = make()
    const u = layer.params.unitsPerMetre
    const s = layer.stationAttractor()!
    const before = s.position.clone()
    layer.tick(0.5)
    // KNOWN POSITIVE: a station attractor that stayed put would fail this distance
    expect(s.position.distanceTo(before)).toBeGreaterThan(0)
    const planet = layer.attractors().find((a) => a.id === TOY.station.parent.id)!
    const rel = s.velocity.clone().sub(planet.velocity).length() / u
    const r = TOY.station.parent.radiusM + TOY.station.altitudeM
    const vc = Math.sqrt((TOY.station.parent.surfaceGravity * TOY.station.parent.radiusM ** 2) / r)
    expect(rel / vc).toBeGreaterThan(0.99)
    expect(rel / vc).toBeLessThan(1.01)
    layer.dispose()
  })

  it('no station, no attractor', () => {
    const layer = new SystemLayer({ star: TOY.star, planets: TOY.planets, evict: false })
    expect(layer.stationAttractor()).toBeNull()
    layer.dispose()
  })
})
