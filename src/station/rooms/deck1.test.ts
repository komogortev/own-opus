/**
 * Deck 1 at the base grade (owner orders O61 O62 O63 O65, playthrough 2026-12-05): every item placed in its own room,
 * the reception's story anchors kept clear, the cinema's seats, and the minibar's terrace on the common floor clear of
 * every door front, route lane and room, without cutting the deck's floor apart. Room reachability against the worn
 * dressings is the shipped-specs test in `rooms.test.ts`.
 */
import { Scene } from 'three'
import { describe, expect, it } from 'vitest'
import { EntityWorld, createPalette, type ColliderPort, type Placement } from '@/entities'
import { PALETTE } from '@/render/palette'
import { NavGrid, CELL } from '../npc/navGrid'
import { PAVILIONS, doorOf, inRoom, toLocal, toWorld } from '../pavilions'
import { SECTOR_BOXES, SECTOR_ROUTE, deckFloorY } from '../sectorLayout'
import { SECTOR_VOLUMES } from '../venues'
import { closePropCells } from '../stationProps'
import { ROOM_DEFS, ROOM_SPECS } from './catalog'
import { CINE_ROWS, DECK1_SPECS, DECK1_SPOTS, OUTDOOR_PLACEMENTS, TERRACE_TURN } from './deck1'
import { outdoorPlacements, roomPlacements, wornObstacles } from './mount'
import { signOf } from '../signs'
import { instrumentSpots } from './musicRoom'
import { footprint, obbPointDist, sizeCollider, solveRoom, type SolvedRoom } from './solve'

const byId = new Map(ROOM_DEFS.map((d) => [d.def, d]))
const pav = (id: string) => PAVILIONS.find((p) => p.id === id)!
const ROOMS = Object.keys(DECK1_SPECS)
const solved: Record<string, SolvedRoom> = Object.fromEntries(ROOMS.map((id) => [id, solveRoom(pav(id), ROOM_SPECS[id], byId, PAVILIONS, wornObstacles(pav(id)))]))

describe('deck 1 at the base grade', () => {
  it('thirteen rooms have their specs (the café left for deck 2, O82); every item is placed, in its own room', () => {
    expect(ROOMS.sort()).toEqual(['bar', 'cine', 'gift', 'guard', 'life', 'mini', 'obs', 'obse', 'obsw', 'quiet', 'rec', 'seat', 'work'])
    for (const id of ROOMS) {
      const r = solved[id]
      expect(pav(id).deck, id).toBe(1)
      expect(r.rejected, id).toEqual([])
      expect(r.items.length, id).toBe(ROOM_SPECS[id].items.length)
      expect(r.placements.filter((pl) => !inRoom(pav(id), pl.at[0], pl.at[2])).map((pl) => pl.id), id).toEqual([])
    }
    console.info('[deck1] items', ROOMS.map((id) => `${id} ${solved[id].items.length}`).join(' · '))
  })

  it('the reception keeps the lift door and the desk clear (story anchors)', () => {
    const r = solved.rec
    for (const s of [DECK1_SPOTS.liftDoor, DECK1_SPOTS.desk]) {
      const [u, v] = toLocal(pav('rec'), s.x, s.z)
      expect(r.items.filter((i) => i.obb && obbPointDist(i.obb, u, v) < 1.2).map((i) => i.key)).toEqual([])
    }
  })

  it(`the cinema seats ${CINE_ROWS * 12} in ${CINE_ROWS} rows of two blocks of six, facing the screen`, () => {
    const rows = solved.cine.items.filter((i) => i.def === 'amen.cinema-row.6')
    expect(rows.length * 6).toBe(CINE_ROWS * 12)
    const screen = solved.cine.items.find((i) => i.def === 'amen.cinema-screen')!
    // Every row is nearer the screen's wall than the street door and faces it (its front, local −z, toward the screen).
    for (const r of rows) {
      const fwd = [-Math.sin(r.pose.phi), -Math.cos(r.pose.phi)]
      const to = [screen.pose.u - r.pose.u, screen.pose.v - r.pose.v]
      expect(fwd[0] * to[0] + fwd[1] * to[1], r.key).toBeGreaterThan(0)
    }
  })

  it('the security room has the isolator, the monitor desk and the lockers (O63)', () => {
    expect(['amen.isolator', 'amen.monitor-bank', 'amen.lockers'].every((d) => solved.guard.items.some((i) => i.def === d))).toBe(true)
  })
})

