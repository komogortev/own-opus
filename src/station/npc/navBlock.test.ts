/**
 * NavGrid.setBlock (owner 2026-12-02, the Zoo's walls): a run-time block must send paths round the core. Known
 * positive first: without the block the planner goes straight through the core (that is how visitors got lost).
 */
import { describe, expect, it } from 'vitest'
import { NavGrid } from './navGrid'
import { SECTOR, SECTOR_BOXES } from '../sectorLayout'
import { SECTOR_VOLUMES } from '../venues'

const CORE = { x0: -12.3, x1: 12.3, z0: -12.3, z1: 12.3 }
const inCore = (p: { x: number; z: number }) => Math.abs(p.x) < 12.3 && Math.abs(p.z) < 12.3
/** Samples each straight leg every 0.25 m; `path()` leaves out the start, so it is put back first. */
const START = { x: 0, z: -13.5 }
function crossesCore(legs: { x: number; z: number }[]): boolean {
  const path = [START, ...legs]
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i]
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25)
    for (let k = 0; k <= n; k++) if (inCore({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n })) return true
  }
  return false
}

describe('NavGrid.setBlock', () => {
  const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
  it('KNOWN POSITIVE: unblocked, south glass → north glass crosses the core', () => {
    const p = nav.path(1, START.x, START.z, 0, 13.5, null)
    expect(p).not.toBeNull()
    expect(crossesCore(p!)).toBe(true)
  })
  it('blocked: the same trip goes round; unblocking restores the straight path', () => {
    nav.setBlock('zoo', 1, CORE)
    const round = nav.path(1, START.x, START.z, 0, 13.5, null)
    expect(round).not.toBeNull()
    expect(crossesCore(round!)).toBe(false)
    nav.setBlock('zoo', 1, null)
    expect(crossesCore(nav.path(1, START.x, START.z, 0, 13.5, null)!)).toBe(true)
  })
})

describe('NavGrid straight legs keep a body width clear (the lobby door jamb, 2026-12-02)', () => {
  const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
  const JAMB_X = 2 // the main door is x −2…2 at the reception's north tip (v3.2: z = SECTOR.lobby.z1, −50.7)
  const DOOR_Z = SECTOR.lobby.z1
  /** Closest any leg comes to a jamb while crossing the door line. */
  function doorMargin(from: [number, number], to: [number, number]): number {
    const pts = [{ x: from[0], z: from[1] }, ...nav.path(1, from[0], from[1], to[0], to[1], null)!]
    let worst = Infinity
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i]
      if ((a.z - DOOR_Z) * (b.z - DOOR_Z) > 0) continue
      const t = (DOOR_Z - a.z) / (b.z - a.z)
      const x = a.x + (b.x - a.x) * t
      worst = Math.min(worst, JAMB_X - Math.abs(x))
    }
    return worst
  }
  it('lift front → glass spots on every side cross the door at least 0.4 m from a jamb', () => {
    for (const to of [[-10.1, 13.3], [9.7, 13.3], [-13.3, -9], [13.3, 4], [9.3, -13.3], [-3.2, 13.3]] as [number, number][])
      for (const from of [[-1, -59.5], [0, -59.5], [1, -59.5], [-2.9, -53.5], [2.9, -53.5]] as [number, number][])
        expect(doorMargin(from, to)).toBeGreaterThanOrEqual(0.4)
  })
})
