import { describe, expect, it } from 'vitest'
import { DECK_DRUMS, hullApothem } from '@/universe/stationShape'
import { Quaternion, Vector3 } from 'three'
import { DECK_SECTION_MID_M, clampToHull, focusTarget, interiorToExterior, refocus } from './orbitFocus'

describe('orbit focus: one station, one frame', () => {
  it('his interior metres are the exterior metres; the default centre is inside the deck section', () => {
    expect(interiorToExterior([12, 6, -40])).toEqual([12, 6, -40])
    expect(DECK_SECTION_MID_M).toBeGreaterThan(DECK_DRUMS[0].y0)
    expect(DECK_SECTION_MID_M).toBeLessThan(DECK_DRUMS[DECK_DRUMS.length - 1].y1)
  })

  it('a deck corner (deck 1 at 50, 50 since Q126) stands inside the hull of its drum', () => {
    const [x, , z] = interiorToExterior([50, 6, 50])
    expect(Math.hypot(x, z)).toBeLessThan(hullApothem(1))
  })
})

describe('hull stop: the camera never passes the wall', () => {
  it('KNOWN POSITIVE: a zoom past the wall is held at the wall plus the gap', () => {
    expect(clampToHull(1, 40, 3, 2)).toBe(43)
  })
  it('a camera outside the wall keeps its distance', () => {
    expect(clampToHull(120, 40, 3, 2)).toBe(120)
  })
  it('no hull on the line of sight: only the floor holds', () => {
    expect(clampToHull(0.5, null, 3, 2)).toBe(2)
  })
})

describe('the orbit view stays on what he drives (owner 2026-12-13: "lock tab/outside view to whatever is driven atm")', () => {
  it('his feet → the Tern on take → her flight → his feet on leave: target on it each frame, the camera keeps its offset. KNOWN POSITIVE: the centre read once (before) stays on his feet', () => {
    const u = 1 / 250
    const hullP = new Vector3(1e6, -2e5, 3e5)
    const hullQ = new Quaternion().setFromAxisAngle(new Vector3(0.3, 1, 0.2).normalize(), 0.7)
    // what `StationLayer.focusPoint` returns through a take, a flight and a leave (interior metres)
    const feet: [number, number, number] = [3, 0, -10]
    const path: [number, number, number][] = [feet, [5, 3, -28], [400, -900, -2600], [1200, -4000, -6000], [5, 3, -28], [4, 3, -26]]
    const at = (f: readonly [number, number, number]) => focusTarget(f, u, hullP, hullQ, new Vector3())
    const target = at(path[0]!)
    const camera = target.clone().add(new Vector3(4, 1, 2))
    const offset = camera.clone().sub(target)
    const once = at(path[0]!) // the old view: its centre from the moment it opened
    let worstNew = 0
    let worstOld = 0
    for (const f of path) {
      const want = at(f)
      refocus(target, camera, want)
      worstNew = Math.max(worstNew, target.distanceTo(want))
      worstOld = Math.max(worstOld, once.distanceTo(want))
      expect(camera.clone().sub(target).distanceTo(offset)).toBeLessThan(1e-9) // the drag's angle and zoom hold
    }
    expect(worstNew / u).toBeLessThan(1e-6)
    expect(worstOld / u).toBeGreaterThan(1000) // KNOWN POSITIVE: kilometres off her as she flies
  })
})