// ─── Round 2 orders (owner playthrough 2026-12-05): O72, O75, O77 ────────────

/** Seats a room's solve offers: a sofa three, an armchair one. */
const SEATS: Readonly<Record<string, number>> = { 'amen.sofa': 3, 'amen.sofa.b': 3, 'amen.armchair': 1, 'amen.armchair.b': 1 }
const seats = (r: SolvedRoom) => r.items.reduce((n, i) => n + (SEATS[i.def] ?? 0), 0)
const has = (r: SolvedRoom, def: string) => r.items.filter((i) => i.def === def).length
/** A spot's problems in its room: furniture within `r` of it, or the straight path from the street door crossed. */
function spotProblems(room: SolvedRoom, id: string, x: number, z: number, r: number): string[] {
  const p = pav(id)
  const [u, v] = toLocal(p, x, z)
  const out = room.items.filter((i) => i.obb && obbPointDist(i.obb, u, v) < r).map((i) => `${i.key} on the spot`)
  const d = doorOf(p)!
  const [du, dv] = toLocal(p, d.x, d.z)
  for (let k = 1; k < 20; k++) {
    const t = k / 20
    for (const i of room.items) if (i.obb && obbPointDist(i.obb, du + (u - du) * t, dv + (v - dv) * t) < 0.6) out.push(`${i.key} on the path`)
  }
  if (!inRoom(p, x, z)) out.push('outside the room')
  return [...new Set(out)]
}

describe('round 2 and 3 (O72, O75, O77, O97): the lounge seats 10-12, the barista’s café grows, life support vs workshop', () => {
  it('O72: the lounge by the lift seats 10 to 12 and holds luggage (trolleys, cases)', () => {
    expect(seats(solved.seat)).toBeGreaterThanOrEqual(10)
    expect(seats(solved.seat)).toBeLessThanOrEqual(12)
    expect(has(solved.seat, 'amen.luggage-trolley') + has(solved.seat, 'amen.luggage-pile')).toBeGreaterThanOrEqual(3)
  })
  it('O75: inside, an order counter (not a bar desk) and a fridge; no bar stools', () => {
    expect(has(solved.mini, 'amen.order-counter')).toBe(1)
    expect(has(solved.mini, 'amen.fridge')).toBeGreaterThanOrEqual(1)
    expect(has(solved.mini, 'amen.bar-counter') + has(solved.mini, 'amen.bar-stool')).toBe(0)
  })
  it('O75: 10 to 12 tables outside, four chairs each (a crowd of 50-60 with the standing), turned slightly', () => {
    const tables = OUTDOOR_PLACEMENTS.filter((pl) => pl.def === 'amen.cafe-table')
    expect(tables.length).toBeGreaterThanOrEqual(10)
    expect(tables.length).toBeLessThanOrEqual(12)
    expect(OUTDOOR_PLACEMENTS.filter((pl) => pl.def === 'amen.cafe-chair').length).toBe(tables.length * 4)
    expect(Math.abs(TERRACE_TURN)).toBeGreaterThan((5 * Math.PI) / 180)
    expect(Math.abs(TERRACE_TURN)).toBeLessThan((20 * Math.PI) / 180)
  })
  it('O77 / Q40: life support is the air and water plant (tanks, scrubbers, pipes, no bench)', () => {
    expect(has(solved.life, 'amen.tank')).toBeGreaterThanOrEqual(2)
    expect(has(solved.life, 'amen.scrubber')).toBeGreaterThanOrEqual(2)
    expect(has(solved.life, 'amen.pipe-run')).toBeGreaterThanOrEqual(2)
    expect(has(solved.life, 'amen.workbench') + has(solved.life, 'lodge.bench') + has(solved.life, 'amen.tool-wall')).toBe(0)
  })
  it('O97 (round 3): the workshop is the music room: a piano, chimes, a violin, a drum; the machines and his cot left for the underdeck (O98)', () => {
    for (const d of ['music.piano', 'music.chimes', 'music.violin', 'music.drum']) expect(has(solved.work, d), d).toBe(1)
    for (const d of ['amen.workbench', 'amen.tool-wall', 'amen.cot', 'amen.lockers', 'amen.tank']) expect(has(solved.work, d), d).toBe(0)
    expect(pav('work').label).toMatch(/music/i)
    expect(signOf('work')).toBe('MUSIC ROOM')
    expect(pav('work').role.volume).toBe('music-room')
  })
  it('KNOWN POSITIVE: a spot under the piano is caught', () => {
    const piano = solved.work.items.find((i) => i.def === 'music.piano')!
    const [x, z] = toWorld(pav('work'), piano.pose.u, piano.pose.v)
    expect(spotProblems(solved.work, 'work', x, z, 0.5).length).toBeGreaterThan(0)
  })
  it('each instrument has a place to stand and play it: open floor before it, a straight walk from the street door', () => {
    const spots = instrumentSpots(roomPlacements([solved.work]))
    expect(spots.map((s) => s.id).sort()).toEqual(['chimes', 'drum', 'piano', 'violin'])
    // The piano's stool is where he sits to play it (no collider): not an obstacle to its own spot.
    const noStool = { ...solved.work, items: solved.work.items.filter((i) => i.key !== 'stool') }
    for (const s of spots) {
      expect(spotProblems(noStool, 'work', s.x, s.z, 0.35), s.id).toEqual([])
      expect(s.y).toBe(Y1)
    }
  })
  it('the clerk’s standing spot is kept clear in the gift shop', () => {
    expect(spotProblems(solved.gift, 'gift', DECK1_SPOTS.clerk.x, DECK1_SPOTS.clerk.z, 0.8)).toEqual([])
  })
})

