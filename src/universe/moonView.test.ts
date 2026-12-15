/**
 * The Moon in the windows (owner 2026-12-07, speed calibration session: "not cross near station, at its proper position
 * is fine, I wanted it to pass in visible to windows/roof area"). Its orbit stays as Q100 built it (toy: 12 km, twice
 * the station's 6 km orbit); this holds that from deck 1's windows or the roof it is in sight often and never gone long.
 * Seen in the pane 2026-12-07 (port 5174): the Moon through a deck 1 window opposite the planet, t ≈ 254 s.
 * Sight model: `deckView.ts` (eye 1 m from the glass); a body behind the planet's disc is hidden.
 */
import { describe, expect, it } from 'vitest'
import { Quaternion } from 'three'
import { TOY } from './profiles'
import { UniverseFrames } from './station'
import { SIDES } from './stationShape'
import { capNadirParentLocal } from './frames'
import { facetSees, roofSees, type V3 } from './deckView'
import { skyDeg } from './moon'

const st = TOY.station
const planet = TOY.planets[0]
const moon = planet.moon!
const u = new UniverseFrames(TOY.planets, st)
const q = new Quaternion()

/** A body's direction (station-local, unit) and distance from the station, m. */
function local(id: string, t: number): { p: V3; dist: number } {
  const sp = u.pose(st.id, t)
  const d = u.pose(id, t).position.clone().sub(sp.position)
  const dist = d.length()
  d.normalize().applyQuaternion(q.copy(sp.quaternion).invert())
  return { p: [d.x, d.y, d.z], dist }
}

/** Is a body of radius `r` at (p, dist) in sight from deck 1's windows or the roof, and not behind the planet? */
export function inSight(p: V3, dist: number, r: number, t: number): { window: boolean; roof: boolean } {
  const pl = local(planet.id, t)
  const cos = p[0] * pl.p[0] + p[1] * pl.p[1] + p[2] * pl.p[2]
  const behind = dist > pl.dist && Math.acos(Math.min(1, cos)) < Math.asin(planet.radiusM / pl.dist) + Math.asin(r / dist)
  if (behind) return { window: false, roof: false }
  let window = false
  for (let k = 0; k < SIDES && !window; k++) window = facetSees(1, k, p, 1)
  return { window, roof: roofSees(p) }
}

function sightings(dir: (t: number) => { p: V3; dist: number }, horizonS = 6 * 3600, dt = 2) {
  let win = 0, roof = 0, n = 0, lastSeen = -1, maxGap = 0
  const sizes: number[] = []
  for (let t = 0; t < horizonS; t += dt, n++) {
    const { p, dist } = dir(t)
    const s = inSight(p, dist, moon.radiusM, t)
    if (s.window) win++
    if (s.roof) roof++
    if (s.window || s.roof) {
      sizes.push(skyDeg(moon.radiusM, dist))
      if (lastSeen >= 0) maxGap = Math.max(maxGap, t - lastSeen)
      lastSeen = t
    }
  }
  sizes.sort((a, b) => a - b)
  return { window: win / n, roof: roof / n, maxGapS: lastSeen < 0 ? Infinity : maxGap, medianDeg: sizes[sizes.length >> 1] ?? 0 }
}

describe('the Moon in the windows (owner 2026-12-07)', () => {
  it('KNOWN POSITIVE: the frame maths puts the planet at the fixed cap-nadir direction; a body behind it is never seen', () => {
    const want = capNadirParentLocal(st.capTiltDeg!)
    for (const t of [0, 100, 333, 1000]) {
      const { p } = local(planet.id, t)
      expect(Math.hypot(p[0] - want.x, p[1] - want.y, p[2] - want.z)).toBeLessThan(1e-3)
    }
    // planted: the Moon held straight behind the planet, 18 km out: hidden every step (the gap is the whole horizon)
    const hidden = sightings((t) => ({ p: local(planet.id, t).p, dist: 18_000 }), 1800)
    expect(hidden.window + hidden.roof).toBe(0)
    expect(hidden.maxGapS).toBe(Infinity)
  })

  it('at its Q100 orbit it passes deck 1’s windows and the roof, never out of sight for long', () => {
    expect(moon.orbit.semiMajorAxis).toBe(12_000) // the proper position stays (owner: "at its proper position is fine")
    const s = sightings((t) => local(moon.id, t))
    console.log(`moon in sight: windows ${(s.window * 100).toFixed(1)} %, roof ${(s.roof * 100).toFixed(1)} %, longest gap ${s.maxGapS} s, median ${s.medianDeg.toFixed(1)}°`)
    expect(s.window).toBeGreaterThan(0.5)
    expect(s.roof).toBeGreaterThan(0.1)
    expect(s.maxGapS).toBeLessThanOrEqual(300)
  })
})
