/**
 * Layout v3.2, physically (owner 2026-12-03, working base): who can walk where. A flood fill per deck over 1 m
 * cells through the Rapier interior world: a cell is open when a floor of that deck is under it, and two
 * neighbours connect when rays at knee and head height between their centres hit nothing (glass is solid here:
 * bodies, not sight). Gates are drawn, not colliding (slice 3), so doors are open.
 */
import { describe, expect, it } from 'vitest'
import { StationPhysics } from './StationPhysics'
import { Lift } from './Lift'
import { HULL_REACH } from '@/universe/stationShape'
import { CONNECTIONS, SECTOR, SECTOR_BOXES, deckFloorY, probeGround, type Rect, type SectorBox } from './sectorLayout'
import { PAVILIONS, doorOf, generatorViolations, inRoom, insidePavilion, pavilionsFrom, N, toWorld, type Pavilion } from './pavilions'

const inRect = (x: number, z: number, r: Rect, e = 0) => x >= r.x0 - e && x <= r.x1 + e && z >= r.z0 - e && z <= r.z1 + e

/** Cells (centre x, z, on a 1 m grid) reachable on deck `d` from (x, z), never leaving that deck's floor. */
function flood(physics: StationPhysics, boxes: readonly SectorBox[], d: number, x: number, z: number): Set<string> {
  const y = deckFloorY(d)
  const lim = HULL_REACH
  const open = (cx: number, cz: number) => {
    const g = probeGround(boxes, cx, y + 0.05, cz, 0.3)
    return g.ground !== null && Math.abs(g.ground - y) < 0.3
  }
  const key = (cx: number, cz: number) => `${cx},${cz}`
  const sx = Math.floor(x) + 0.5
  const sz = Math.floor(z) + 0.5
  const seen = new Set<string>([key(sx, sz)])
  const queue: [number, number][] = [[sx, sz]]
  while (queue.length) {
    const [cx, cz] = queue.shift()!
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx
      const nz = cz + dz
      if (Math.abs(nx) > lim || Math.abs(nz) > lim || seen.has(key(nx, nz)) || !open(nx, nz)) continue
      if ([0.5, 1.6].some((h) => physics.castDistance({ x: cx, y: y + h, z: cz }, { x: dx, y: 0, z: dz }, 1) < 1)) continue
      seen.add(key(nx, nz))
      queue.push([nx, nz])
    }
  }
  return seen
}

const cells = (s: Set<string>) => [...s].map((k) => k.split(',').map(Number) as [number, number])
/** A wall panel filling a door gap on deck `d`. */
const plug = (d: number, x0: number, x1: number, z0: number, z1: number): SectorBox => ({
  kind: 'wall',
  center: [(x0 + x1) / 2, deckFloorY(d) + 1.5, (z0 + z1) / 2],
  half: [(x1 - x0) / 2, 1.5, (z1 - z0) / 2],
  collide: true,
  walkable: false,
})
/** A wall panel across a pavilion's street door (turned with the pavilion). */
const doorPlug = (p: Pavilion): SectorBox => {
  const d = doorOf(p)!
  return { kind: 'wall', center: [d.x, deckFloorY(p.deck) + 1.5, d.z], half: [d.width / 2 + 0.3, 1.5, 0.25], rotY: -p.rot, collide: true, walkable: false }
}
const pav = (id: string) => PAVILIONS.find((p) => p.id === id)!
/** A cell inside each pavilion's room, on the 1 m grid (the cell nearest its centre that `inRoom` keeps). */
function roomSample(p: Pavilion): string {
  let best = ''
  let bd = Infinity
  for (let x = Math.floor(p.x - p.rx); x <= p.x + p.rx; x++)
    for (let z = Math.floor(p.z - p.rx); z <= p.z + p.rx; z++) {
      const cx = x + 0.5
      const cz = z + 0.5
      // Away from the walls (1.2 m inside the ellipse) so the cell's own rays do not graze a panel.
      if (!inRoom(p, cx, cz) || !insidePavilion(p, cx, cz, -1.2)) continue
      const d = Math.hypot(cx - p.x, cz - p.z)
      if (d < bd) {
        bd = d
        best = `${cx},${cz}`
      }
    }
  return best
}
const DECK2 = PAVILIONS.filter((p) => p.deck === 2)
const lb = SECTOR.lobby
const MAIN_DOOR_PLUG = plug(1, -2.2, 2.2, lb.z1 - 0.3, lb.z1 + 0.3)

