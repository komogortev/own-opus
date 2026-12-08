/**
 * The outside pass (owner 2026-12-07: "draw the exterior so the bays see the wings"). The wings must sit inside this
 * pass's depth range from a bay's window, and they did not in either pass that existed (known positives): the system
 * pass hides the hull from inside and clips at 20 m, the interior's far plane is 400 m.
 */
import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { SOLAR, WING_LEN } from '@/entities/defs/stationExterior'
import { RING } from '@/universe/stationShape'
import { BAY_SEGMENTS, PASSAGE, passagePoint, segmentBearing } from './passages'
import { OUTSIDE_FAR, OUTSIDE_NEAR, outsideDefs, outsidePlacements, outsideVisibleAt } from './outsideView'
import { exteriorDefs } from '@/entities/defs/stationExterior'

/** Nearest and farthest wing point from an eye 1.6 m over the floor, 0.6 m inside bay k's window, m. */
function wingRange(k: number): [number, number] {
  const th = segmentBearing(k)
  const eye = new Vector3(...passagePoint(th, PASSAGE.bayEnd - 0.6)).setY(PASSAGE.floorY + 1.6)
  const root = RING.r + RING.module[2] / 2 + SOLAR.root // where the blankets start (`ringSolar` z0)
  const n = [Math.sin(th), Math.cos(th)]
  const at = (r: number) => new Vector3(r * n[0]!, RING.y, r * n[1]!)
  return [eye.distanceTo(at(root)), eye.distanceTo(at(root + WING_LEN))]
}

describe('outside pass: the bays see the wings', () => {
  it('draws the whole exterior (X-ray, owner 2026-12-07) but the deck strips’ glass: the 4 solar mounts on the bays’ segments among it', () => {
    const ps = outsidePlacements()
    const ids = ps.map((p) => p.id)
    expect(ids.filter((id) => id.startsWith('ext-solar#')).sort()).toEqual(BAY_SEGMENTS.map((k) => `ext-solar#${k}`).sort())
    for (const want of ['ext-tower', 'ext-ring#0', 'ext-spoke#0', 'ext-dock#3']) expect(ids).toContain(want)
    expect(ids).not.toContain('ext-glazing')
  })

  it('KNOWN POSITIVE: the interior camera (near 0.05, far 400) loses the wings’ far part from every bay', () => {
    for (const k of BAY_SEGMENTS) expect(wingRange(k)[1]).toBeGreaterThan(400)
  })

  it('every wing, root to tip, lies inside this pass’s depth range from its bay’s window', () => {
    for (const k of BAY_SEGMENTS) {
      const [near, far] = wingRange(k)
      expect(near).toBeGreaterThan(OUTSIDE_NEAR)
      expect(far).toBeLessThan(OUTSIDE_FAR)
    }
  })

  it('draws out in the passages only: in a bay yes, on deck 1 and in the spawn room no', () => {
    const [bx, , bz] = passagePoint(segmentBearing(BAY_SEGMENTS[0]!), PASSAGE.bayEnd - 0.6)
    expect(outsideVisibleAt(bx, bz)).toBe(true)
    expect(outsideVisibleAt(0, 30)).toBe(false)
    expect(outsideVisibleAt(6.5, -60)).toBe(false)
  })

  it('the ring module loses only its window slot and dashes here (they would blank the rooms’ glass from inside)', () => {
    const names = (ds: ReturnType<typeof exteriorDefs>) => ds.find((d) => d.def === 'ext.ring.segment')!.parts.map((p) => p.name)
    const all = names(exteriorDefs())
    const here = names(outsideDefs())
    expect(all.filter((n) => /^(slot|dash)/.test(n)).length).toBe(18) // known positive: the full def has them
    expect(all.filter((n) => !here.includes(n)).sort()).toEqual(all.filter((n) => /^(slot|dash)/.test(n)).sort())
  })
})
