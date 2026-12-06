/**
 * The seven guest lodgings at the base grade (scene detail grade slice 3): every zone placed (only the seed's optional
 * drops), the same build gives the same rooms, the seed varies mirror / duvet / rug / optional items across the seven,
 * and they read made up and empty (a towel set on each bed, nothing personal). Reachability of every room against its
 * worn-dressing baseline is the shipped-specs test in `rooms.test.ts`.
 */
import { describe, expect, it } from 'vitest'
import { PAVILIONS, inRoom } from '../pavilions'
import { ROOM_DEFS, ROOM_SPECS } from './catalog'
import { LODGINGS, lodgingSpec } from './lodgings'
import { wornObstacles } from './mount'
import { obbPointDist, solveRoom, type SolvedRoom } from './solve'

const byId = new Map(ROOM_DEFS.map((d) => [d.def, d]))
const pav = (id: string) => PAVILIONS.find((p) => p.id === id)!
const solve = (id: string) => solveRoom(pav(id), ROOM_SPECS[id], byId, PAVILIONS, wornObstacles(pav(id)))
const solved: Record<string, SolvedRoom> = Object.fromEntries(LODGINGS.map((id) => [id, solve(id)]))

/** Defs that belong to someone: a lodging nobody lives in holds none of them. */
const PERSONAL = new Set(['med.mug', 'lodge.notebook', 'med.computer', 'med.papers'])
const personal = (r: SolvedRoom) => r.items.filter((i) => PERSONAL.has(i.def)).map((i) => i.key)

describe('the seven lodgings at the base grade', () => {
  it('every lodging has its spec; every non-optional item is placed, in its own room', () => {
    for (const id of LODGINGS) {
      const r = solved[id]
      expect(r.rejected.filter((x) => x.why !== 'dropped by the seed'), id).toEqual([])
      const optional = new Set(ROOM_SPECS[id].items.filter((i) => i.optional !== undefined).map((i) => i.key))
      expect(r.rejected.every((x) => optional.has(x.key)), id).toBe(true)
      expect(r.placements.filter((pl) => !inRoom(pav(id), pl.at[0], pl.at[2])).map((pl) => pl.id), id).toEqual([])
    }
  })
  it('the same build gives the same rooms (spec and solve are deterministic)', () => {
    for (const id of LODGINGS) {
      expect(lodgingSpec(id)).toEqual(ROOM_SPECS[id])
      expect(solve(id)).toEqual(solved[id])
    }
  })
  it('the seed varies them: both mirrors, both duvets, both rugs, optional items both kept and dropped', () => {
    const rs = LODGINGS.map((id) => solved[id])
    const defs = rs.flatMap((r) => r.items.map((i) => i.def))
    console.info('[lodgings]', LODGINGS.map((id) => `${id} ${solved[id].mirrored ? 'M' : '-'} ${solved[id].items.find((i) => i.key === 'bed')!.def.endsWith('.b') ? 'b' : 'a'} drops:${solved[id].rejected.map((x) => x.key).join('+') || 'none'}`).join(' · '))
    expect(new Set(rs.map((r) => r.mirrored)).size).toBe(2)
    expect(defs).toEqual(expect.arrayContaining(['lodge.guest-bed', 'lodge.guest-bed.b', 'lodge.rug', 'lodge.rug.b']))
    for (const key of ['rug', 'rack', 'book']) {
      const kept = rs.filter((r) => r.items.some((i) => i.key === key)).length
      expect(kept, key).toBeGreaterThan(0)
      expect(kept, key).toBeLessThan(LODGINGS.length)
    }
  })
  it('KNOWN POSITIVE: a lodging with a mug on its desk is caught as lived-in', () => {
    const spec = lodgingSpec('lodw1')
    const lived = { ...spec, items: [...spec.items, { key: 'mug', def: 'med.mug', at: 'on' as const, parent: 'desk', anchor: 'top', dx: -0.1 }] }
    expect(personal(solveRoom(pav('lodw1'), lived, byId, PAVILIONS, wornObstacles(pav('lodw1'))))).toEqual(['mug'])
  })
  it('made up and empty: a towel set on every bed, nothing personal', () => {
    for (const id of LODGINGS) {
      const r = solved[id]
      expect(personal(r), id).toEqual([])
      const bed = r.items.find((i) => i.key === 'bed')!
      const towels = r.items.find((i) => i.key === 'towels')!
      expect(obbPointDist(bed.obb!, towels.pose.u, towels.pose.v), id).toBe(0)
      expect(towels.pose.y, id).toBeCloseTo(0.5, 6)
    }
  })
})
