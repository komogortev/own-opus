/**
 * Phase 3 of the 2026-12-05 orders: the washroom risers dressed (O44), the shower cabins closed for privacy (O52), the
 * office desks either side of the aisle (O48). Reachability of every room against its worn-dressing baseline is the
 * shipped-specs test in `rooms.test.ts`; the staff spots kept clear is `deck2.test.ts`.
 */
import { describe, expect, it } from 'vitest'
import type { EntityDef, Part } from '@/entities'
import { lodgeShower } from '@/entities/defs/lodging'
import { PAVILIONS, inRoom, toLocal } from '../pavilions'
import { ROOM_DEFS, ROOM_SPECS } from './catalog'
import { DECK2_SPOTS, OFF_SPEC } from './deck2'
import { WASHROOMS, WASHROOM_SPEC } from './washrooms'
import { wornObstacles } from './mount'
import { solveRoom, type SolvedRoom } from './solve'
import type { RoomSpec } from './types'

const byId = new Map(ROOM_DEFS.map((d) => [d.def, d]))
const pav = (id: string) => PAVILIONS.find((p) => p.id === id)!
const solve = (id: string, spec: RoomSpec = ROOM_SPECS[id]) => solveRoom(pav(id), spec, byId, PAVILIONS, wornObstacles(pav(id)))

describe('the washrooms (O44): every riser on every deck dressed', () => {
  it('six risers wear the spec; the stalls (three toilets) and the basins stand in each, inside the riser', () => {
    expect(WASHROOMS.length).toBe(6)
    for (const id of WASHROOMS) {
      const r = solve(id)
      expect(ROOM_SPECS[id], id).toBe(WASHROOM_SPEC)
      expect(r.rejected.filter((x) => x.why !== 'dropped by the seed'), id).toEqual([])
      expect(r.items.map((i) => i.def).filter((d) => d === 'wash.stalls' || d === 'wash.basins').sort(), id).toEqual(['wash.basins', 'wash.stalls'])
      expect(r.placements.filter((pl) => !inRoom(pav(id), pl.at[0], pl.at[2])).map((pl) => pl.id), id).toEqual([])
    }
    const stalls = byId.get('wash.stalls')!
    expect(stalls.parts.filter((p) => p.name.startsWith('bowl')).length).toBe(3)
    expect(stalls.parts.filter((p) => p.name.startsWith('door')).length).toBe(3)
  })
})

/** What a cabin shows: parts that are see-through (glass shader or opacity < 1) and whether its front is closed. */
function privacyProblems(d: EntityDef): string[] {
  const out: string[] = []
  for (const p of d.parts) if (p.shader === 'glass' || (p.opacity ?? 1) < 1) out.push(`${p.name} see-through`)
  const tray = d.parts.find((p) => p.name === 'tray')!
  const front = tray.at[2] - tray.size[2] / 2
  const closes = (p: Part) => Math.abs(p.at[2] - front) < 0.06 && p.size[0] >= tray.size[0] * 0.85 && p.size[1] >= 1.7
  if (!d.parts.some(closes)) out.push('open front')
  return out
}

describe('shower privacy (O52): the cabin in his shower and in every lodging is closed and frosted', () => {
  it('KNOWN POSITIVE: the cabin as it was (clear glass sides, open front) is caught', () => {
    const was: EntityDef = {
      ...lodgeShower(),
      parts: [
        ...lodgeShower().parts.filter((p) => !['sideL', 'sideR', 'door', 'frameTop', 'handle'].includes(p.name)),
        { name: 'sideL', prim: { kind: 'box' }, at: [-0.46, 0.1, 0.02], size: [0.03, 1.9, 0.86], slot: 'prop.med.glass', shader: 'glass', opacity: 0.35 },
      ],
    }
    expect(privacyProblems(was)).toEqual(['sideL see-through', 'open front'])
  })
  it('the shipped cabin: nothing see-through, a door across its front; his shower and the seven lodgings use it', () => {
    expect(privacyProblems(byId.get('lodge.shower')!)).toEqual([])
    for (const id of ['hisw', 'lodnw', 'lodw1', 'lodw2', 'lodw3', 'lodsw1', 'lodsw2', 'lodsw3']) expect(solve(id).items.some((i) => i.def === 'lodge.shower'), id).toBe(true)
  })
})

/**
 * Office desks (O48): each staff desk faces its owner's spot from the side, across the door-to-window aisle; nobody
 * works facing the window with the door behind. "Faces from the side": the desk's front, as seen from the spot, is
 * within 30° of the room's long (u) axis.
 */
function deskProblems(r: SolvedRoom): string[] {
  const p = pav('off')
  const out: string[] = []
  for (const [desk, spot] of [['doc-desk', 'director'], ['pr-desk', 'pr']] as const) {
    const d = r.items.find((i) => i.key === desk)
    if (!d) {
      out.push(`${desk} missing`)
      continue
    }
    const [su, sv] = toLocal(p, DECK2_SPOTS[spot].x, DECK2_SPOTS[spot].z)
    const fwd = [-Math.sin(d.pose.phi), -Math.cos(d.pose.phi)]
    const to = [su - d.pose.u, sv - d.pose.v]
    const L = Math.hypot(to[0], to[1])
    if (fwd[0] * to[0] + fwd[1] * to[1] < 0.7 * L) out.push(`${desk} does not face ${spot}`)
    if (Math.abs(to[0]) < Math.cos(Math.PI / 6) * L) out.push(`${desk} is not beside ${spot}`)
  }
  return out
}

describe('office desks (O48): either side of the aisle, each facing its owner', () => {
  it('KNOWN POSITIVE: the PR desk as it stood (between him and the window) is caught', () => {
    const p = pav('off')
    const [u, v] = toLocal(p, DECK2_SPOTS.pr.x, DECK2_SPOTS.pr.z)
    const was: RoomSpec = { ...OFF_SPEC, items: OFF_SPEC.items.map((i) => (i.key === 'pr-desk' ? { ...i, u: u / p.rx, v: (v - 1.05) / p.rz, yaw: Math.PI } : i)) }
    expect(deskProblems(solve('off', was))).toEqual(['pr-desk is not beside pr'])
  })
  it('the shipped office: both desks beside their owners, facing them', () => {
    expect(deskProblems(solve('off'))).toEqual([])
  })
})