describe('deck 2: free-standing pavilions on an open deck (v3.2)', () => {
  it('KNOWN POSITIVE: with the quarters street door plugged, his quarters and his shower are cut off, the next lodging is not', async () => {
    const boxes = [...SECTOR_BOXES, doorPlug(pav('his'))]
    const physics = await StationPhysics.create(boxes)
    const g = flood(physics, boxes, 2, 14, 0)
    expect(g.has(roomSample(pav('his')))).toBe(false)
    expect(g.has(roomSample(pav('hisw')))).toBe(false)
    expect(g.has(roomSample(pav('lodnw')))).toBe(true)
    physics.dispose()
  })

  it('from the balcony a walker reaches every deck 2 room by its doors; the locked office 3 alone stays shut', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const g = flood(physics, SECTOR_BOXES, 2, 14, 0)
    console.info('[pavilions] deck 2 region from the balcony:', g.size, 'cells;', DECK2.length, 'rooms')
    const missed = DECK2.filter((p) => !g.has(roomSample(p))).map((p) => p.id)
    expect(missed).toEqual(['off3'])
    physics.dispose()
  })

  it('every pavilion stands inside the window corridor and out of the hall / balcony core (the generator’s legality loop)', () => {
    // Planted: the library moved onto the balcony band.
    expect(generatorViolations(pavilionsFrom(N.map((r) => (r[0] === 'lib' ? ([r[0], r[1], 0, 22, r[4], r[5], r[6]] as const) : r))))).toEqual(['lib: core'])
    expect(generatorViolations(PAVILIONS)).toEqual([])
    // Outliers: the loop tests integer points, so a curved wall may cross the corridor line between them.
    const over = PAVILIONS.map((p) => {
      let m = 0
      for (let i = 0; i < 360; i++) {
        const [x, z] = toWorld(p, p.rx * Math.cos((i / 360) * 2 * Math.PI), p.rz * Math.sin((i / 360) * 2 * Math.PI))
        m = Math.max(m, Math.abs(x) - (p.deck === 1 ? 71 : 46), Math.abs(z) - (p.deck === 1 ? 71 : 46))
      }
      return { id: p.id, over: +m.toFixed(2) }
    }).filter((o) => o.over > 0)
    console.info('[pavilions] walls past the window corridor line (m):', JSON.stringify(over))
    for (const o of over) expect(o.over, o.id).toBeLessThan(1)
    for (const p of PAVILIONS) for (const k of CONNECTIONS) if (k.deck === p.deck || k.deck + 1 === p.deck) expect(insidePavilion(p, (k.x0 + k.x1) / 2, (k.z0 + k.z1) / 2, 4), `${p.id} vs ${k.id}`).toBe(false)
  })
})