// ─── The minibar's terrace on the common floor (O61) ─────────────────────────

const Y1 = deckFloorY(1)
/** Deck 1 legs of the tour route, [x0, z0, x1, z1]. */
const LANES = SECTOR_ROUTE.flatMap((w, i) => {
  const n = SECTOR_ROUTE[i + 1]
  return n && w.p[1] === Y1 && n.p[1] === Y1 ? [[w.p[0], w.p[2], n.p[0], n.p[2]] as const] : []
})
const segDist = (px: number, pz: number, [x0, z0, x1, z1]: readonly number[]) => {
  const dx = x1 - x0
  const dz = z1 - z0
  const L = dx * dx + dz * dz
  const t = L ? Math.max(0, Math.min(1, ((px - x0) * dx + (pz - z0) * dz) / L)) : 0
  return Math.hypot(px - (x0 + t * dx), pz - (z0 + t * dz))
}
/** The radius of a placement's footprint, m. */
const radius = (pl: Placement) => {
  const f = footprint(byId.get(pl.def)!)
  return Math.hypot(Math.max(-f.x0, f.x1), Math.max(-f.z0, f.z1))
}
/** What is wrong with a list of outdoor placements: inside a room, in a door's 2 m front, on a route lane (2 m half-width). */
function terraceProblems(list: readonly Placement[]): string[] {
  const doors = PAVILIONS.filter((p) => p.deck === 1).flatMap((p) => {
    const d = doorOf(p)
    if (!d) return []
    const L = Math.hypot(...d.out)
    return [{ id: p.id, x: d.x + (d.out[0] / L) * 1.0, z: d.z + (d.out[1] / L) * 1.0 }]
  })
  return list
    .filter((pl) => sizeCollider(byId.get(pl.def)!) === 'bounds')
    .flatMap((pl) => {
      const [x, , z] = pl.at
      const r = radius(pl)
      const out: string[] = []
      const room = PAVILIONS.find((p) => p.deck === 1 && inRoom(p, x, z))
      if (room) out.push(`${pl.id} inside ${room.id}`)
      for (const d of doors) if (Math.hypot(x - d.x, z - d.z) < 2.0 + r) out.push(`${pl.id} in front of ${d.id}'s door`)
      if (LANES.some((s) => segDist(x, z, s) < 2 + r)) out.push(`${pl.id} on a route lane`)
      return out
    })
}

