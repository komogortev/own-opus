import { describe, expect, it } from 'vitest'
import { BufferGeometry, Group } from 'three'
import { DetailStreamer, EVICT_FACTOR, PLANET_DETAIL_BANDS, PREFETCH_FACTOR } from './DetailStreamer'
import { ProximityTracker } from './proximity'
import { ManualBuildService } from '../prefabs/planet/buildService'
import { generatePlanet } from '../prefabs'
import { LOD_HYSTERESIS, LOD_THRESHOLDS } from './system/planetLod'

// fov 90° → fraction = radius / distance, radius 1.
const FOV = 90
const PARAMS = { radius: 1 }

function rig(evict = true) {
  const service = new ManualBuildService()
  const streamer = new DetailStreamer(service, { evict })
  const tracker = new ProximityTracker(PLANET_DETAIL_BANDS, 1.5)
  tracker.on((e) => streamer.handle(e))
  const group = new Group()
  streamer.add('p', generatePlanet(1, PARAMS), 1, PARAMS, group)
  const bodies = [{ id: 'p', position: { x: 0, y: 0, z: 0 }, radius: 1 }]
  /** Move the viewer to screen fraction f (no motion information). */
  const toFraction = (f: number) => tracker.update({ position: { x: -1 / f, y: 0, z: 0 }, fovDeg: FOV }, bodies, 0)
  const geos = () => {
    const s = new Set<BufferGeometry>()
    group.traverse((o) => {
      const g = (o as unknown as { geometry?: BufferGeometry }).geometry
      if (g) s.add(g)
    })
    return s.size
  }
  return { service, streamer, tracker, group, toFraction, geos }
}

describe('band table', () => {
  it('per level: evict < prefetch < show-leave < show', () => {
    for (const l of ['mid', 'high'] as const) {
      const T = LOD_THRESHOLDS[l]
      const pre = PLANET_DETAIL_BANDS.find((b) => b.id === `prefetch:${l}`)!
      const show = PLANET_DETAIL_BANDS.find((b) => b.id === `show:${l}`)!
      expect(pre.exit).toBeCloseTo(T * EVICT_FACTOR, 12)
      expect(pre.exit).toBeLessThan(pre.enter)
      expect(pre.enter).toBeCloseTo(T * PREFETCH_FACTOR, 12)
      expect(pre.enter).toBeLessThan(show.exit)
      expect(show.exit).toBeCloseTo(T * LOD_HYSTERESIS, 12)
      expect(show.exit).toBeLessThan(show.enter)
    }
  })
})

describe('DetailStreamer', () => {
  it('prefetch requests a build before the level is needed; show swaps only once it is ready', async () => {
    const { service, streamer, toFraction, group } = rig()
    toFraction(LOD_THRESHOLDS.high * 0.6) // inside prefetch:high and show:mid, not show:high
    expect(service.requested.map((r) => r.detail)).toEqual(['mid', 'high'])
    expect(streamer.levelOf('p')).toBe('low') // mid is wanted but not ready: still low
    await service.flush()
    expect(streamer.levelOf('p')).toBe('mid')
    toFraction(LOD_THRESHOLDS.high) // show:high, already built by the prefetch
    expect(streamer.levelOf('p')).toBe('high')
    expect(service.requested.length).toBe(2) // no rebuild on show
    expect(group.children.length).toBe(1)
  })

  it('a show band reached with no ready mesh never builds on the calling path', () => {
    const { service, streamer, toFraction } = rig()
    toFraction(1) // straight into show:high (teleport)
    expect(streamer.levelOf('p')).toBe('low')
    expect(service.pending).toBe(2) // queued, not built
  })

  it('flying away evicts mid/high and returns the geometry count to baseline', async () => {
    const { service, streamer, toFraction, geos } = rig(true)
    const base = streamer.stats().live
    toFraction(1)
    await service.flush()
    expect(streamer.stats().live).toBe(base + 2)
    toFraction(LOD_THRESHOLDS.mid * EVICT_FACTOR * 0.5) // far below every evict edge
    expect(streamer.levelOf('p')).toBe('low')
    expect(streamer.stats().live).toBe(base)
    expect(geos()).toBe(1)
  })

  it('NEGATIVE CONTROL: with eviction off, the same flight leaves the meshes live (the check can fail)', async () => {
    const { service, streamer, toFraction } = rig(false)
    const base = streamer.stats().live
    toFraction(1)
    await service.flush()
    toFraction(LOD_THRESHOLDS.mid * EVICT_FACTOR * 0.5)
    expect(streamer.stats().live).toBe(base + 2)
  })

  it('a build that lands after its level was evicted is dropped, not uploaded', async () => {
    const { service, streamer, toFraction } = rig()
    toFraction(1)
    toFraction(0.001) // evicted while pending
    await service.flush()
    const s = streamer.stats()
    expect(s.dropped).toBe(2)
    expect(s.live).toBe(1) // low only
    expect(streamer.levelOf('p')).toBe('low')
  })

  it('hovering between show-leave and prefetch keeps the mesh: no rebuild churn', async () => {
    const { service, streamer, toFraction } = rig()
    toFraction(LOD_THRESHOLDS.high)
    await service.flush()
    for (let i = 0; i < 10; i++) {
      toFraction(LOD_THRESHOLDS.high * 0.6) // below show-leave: drops to mid
      toFraction(LOD_THRESHOLDS.high)
    }
    expect(service.requested.length).toBe(2)
    expect(streamer.levelOf('p')).toBe('high')
  })

  it('dispose frees every mesh; a late build is dropped', async () => {
    const { service, streamer, toFraction } = rig()
    toFraction(LOD_THRESHOLDS.mid)
    await service.flush()
    toFraction(1) // high pending
    streamer.dispose()
    await service.flush()
    const s = streamer.stats()
    expect(s.live).toBe(0)
    expect(s.dropped).toBe(1)
  })
})
