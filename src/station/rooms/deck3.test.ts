/**
 * Deck 3 at the base grade (owner order O84, playthrough 2026-12-05 round 2: "the observation room is empty, the roof
 * garden is empty"): the observation room (his thread's view), the roof garden and the terrace bar. Every item placed
 * in its own room; each room holds what its archetype needs (plan `docs/plans/scene-detail-grade.md` §3). Reachability
 * against the bare grid is the shipped-specs test in `rooms.test.ts`; the batch budget is the draw-calls test there.
 */
import { describe, expect, it } from 'vitest'
import { PAVILIONS, inRoom } from '../pavilions'
import { ROOM_DEFS, ROOM_SPECS } from './catalog'
import { DECK3_SPECS } from './deck3'
import { wornObstacles } from './mount'
import { solveRoom, type SolvedRoom } from './solve'
import type { RoomSpec } from './types'

const byId = new Map(ROOM_DEFS.map((d) => [d.def, d]))
const pav = (id: string) => PAVILIONS.find((p) => p.id === id)!
const solve = (id: string, spec: RoomSpec = ROOM_SPECS[id]) => solveRoom(pav(id), spec, byId, PAVILIONS, wornObstacles(pav(id)))
const ROOMS = ['obs3', 'gar3', 'bar3']
const SEATS: Readonly<Record<string, number>> = { 'amen.sofa': 3, 'amen.sofa.b': 3, 'amen.armchair': 1, 'amen.armchair.b': 1, 'amen.lounger': 1, 'garden.bench': 2, 'amen.bar-stool': 1, 'amen.cafe-chair': 1 }

/** What a deck 3 room lacks against its archetype (O84 at the base grade). */
function deck3Problems(id: string, r: SolvedRoom): string[] {
  const n = (def: string) => r.items.filter((i) => i.def === def).length
  const seats = r.items.reduce((a, i) => a + (SEATS[i.def] ?? 0), 0)
  const out: string[] = []
  if (id === 'obs3') {
    if (n('amen.telescope') < 1) out.push('obs3: no telescope')
    if (n('prop.viewing-scope') < 2) out.push('obs3: fewer than two viewing scopes')
    if (n('amen.lounger') < 4) out.push('obs3: fewer than four loungers facing the window')
    if (n('amen.star-chart') < 1) out.push('obs3: no star chart')
    if (seats < 8) out.push(`obs3: seats ${seats} < 8`)
    // Loungers face the outer glass: their front (local −z) points away from the street door (−v).
    for (const i of r.items.filter((k) => k.def === 'amen.lounger')) if (-Math.cos(i.pose.phi) >= 0) out.push(`obs3: ${i.key} does not face the window`)
  }
  if (id === 'gar3') {
    if (n('garden.bed') < 4) out.push('gar3: fewer than four planter beds')
    if (n('garden.tree') < 3) out.push('gar3: fewer than three trees')
    if (n('garden.bench') < 2) out.push('gar3: fewer than two benches')
    if (n('garden.stone') < 5) out.push('gar3: no stepping-stone path')
  }
  if (id === 'bar3') {
    if (n('amen.back-bar') < 1 || n('amen.bar-counter') < 1) out.push('bar3: no bar')
    if (n('amen.bar-stool') < 4) out.push('bar3: fewer than four stools')
    if (n('amen.cafe-table') < 3) out.push('bar3: fewer than three tables')
    if (seats < 14) out.push(`bar3: seats ${seats} < 14`)
  }
  return out
}

describe('deck 3 at the base grade (O84)', () => {
  it('KNOWN POSITIVE: the three rooms as they stood on main (no spec, nothing in them) fail', () => {
    const empty: RoomSpec = { archetype: 'lounge', items: [] }
    const problems = ROOMS.flatMap((id) => deck3Problems(id, solve(id, empty)))
    for (const p of ['obs3: no telescope', 'gar3: fewer than three trees', 'bar3: no bar']) expect(problems).toContain(p)
  })

  it('the three rooms have their specs; every item is placed, in its own room', () => {
    expect(Object.keys(DECK3_SPECS).sort()).toEqual([...ROOMS].sort())
    for (const id of ROOMS) {
      const r = solve(id)
      expect(ROOM_SPECS[id], id).toBe(DECK3_SPECS[id])
      expect(pav(id).deck, id).toBe(3)
      expect(r.rejected, id).toEqual([])
      expect(r.items.length, id).toBe(ROOM_SPECS[id].items.length)
      expect(r.placements.filter((pl) => !inRoom(pav(id), pl.at[0], pl.at[2])).map((pl) => pl.id), id).toEqual([])
    }
  })

  it('each room holds what its kind needs: the observation room its telescope, scopes, loungers to the window and star chart; the garden its beds, trees, benches and path; the terrace bar its bar, stools and tables', () => {
    const problems = ROOMS.flatMap((id) => deck3Problems(id, solve(id)))
    console.info('[deck3] items', ROOMS.map((id) => `${id} ${solve(id).items.length}`).join(' · '))
    expect(problems).toEqual([])
  })
})