/** Deck 1 open cells not connected to the hall centre's walk, on a grid with `blocks` closed. */
function deck1Islands(list: readonly Placement[]): number {
  const colliders: ColliderPort = { setGroup() {}, commit() {} }
  const world = new EntityWorld({ scene: new Scene(), palette: createPalette({ slots: PALETTE }), defs: ROOM_DEFS, colliders })
  world.build(outdoorPlacements('base', ROOM_DEFS, list))
  const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
  closePropCells(nav, world, 'rooms')
  const g = nav.decks[1]
  const [sx, sz] = [-17.5, -10] // the cross-hall walk's west end
  const start = Math.floor((sz - g.z0) / CELL) * g.nx + Math.floor((sx - g.x0) / CELL)
  const seen = new Set([start])
  const q = [start]
  while (q.length) {
    const c = q.pop()!
    const i = c % g.nx
    for (const n of [c - 1, c + 1, c - g.nx, c + g.nx]) {
      if (n < 0 || n >= g.open.length || seen.has(n) || !g.open[n]) continue
      if ((n === c - 1 && i === 0) || (n === c + 1 && i === g.nx - 1)) continue
      seen.add(n)
      q.push(n)
    }
  }
  let open = 0
  for (const o of g.open) if (o) open++
  return open - seen.size
}

describe('the minibar terrace (O61): on the common floor, clear of doors, lanes and rooms', () => {
  it('KNOWN POSITIVE: a table on the gift shop’s door front, one inside the minibar and one on the route lane are caught', () => {
    const gift = doorOf(pav('gift'))!
    const mini = pav('mini')
    const planted: Placement[] = [
      { id: 'room:mini-terrace:gift', def: 'amen.cafe-table', at: [gift.x + gift.out[0], Y1, gift.z + gift.out[1]], yaw: 0 },
      { id: 'room:mini-terrace:inside', def: 'amen.cafe-table', at: [mini.x, Y1, mini.z], yaw: 0 },
      { id: 'room:mini-terrace:lane', def: 'amen.cafe-table', at: [0, Y1, -50], yaw: 0 },
    ]
    const found = terraceProblems(planted)
    expect(found.some((s) => s.includes(":gift in front of gift's door"))).toBe(true)
    expect(found.some((s) => s.includes(':inside inside mini'))).toBe(true)
    expect(found.some((s) => s.includes(':lane on a route lane'))).toBe(true)
  })
  it('KNOWN POSITIVE: a ring of tables round a patch of floor leaves an island', () => {
    const [cx, cz] = [-12, -36.5]
    const ring: Placement[] = [-2, -1, 0, 1, 2].flatMap((a) => [-2, -1, 0, 1, 2].filter((b) => Math.abs(a) === 2 || Math.abs(b) === 2).map((b) => ({ id: `room:mini-terrace:r${a + 2}${b + 2}`, def: 'amen.cafe-table', at: [cx + a, Y1, cz + b] as [number, number, number], yaw: 0 })))
    expect(deck1Islands(ring)).toBeGreaterThan(deck1Islands([]))
  })
  it('the shipped terrace (O75: 10-12 tables): no problem, no island', () => {
    expect(terraceProblems(OUTDOOR_PLACEMENTS)).toEqual([])
    expect(deck1Islands(OUTDOOR_PLACEMENTS)).toBe(deck1Islands([]))
    // Outside every room, on deck 1's floor.
    expect(OUTDOOR_PLACEMENTS.filter((pl) => PAVILIONS.some((p) => inRoom(p, pl.at[0], pl.at[2]) && p.deck === 1)).map((pl) => pl.id)).toEqual([])
  })
  it('the prototype grade has no terrace', () => {
    expect(outdoorPlacements('prototype', ROOM_DEFS)).toEqual([])
  })
})