describe('deck 1: the hotel reception opens onto the base floor only by its main door', () => {
  const REC = ['rec', 'seat'].map(pav) // the minibar left the reception (O61, 2026-12-05): its own street door by the gift shop
  /** Reception glass on its south-west, away from the seating (removed in the known positive). */
  const isSouthWestGlass = (b: SectorBox) => b.pavilion === 'rec' && b.center[2] < lb.z0 + 2.5 && b.center[0] < -1 && b.center[0] > -6
  it('KNOWN POSITIVE: with the main door plugged and the reception’s south-west glass gone, the hall still reaches the reception', async () => {
    expect(SECTOR_BOXES.filter(isSouthWestGlass).length).toBeGreaterThan(0)
    const boxes = [...SECTOR_BOXES.filter((b) => !isSouthWestGlass(b)), MAIN_DOOR_PLUG]
    const physics = await StationPhysics.create(boxes)
    expect(flood(physics, boxes, 1, 0, 30).has('-4.5,-56.5')).toBe(true)
    physics.dispose()
  })

  it('door open: hall → reception; door plugged: the reception (with its seating) is a closed room; the lift shaft is closed on decks 0 and 1', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const hall = flood(physics, SECTOR_BOXES, 1, 0, 30)
    expect(hall.has('-4.5,-56.5')).toBe(true)
    expect(hall.has('-68.5,0.5')).toBe(true) // the window corridor at the west glass (Q126: one 72 m drum)
    expect(cells(hall).filter(([x, z]) => inRect(x, z, SECTOR.lift))).toEqual([])
    physics.dispose()
    const boxes = [...SECTOR_BOXES, MAIN_DOOR_PLUG]
    const plugged = await StationPhysics.create(boxes)
    const lobby = flood(plugged, boxes, 1, -4, -56)
    console.info('[reception] closed by its main door:', lobby.size, 'cells; hall', hall.size, 'cells')
    expect(lobby.has(roomSample(pav('seat')))).toBe(true)
    expect(lobby.has(roomSample(pav('mini')))).toBe(false) // out of the reception now (O61)
    expect(cells(lobby).filter(([x, z]) => !REC.some((p) => insidePavilion(p, x, z, 0.5)))).toEqual([])
    plugged.dispose()
  })

  it('deck 0: the spawn room is closed but for the underdeck workshop, itself closed (O98; the lift is the only way up); the car is reached only while its doors are open here', async () => {
    const inDeck0 = (x: number, z: number) => inRect(x, z, SECTOR.spawnRoom) || inRect(x, z, SECTOR.underdeck)
    // Slice 2 (2026-12-02): the shaft has a door gap; the lift's door slabs close it while the car is away.
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const away = new Lift(physics.world, { startDeck: 1 })
    const g = flood(physics, SECTOR_BOXES, 0, 0, -54)
    console.info('[spawn room]', g.size, 'cells (car away)')
    expect(g.size).toBeGreaterThan(200)
    expect(cells(g).filter(([x, z]) => !inDeck0(x, z))).toEqual([])
    expect(cells(g).filter(([x, z]) => inRect(x, z, SECTOR.underdeck)).length).toBeGreaterThan(100) // through the technical door's gap
    expect(cells(g).filter(([x, z]) => inRect(x, z, SECTOR.lift))).toEqual([])
    away.dispose()
    // Known positive of the same flood: car here, doors open → the car's cells join, still nothing outside the room.
    const here = new Lift(physics.world, { startDeck: 0 })
    physics.world.updateSceneQueries()
    const h = flood(physics, SECTOR_BOXES, 0, 0, -54)
    expect(cells(h).filter(([x, z]) => inRect(x, z, SECTOR.lift)).length).toBeGreaterThan(0)
    expect(cells(h).filter(([x, z]) => !inDeck0(x, z))).toEqual([])
    here.dispose()
    physics.dispose()
  })
})

describe('vertical links', () => {
  it('every flight lands on the balcony band or the top floor; the atrium screen beats a jump', () => {
    const bh = SECTOR.balconyHalf
    const a = SECTOR.atriumHalf
    for (const c of CONNECTIONS) {
      const onBand = (x: number) => Math.abs(x) >= a && Math.abs(x) <= bh
      expect(onBand(c.x0) && onBand(c.x1), c.id).toBe(true)
      expect(Math.abs(c.z0) <= bh && Math.abs(c.z1) <= bh, c.id).toBe(true)
    }
    expect(CONNECTIONS.map((c) => c.deck).sort()).toEqual([1, 1, 2, 2])
    // The walker's jump apex is 1.23 m (docs/CALIBRATION.md, owner? row): the 2.4 m screen is out of reach.
    expect(SECTOR.screenHeight).toBeGreaterThan(1.23 + 0.5)
  })
})
