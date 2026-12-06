/**
 * The dock door (owner O59, 2026-12-05: "the spawn room under the base floor is a dead end: the station needs a
 * connector to the outer world, a door that reads as outside"). It stands shut against the spawn room's south wall
 * (toward the hull) and must be seen from the lift's door, which opens north on deck 0: a door hidden behind the shaft
 * would leave the room reading as a dead end. Not walkable beyond: the wall behind it stays solid, so the spawn room
 * stays closed (`barrier.test.ts`, "deck 0: the spawn room is closed").
 */
import { describe, expect, it } from 'vitest'
import { dockDoor } from '@/entities/defs/stationProps'
import { footprint } from './rooms/solve'
import { SECTOR, SECTOR_BOXES } from './sectorLayout'
import { DOCK_DOOR, STATION_PROP_PLACEMENTS } from './stationProps'
import { LIFT_DOOR_Z } from './Lift'

/** True when the plan segment a→b crosses the rectangle (slab test). */
function segmentHitsRect(a: [number, number], b: [number, number], r: { x0: number; x1: number; z0: number; z1: number }): boolean {
  let t0 = 0
  let t1 = 1
  const d = [b[0] - a[0], b[1] - a[1]]
  for (const [p, dp, lo, hi] of [[a[0], d[0], r.x0, r.x1], [a[1], d[1], r.z0, r.z1]] as const) {
    if (Math.abs(dp) < 1e-9) {
      if (p < lo || p > hi) return false
      continue
    }
    const u = (lo - p) / dp
    const v = (hi - p) / dp
    t0 = Math.max(t0, Math.min(u, v))
    t1 = Math.min(t1, Math.max(u, v))
    if (t0 > t1) return false
  }
  return true
}

/** Problems with a dock door placed at (x, z) facing +z. */
function dockProblems(x: number, z: number): string[] {
  const out: string[] = []
  const sp = SECTOR.spawnRoom
  const def = dockDoor()
  const f = footprint(def)
  const halfW = (f.x1 - f.x0) / 2
  const depth = f.z1 - f.z0
  // yaw π: the def's back (+z local) faces −z world, against the south wall's inner face; the back is the frame's.
  const back = Math.max(...def.parts.filter((q) => q.name.startsWith('jamb')).map((q) => q.at[2] + q.size[2] / 2))
  const backZ = z - back
  const wallFace = sp.z0 + SECTOR.wall / 2
  if (Math.abs(backZ - wallFace) > 0.06) out.push(`not against the south wall (back at ${backZ.toFixed(2)}, wall face ${wallFace.toFixed(2)})`)
  if (x - halfW < sp.x0 + SECTOR.wall / 2 || x + halfW > sp.x1 - SECTOR.wall / 2) out.push('wider than its wall')
  if (depth > 0.8) out.push('too deep')
  // Seen on stepping out of the lift: an eye 2 m out of its door, at its left edge, middle or right edge.
  const eyes: [number, number][] = [-1.2, 0, 1.2].map((ex) => [ex, LIFT_DOOR_Z + 2])
  const target: [number, number] = [x, z - depth / 2]
  const shaft = SECTOR.lift
  if (eyes.every((e) => segmentHitsRect(e, target, shaft))) out.push('hidden behind the lift shaft from the lift door')
  return out
}

describe('the dock door (O59): the spawn room’s connector to the outside', () => {
  it('KNOWN POSITIVE: centred behind the lift shaft it is hidden from the lift door', () => {
    expect(dockProblems(0, DOCK_DOOR.z)).toContain('hidden behind the lift shaft from the lift door')
  })
  it('KNOWN POSITIVE: 0.5 m off the wall is caught', () => {
    expect(dockProblems(DOCK_DOOR.x, DOCK_DOOR.z + 0.5).some((p) => p.startsWith('not against the south wall'))).toBe(true)
  })
  it('as placed: against the south wall, inside the room, seen from the lift door; one placement, shut (no gap in the wall)', () => {
    expect(dockProblems(DOCK_DOOR.x, DOCK_DOOR.z)).toEqual([])
    const pl = STATION_PROP_PLACEMENTS.filter((p) => p.def === 'prop.dock-door')
    expect(pl).toHaveLength(1)
    expect(pl[0].yaw).toBeCloseTo(Math.PI)
    // The south wall of the spawn room is whole: its boxes cover x −10…10 at z0 with no gap.
    const sp = SECTOR.spawnRoom
    const south = SECTOR_BOXES.filter((b) => b.kind === 'wall' && b.center[1] < 6 && Math.abs(b.center[2] - sp.z0) < 0.2)
    const covered = south.reduce((s, b) => s + 2 * b.half[0], 0)
    expect(covered).toBeGreaterThanOrEqual(sp.x1 - sp.x0)
  })
})
