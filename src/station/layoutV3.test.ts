/**
 * Layout v3.2 build checks (`docs/plans/layout-v3-build-brief.md`, "Checks, each with a known positive first").
 * Every check runs its PLANTED case first and must see it fail:
 *  1. Lanes: every `LANES` rectangle stays walkable in the nav grid (planted: a pavilion moved into the gate funnel).
 *  2. Risers: the washroom footprints are equal (x, z, r) on decks 1–3 (planted: one riser shifted 1 m).
 *  3. Tour: a walk-through reaches every pavilion door (street and inner) and climbs every flight (planted: a door removed).
 *  4. Gate sightline: re-measured from the main gate and recorded, no threshold (planted: a wall across the funnel).
 *  5. Start points: Opening (the lab bed), Zoo (inside the glass walls), Concert (the stage) still resolve
 *     (planted: the Opening point moved out of the lab).
 *  6. Entries (owner walk-through 2026-12-03: "one room has no entry at all"): EVERY PAVILION has at least one
 *     entry, and that entry is reachable on the nav grid; an unlocked room is reachable through it (planted: office 3
 *     as first built, with no door; the gift shop's door removed). Check 3 could not catch the doorless office: it
 *     enumerated doors, so a pavilion without one was never on its list.
 *  Nameplates: one per pavilion, the generator's label, by its door (planted: a plate moved off its door).
 */
import { describe, expect, it } from 'vitest'
import { StationPhysics } from './StationPhysics'
import { StationWalker } from './StationWalker'
import { TourDriver } from './tour'
import { CONNECTIONS, SECTOR_BOXES, buildSectorBoxes, deckFloorY, type SectorBox, type Waypoint } from './sectorLayout'
import { SIGNS, prototypeSignProblems, signOf } from './signs'
import { LANES, N, PAVILIONS, WASH, doorOf, generatorViolations, innerDoor, innerDoorOf, inRoom, insidePavilion, nameplates, overlapping, ownsShared, pavilionOf, pavilionsFrom, type Nameplate, type Pavilion, type PavilionRow } from './pavilions'
import { NavGrid } from './npc/navGrid'
import { hullApothem } from '@/universe/stationShape'
import { SECTOR_GATES, SECTOR_VOLUMES, SLICE_EPISODES, matchEpisode } from './venues'
import { sightline } from './sightline'
import { LAB_BED, STAGE_Y, ZOO_CORE } from './venueDressings'
import { EPISODE_START, type StartPoint } from '@/episodes/episodeStart'

const DT = 1 / 60
const moved = (id: string, x: number, z: number): PavilionRow[] => N.map((r) => (r[0] === id ? ([r[0], r[1], x, z, r[4], r[5], r[6]] as const) : r))

// ─── 1. Lanes ────────────────────────────────────────────────────────────────

/** Lane cells (centres inside the lane) that the pavilions close: open without the pavilion walls, shut with them. */
function laneLosses(boxes: readonly SectorBox[]): string[] {
  const withP = new NavGrid(boxes, SECTOR_VOLUMES)
  const without = new NavGrid(boxes.filter((b) => !b.pavilion), SECTOR_VOLUMES)
  const out: string[] = []
  for (const [d, x0, x1, z0, z1, why] of LANES) {
    const g = withP.decks[d]
    const b = without.decks[d]
    let lost = 0
    let open = 0
    for (let x = Math.floor(x0) + 0.5; x < x1; x++)
      for (let z = Math.floor(z0) + 0.5; z < z1; z++) {
        const c = withP.cellOf(g, x, z)
        if (b.open[c] !== 1) continue
        open++
        if (g.open[c] !== 1) lost++
      }
    if (lost || !open) out.push(`deck ${d} ${why}: ${lost} of ${open} cells closed`)
  }
  return out
}

describe('check 1: the map lanes stay walkable in the nav grid', () => {
  it('KNOWN POSITIVE: the gift shop moved into the gate funnel closes the main-gate lane', () => {
    const losses = laneLosses(buildSectorBoxes(moved('gift', 0, -34)))
    console.info('[lanes planted]', losses)
    expect(losses.some((l) => l.startsWith('deck 1 main gate'))).toBe(true)
  })
  it('v3.2 as built: every lane cell open without the pavilions is open with them', () => {
    const losses = laneLosses(SECTOR_BOXES)
    console.info('[lanes]', LANES.length, 'lanes,', losses.length ? losses : 'none closed')
    expect(losses).toEqual([])
  })
})

// ─── 2. Risers ───────────────────────────────────────────────────────────────

/** Each riser's footprint from its built wall panels: (x, z) = mean panel centre, r = mean distance to it. */
function riserFootprints(boxes: readonly SectorBox[]): Record<string, { x: number; z: number; r: number }> {
  const out: Record<string, { x: number; z: number; r: number }> = {}
  for (const id of ['w1_1', 'w1_2', 'w1_3', 'w2_1', 'w2_2', 'w2_3']) {
    const bs = boxes.filter((b) => b.pavilion === id)
    const x = bs.reduce((s, b) => s + b.center[0], 0) / bs.length
    const z = bs.reduce((s, b) => s + b.center[2], 0) / bs.length
    const r = bs.reduce((s, b) => s + Math.hypot(b.center[0] - x, b.center[2] - z), 0) / bs.length
    out[id] = { x: +x.toFixed(3), z: +z.toFixed(3), r: +r.toFixed(3) }
  }
  return out
}
const misaligned = (f: Record<string, { x: number; z: number; r: number }>) =>
  ['w1', 'w2'].filter((k) => [2, 3].some((d) => ['x', 'z', 'r'].some((c) => Math.abs(f[`${k}_${d}`][c as 'x'] - f[`${k}_1`][c as 'x']) > 0.01)))

describe('check 2: the two washroom risers stand at the same (x, z, r) on decks 1–3', () => {
  it('KNOWN POSITIVE: riser w1 shifted 1 m on deck 2 is caught', () => {
    const f = riserFootprints(buildSectorBoxes(moved('w1_2', WASH[0][0] + 1, WASH[0][1])))
    expect(misaligned(f)).toEqual(['w1'])
  })
  it('v3.2 as built: both risers aligned on every deck, at the plan’s (40, 14) and (−26, −24)', () => {
    const f = riserFootprints(SECTOR_BOXES)
    console.info('[risers]', JSON.stringify(f))
    expect(misaligned(f)).toEqual([])
    expect(Math.hypot(f.w1_1.x - 40, f.w1_1.z - 14)).toBeLessThan(0.6) // the door gap pulls the panel mean ~0.3 m off
    expect(Math.hypot(f.w2_1.x + 26, f.w2_1.z + 24)).toBeLessThan(0.6)
  })
})

// ─── 3. Tour ─────────────────────────────────────────────────────────────────

const TOUR_START: Record<number, [number, number]> = { 1: [0, -44], 2: [-24, 5], 3: [22, 20] }

/**
 * A walk-through of one deck: from a landing, along nav-grid paths to each pavilion's street door (in angle order
 * round the core), through it to 2 m inside and back out; from inside a host, through each inner door into the
 * joined room and back. Labels name the pavilion and the stop.
 */
function deckTour(deck: number, pavs: readonly Pavilion[], nav: NavGrid): Waypoint[] {
  const y = deckFloorY(deck)
  const out: Waypoint[] = []
  let cur = { x: TOUR_START[deck][0], z: TOUR_START[deck][1] }
  out.push({ p: [cur.x, y, cur.z], label: `deck ${deck}: start` })
  const goTo = (x: number, z: number, label: string) => {
    const path = nav.path(deck, cur.x, cur.z, x, z, null) ?? [{ x, z }]
    path.forEach((c, i) => out.push({ p: [c.x, y, c.z], label: i === path.length - 1 ? label : `${label} (via)` }))
    cur = { x, z }
  }
  const sample = (p: Pavilion) => {
    let best = { x: p.x, z: p.z }
    let bd = Infinity
    for (let x = Math.floor(p.x - p.rx); x <= p.x + p.rx; x++)
      for (let z = Math.floor(p.z - p.rx); z <= p.z + p.rx; z++)
        if (inRoom(p, x + 0.5, z + 0.5, pavs) && insidePavilion(p, x + 0.5, z + 0.5, -1.2) && Math.hypot(x + 0.5 - p.x, z + 0.5 - p.z) < bd) {
          bd = Math.hypot(x + 0.5 - p.x, z + 0.5 - p.z)
          best = { x: x + 0.5, z: z + 0.5 }
        }
    return best
  }
  const mine = pavs.filter((p) => p.deck === deck && doorOf(p)).sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x))
  const visitedInner = new Set<string>()
  for (const p of mine) {
    const d = doorOf(p)!
    const L = Math.hypot(...d.out)
    const [ox, oz] = [d.out[0] / L, d.out[1] / L]
    goTo(d.x + ox * 1.6, d.z + oz * 1.6, `${p.id}: before the door`)
    if (p.role.locked) continue // a locked door: reached, not entered
    const inside = { x: d.x - ox * 2, z: d.z - oz * 2 }
    out.push({ p: [inside.x, y, inside.z], label: `${p.id}: inside` })
    cur = inside
    for (const q of overlapping(p, pavs)) {
      if (!innerDoor(p.id, q.id) || visitedInner.has(`${p.id}|${q.id}`)) continue
      visitedInner.add(`${p.id}|${q.id}`).add(`${q.id}|${p.id}`)
      const s = sample(q)
      goTo(s.x, s.z, `${q.id}: through the inner door from ${p.id}`)
      goTo(inside.x, inside.z, `${p.id}: back from ${q.id}`)
    }
    out.push({ p: [d.x + ox * 1.6, y, d.z + oz * 1.6], label: `${p.id}: out by the door` })
    cur = { x: d.x + ox * 1.6, z: d.z + oz * 1.6 }
  }
  return out
}

async function walk(boxes: readonly SectorBox[], route: readonly Waypoint[]) {
  const physics = await StationPhysics.create(boxes)
  const walker = new StationWalker(physics, boxes)
  walker.placeAt({ x: route[0].p[0], y: route[0].p[1], z: route[0].p[2] })
  const driver = new TourDriver(route, walker)
  let steps = 0
  while (!driver.done && !driver.stuck && steps < 60 * 1500) {
    const input = driver.step(DT)
    walker.step(DT, { forward: input.forward, right: input.right, jump: false })
    steps++
  }
  const r = { done: driver.done, stuckAt: driver.done ? null : driver.current?.label, reached: driver.reached.map((w) => w.label), fallThrough: walker.fallThroughSteps, simS: +(steps * DT).toFixed(1) }
  walker.dispose()
  physics.dispose()
  return r
}

/** The labels of every door stop the tour must reach on a deck. */
const doorStops = (deck: number) =>
  PAVILIONS.filter((p) => p.deck === deck && doorOf(p)).map((p) => (p.role.locked ? `${p.id}: before the door` : `${p.id}: inside`))

describe('check 3: the walk-through reaches every pavilion door and climbs every flight', () => {
  it('KNOWN POSITIVE: with the library’s street door removed, the deck 2 tour stops at the library', async () => {
    const boxes = buildSectorBoxes(N, { noDoor: ['lib'] })
    const r = await walk(boxes, deckTour(2, PAVILIONS, new NavGrid(boxes, SECTOR_VOLUMES)))
    console.info('[tour planted]', JSON.stringify({ done: r.done, stuckAt: r.stuckAt, reached: r.reached.length }))
    expect(r.done).toBe(false)
    expect(r.stuckAt).toBe('lib: inside')
  }, 120_000)

  for (const deck of [1, 2, 3]) {
    it(`deck ${deck}: every street door in and out, every inner door through and back; no fall-through`, async () => {
      const route = deckTour(deck, PAVILIONS, new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES))
      const r = await walk(SECTOR_BOXES, route)
      const inner = r.reached.filter((l) => l.includes('through the inner door') && !l.endsWith('(via)')).length
      const pairs = PAVILIONS.filter((p) => p.deck === deck).flatMap((p) => overlapping(p, PAVILIONS).filter((q) => p.index < q.index && innerDoor(p.id, q.id))).length
      console.info(`[tour] deck ${deck}:`, JSON.stringify({ done: r.done, stuckAt: r.stuckAt, waypoints: route.length, doors: doorStops(deck).length, innerDoors: `${inner}/${pairs}`, simS: r.simS }))
      expect(r.done, `stuck at ${r.stuckAt}`).toBe(true)
      for (const s of doorStops(deck)) expect(r.reached, s).toContain(s)
      expect(inner, 'inner doors walked').toBe(pairs)
      expect(r.fallThrough).toBe(0)
    }, 180_000)
  }

  it('the four flights: foot → top, east and west, decks 1→2 and 2→3', async () => {
    for (const c of CONNECTIONS) {
      const x = (c.x0 + c.x1) / 2
      const y = deckFloorY(c.deck)
      const r = await walk(SECTOR_BOXES, [
        { p: [x, y, c.z0 - 3], label: `${c.id}: foot` },
        { p: [x, y + 6, c.z1 + 1.2], label: `${c.id}: top` },
      ])
      expect(r.done, `${c.id} stuck at ${r.stuckAt}`).toBe(true)
      expect(r.fallThrough).toBe(0)
    }
  }, 120_000)
})

// ─── 4. Gate sightline ───────────────────────────────────────────────────────

describe('check 4: the main gate seen from the common floor (re-measured; the owner sets the threshold)', () => {
  const gate = SECTOR_GATES.find((g) => g.id === 'main-gate')!
  const common = SECTOR_VOLUMES.find((v) => v.id === 'common-floor')!
  it('KNOWN POSITIVE: an opaque wall across the funnel, 3 m north of the gate, cuts the figure by more than half', async () => {
    const wall: SectorBox = { kind: 'wall', center: [0, deckFloorY(1) + 2.8, gate.at[2] + 3], half: [8, 2.8, 0.15], collide: true, walkable: false }
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const built = sightline(physics, common, gate.at).fraction
    physics.dispose()
    const planted = await StationPhysics.create([...SECTOR_BOXES, wall])
    const r = sightline(planted, common, gate.at)
    console.info('[sightline planted]', JSON.stringify({ points: r.points, seeing: r.seeing, fraction: +r.fraction.toFixed(3), built: +built.toFixed(3) }))
    expect(r.fraction).toBeLessThan(built / 2)
    planted.dispose()
  })
  it('v3.2: the figure (v2 was 84.2 %)', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const r = sightline(physics, common, gate.at)
    console.info('[sightline v3.2]', JSON.stringify({ points: r.points, seeing: r.seeing, fraction: +r.fraction.toFixed(4), nearestM: r.nearestM }))
    expect(r.fraction).toBeGreaterThan(0)
    physics.dispose()
  })
})

// ─── 5. Start points ─────────────────────────────────────────────────────────

/** What is wrong with the three owner-named start points on the built layout (empty = all resolve). */
function startProblems(starts: Readonly<Record<string, StartPoint>>, nav: NavGrid): string[] {
  const out: string[] = []
  const vol = (s: StartPoint) => nav.volumeAt(Math.round(s.feet[1] / 6), s.feet[0], s.feet[2])
  const o = starts.Opening
  const m = matchEpisode(SLICE_EPISODES.find((e) => e.id === 'Opening')!, SECTOR_VOLUMES)
  if (!('volume' in m) || m.volume !== o.volume) out.push(`Opening: the matcher's volume is not ${o.volume}`)
  if (vol(o) !== o.volume) out.push(`Opening: feet in ${vol(o)}, not ${o.volume}`)
  if (Math.hypot(o.feet[0] - LAB_BED.x, o.feet[2] - LAB_BED.z) > 2.6) out.push('Opening: not beside the lab bed')
  const z = starts.Zoo
  if (Math.abs(z.feet[0]) >= ZOO_CORE.half || Math.abs(z.feet[2]) >= ZOO_CORE.half || z.feet[1] !== deckFloorY(1)) out.push('Zoo: not inside the glass walls')
  const c = starts.Concert
  if (c.feet[1] !== STAGE_Y || c.feet[0] < -6 || c.feet[0] > 10 || c.feet[2] < 13 || c.feet[2] > 19) out.push('Concert: not on the stage')
  for (const id of ['Zoo', 'Concert'] as const) if (vol(starts[id]) !== 'atrium-hall') out.push(`${id}: not in the atrium hall`)
  return out
}

describe('check 5: the owner-named start points still resolve on v3.2', () => {
  const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
  it('KNOWN POSITIVE: the Opening point moved to the v2 lab (x 36, z 42.7) is caught', () => {
    const planted = { ...EPISODE_START, Opening: { ...EPISODE_START.Opening, feet: [36, deckFloorY(2), 42.7] as [number, number, number] } }
    expect(startProblems(planted, nav).some((p) => p.startsWith('Opening'))).toBe(true)
  })
  it('Opening: beside the lab bed in room-ne-a; Zoo: inside the glass walls; Concert: on the stage', () => {
    const p = startProblems(EPISODE_START, nav)
    console.info('[starts]', JSON.stringify({ Opening: EPISODE_START.Opening.feet.map((n) => +n.toFixed(2)), bed: [+LAB_BED.x.toFixed(2), +LAB_BED.z.toFixed(2)], Zoo: EPISODE_START.Zoo.feet, Concert: EPISODE_START.Concert.feet }))
    expect(p).toEqual([])
  })
})

// ─── 6. Entries ──────────────────────────────────────────────────────────────

/**
 * Every pavilion's entries: its street door (the cell 1 m out of it) and each inner door (the cell 1 m into the
 * neighbour). Problems: a pavilion with none; an entry the nav grid cannot reach from the deck's landing; an
 * unlocked room none of whose cells the nav grid reaches.
 */
function entryProblems(pavs: readonly Pavilion[], boxes: readonly SectorBox[]): string[] {
  const nav = new NavGrid(boxes, SECTOR_VOLUMES)
  const out: string[] = []
  const reach = (deck: number, x: number, z: number) => {
    const g = nav.decks[deck]
    const c = nav.cellOf(g, x, z)
    if (!nav.passable(g, c, null)) return false
    const end = nav.path(deck, TOUR_START[deck][0], TOUR_START[deck][1], x, z, null)?.slice(-1)[0]
    return !!end && Math.hypot(end.x - x, end.z - z) < 0.01
  }
  for (const p of pavs) {
    const entries: { x: number; z: number; via: string }[] = []
    const d = doorOf(p)
    if (d) {
      const L = Math.hypot(...d.out)
      entries.push({ x: d.x + (d.out[0] / L) * 1.0, z: d.z + (d.out[1] / L) * 1.0, via: 'street door' })
    }
    for (const q of overlapping(p, pavs)) {
      if (!innerDoor(p.id, q.id)) continue
      const owner = ownsShared(p, q) ? p : q
      const dp = innerDoorOf(owner, owner === p ? q : p)
      const L = Math.hypot(dp.x - p.x, dp.z - p.z)
      entries.push({ x: dp.x + ((dp.x - p.x) / L) * 1.0, z: dp.z + ((dp.z - p.z) / L) * 1.0, via: `inner door from ${q.id}` })
    }
    if (entries.length === 0) {
      out.push(`${p.id}: no entry`)
      continue
    }
    // An inner door's front lies in the host: reachable when the host is (checked as its own pavilion).
    if (!entries.some((e) => reach(p.deck, e.x, e.z))) out.push(`${p.id}: no entry reachable on the nav grid`)
    if (p.role.locked) continue
    let roomReached = false
    for (let x = Math.floor(p.x - p.rx); x <= p.x + p.rx && !roomReached; x++)
      for (let z = Math.floor(p.z - p.rx); z <= p.z + p.rx && !roomReached; z++)
        if (inRoom(p, x + 0.5, z + 0.5, pavs) && reach(p.deck, x + 0.5, z + 0.5)) roomReached = true
    if (!roomReached) out.push(`${p.id}: room not reachable through its entries`)
  }
  return out
}

describe('check 6: every pavilion has an entry, reachable on the nav grid (owner walk-through 2026-12-03)', () => {
  it('KNOWN POSITIVE: office 3 as first built (9271900: "locked" = no door) → no entry', () => {
    const asFirstBuilt = PAVILIONS.map((p) => (p.id === 'off3' ? { ...p, role: { ...p.role, door: 'none' as const, locked: false } } : p))
    const problems = entryProblems(asFirstBuilt, buildSectorBoxes(N, { noDoor: ['off3'] }))
    console.info('[entries planted, as first built]', problems)
    expect(problems).toEqual(['off3: no entry'])
  })
  it('KNOWN POSITIVE: the gift shop’s door taken out of the walls → its room is unreachable', () => {
    const problems = entryProblems(PAVILIONS, buildSectorBoxes(N, { noDoor: ['gift'] }))
    console.info('[entries planted, gift door]', problems)
    expect(problems).toContain('gift: room not reachable through its entries')
  })
  it('v3.2: all 40 pavilions have an entry the nav grid reaches; every unlocked room is reached (office 3: its locked door)', () => {
    const problems = entryProblems(PAVILIONS, SECTOR_BOXES)
    console.info('[entries]', PAVILIONS.length, 'pavilions,', problems.length ? problems : 'no problems')
    expect(problems).toEqual([])
    // Locked means a door that is shut, not a wall: the office's room stays out of reach.
    const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
    const off3 = PAVILIONS.find((p) => p.id === 'off3')!
    const end = nav.path(2, TOUR_START[2][0], TOUR_START[2][1], off3.x, off3.z, null)?.slice(-1)[0]
    expect(!!end && Math.hypot(end.x - off3.x, end.z - off3.z) < 0.01).toBe(false)
  })
})

// ─── Nameplates ──────────────────────────────────────────────────────────────

/** Plates that are wrong: missing, wrong text, off their door, or standing inside a pavilion they do not belong to. */
function plateProblems(plates: readonly Nameplate[]): string[] {
  const out: string[] = []
  for (const p of PAVILIONS) {
    const n = plates.filter((k) => k.id === p.id)
    if (signOf(p.id) === null) {
      if (n.length) out.push(`${p.id}: unsigned but has a plate`)
      continue
    }
    if (n.length !== 1) {
      out.push(`${p.id}: ${n.length} plates`)
      continue
    }
    const k = n[0]
    if (k.text !== signOf(p.id)) out.push(`${p.id}: text`)
    const d = doorOf(p)
    if (k.by === 'street' && d && Math.hypot(k.x - d.x, k.z - d.z) > d.width / 2 + 1.5) out.push(`${p.id}: off its door`)
    const host = k.by === 'inner' ? overlapping(p, PAVILIONS).find((q) => innerDoor(p.id, q.id)) : undefined
    for (const q of PAVILIONS) if (q.deck === p.deck && q !== host && insidePavilion(q, k.x, k.z, 0.3)) out.push(`${p.id}: plate inside ${q.id}`)
  }
  return out
}

describe('nameplates: one per signed pavilion, by its door, with its sign', () => {
  it('KNOWN POSITIVE: the library’s plate moved to the middle of the room is caught', () => {
    const lib = PAVILIONS.find((p) => p.id === 'lib')!
    const planted = nameplates().map((k) => (k.id === 'lib' ? { ...k, x: lib.x, z: lib.z } : k))
    expect(plateProblems(planted)).toEqual(expect.arrayContaining(['lib: off its door']))
  })
  it('35 plates (40 pavilions less 5 unsigned); satellites by their inner door, office 3 by its locked door', () => {
    const plates = nameplates()
    console.info('[nameplates]', plates.length, 'plates;', plates.filter((k) => k.by === 'inner').map((k) => k.id).join(', '), 'by inner doors')
    expect(plateProblems(plates)).toEqual([])
    expect(plates).toHaveLength(35)
    expect(plates.find((k) => k.id === 'mini')).toMatchObject({ by: 'street', text: 'MINIBAR' }) // O61: its own street door
    expect(plates.find((k) => k.id === 'off3')).toMatchObject({ locked: true, by: 'street', text: 'OFFICE 3' })
    expect(plates.find((k) => k.id === 'his')).toMatchObject({ text: '201' })
  })
  it('KNOWN POSITIVE: a plate on an unsigned pavilion (the body-apparatus room) is caught', () => {
    const lab = nameplates().find((k) => k.id === 'lab')!
    expect(plateProblems([...nameplates(), { ...lab, id: 'app' }])).toContain('app: unsigned but has a plate')
  })
})

describe('signs: no prototype descriptions on a door (owner O20, 2026-12-04)', () => {
  it('KNOWN POSITIVE: the generator labels read as prototype notes', () => {
    const flagged = N.filter((r) => prototypeSignProblems(r[6]).length).map((r) => r[0])
    for (const id of ['lab', 'arch', 'off', 'off3', 'obs3', 'rec']) expect(flagged).toContain(id)
  })
  it('every pavilion has a sign entry, and no sign reads like a prototype note', () => {
    expect(Object.keys(SIGNS).sort()).toEqual(N.map((r) => r[0]).sort())
    const bad = Object.entries(SIGNS).flatMap(([id, t]) => (t === null ? [] : prototypeSignProblems(t).map((e) => `${id}: ${e}`)))
    expect(bad).toEqual([])
  })
  it('the sleeping rooms are numbered 201-208 along the west street from the north', () => {
    const rooms = ['his', 'lodnw', 'lodw1', 'lodw2', 'lodw3', 'lodsw1', 'lodsw2', 'lodsw3']
    expect(rooms.map((id) => SIGNS[id])).toEqual(['201', '202', '203', '204', '205', '206', '207', '208'])
  })
})

// ─── Deck 1 orders, owner playthrough 2026-12-05 (O61, O64, O65) ─────────────

/**
 * What is wrong with deck 1 against the owner's orders: O64 the arcade gone; O61 the minibar out of the reception,
 * on its own street door, to the right on entering the reception from the hall (west of the gate lane) beside the gift
 * shop, public; O65 the cinema in the arcade's corner (near the south AND the east window walls), larger than r 9.
 */
function deck1OrderProblems(pavs: readonly Pavilion[]): string[] {
  const out: string[] = []
  const get = (id: string) => pavs.find((p) => p.id === id)
  if (get('arc')) out.push('O64: the arcade is still there')
  const mini = get('mini')!
  const rec = get('rec')!
  const gift = get('gift')!
  const md = doorOf(mini)
  const gd = doorOf(gift)!
  if (!md) out.push('O61: the minibar has no street door')
  if (overlapping(mini, pavs).some((q) => q.id === 'rec' || q.id === 'seat')) out.push('O61: the minibar is still in the reception cluster')
  if (!(mini.x < -6)) out.push('O61: the minibar is not to the right on entering the reception (west of the gate lane)')
  if (md && Math.hypot(md.x - gd.x, md.z - gd.z) > 14) out.push('O61: the minibar is not beside the gift shop')
  if (mini.role.access !== 'public') out.push('O61: the minibar is not public')
  if (insidePavilion(rec, mini.x, mini.z)) out.push('O61: the minibar stands in the reception')
  const cine = get('cine')!
  // Its wall comes within 8 m of the hull's glass on at least two facets, and it stands south-east of the axis. (Square
  // hull: within 8 m of the corridor's line |x|, |z| = 71 on the south and on the east; Q126's one 72 m drum is round,
  // so the "corner" is the run of facets round the south-east bearing.)
  const A = hullApothem(1)
  let near = 0
  for (let k = 0; k < 16; k++) {
    const b = (k * Math.PI) / 8
    let m = -Infinity
    for (let i = 0; i < 360; i++) {
      const t = (i / 360) * 2 * Math.PI
      const c = Math.cos(cine.rot)
      const sn = Math.sin(cine.rot)
      const u = cine.rx * Math.cos(t)
      const v = cine.rz * Math.sin(t)
      m = Math.max(m, (cine.x + u * c - v * sn) * Math.sin(b) + (cine.z + u * sn + v * c) * Math.cos(b))
    }
    if (m > A - 8) near++
  }
  if (!(near >= 2 && cine.x > 0 && cine.z < 0)) out.push('O65: the cinema is not in the south-east corner (two window walls)')
  if (!(cine.r > 9)) out.push('O65: the cinema is not larger than before (r 9)')
  return out
}

describe('deck 1 orders (owner playthrough 2026-12-05): minibar out (O61), arcade removed (O64), cinema to the corner (O65)', () => {
  it('KNOWN POSITIVE: deck 1 as it stood on main (8ff2985) fails all three', () => {
    const cine = PAVILIONS.find((p) => p.id === 'cine')!
    const before = PAVILIONS.map((p) => {
      if (p.id === 'mini') return { ...p, x: 12, z: -55, r: 5, rx: 5 * Math.sqrt(1.45), rz: 5 / Math.sqrt(1.45), rot: ((Math.atan2(-55, 12) * 180) / Math.PI + 90) * (Math.PI / 180), role: { ...p.role, door: 'none' as const } }
      if (p.id === 'cine') return { ...p, x: 32, z: -24, r: 9, rx: 9 * Math.sqrt(1.45), rz: 9 / Math.sqrt(1.45), rot: ((Math.atan2(-24, 32) * 180) / Math.PI + 90) * (Math.PI / 180) }
      return p
    })
    const arcade = { ...cine, id: 'arc', index: 99, x: 56, z: -52, r: 8 }
    const problems = deck1OrderProblems([...before, arcade])
    console.info('[deck 1 orders planted]', problems)
    for (const o of ['O64', 'O61: the minibar has no street door', 'O61: the minibar is still in the reception cluster', 'O61: the minibar is not to the right', 'O65: the cinema is not in the south-east', 'O65: the cinema is not larger']) expect(problems.some((q) => q.startsWith(o)), o).toBe(true)
  })
  it('as built: no problems; the minibar beside the gift shop, the cinema r 12 in the corner', () => {
    const problems = deck1OrderProblems(PAVILIONS)
    const m = PAVILIONS.find((p) => p.id === 'mini')!
    const c = PAVILIONS.find((p) => p.id === 'cine')!
    console.info('[deck 1 orders]', JSON.stringify({ mini: [m.x, m.z, m.r], miniDoor: doorOf(m), cine: [c.x, c.z, c.r, +(Math.PI * c.r * c.r).toFixed(0)] }))
    expect(problems).toEqual([])
  })
})

// ─── Deck 1 orders, owner playthrough 2026-12-05 round 2 (O81, O82) ─────────

/**
 * What is wrong against the round 2 layout orders: O81 the bar lounge joins the cinema as one cluster (they overlap and
 * an inner door joins them); O82 (Q37 settled) the plaza café leaves deck 1 and is a smaller canteen on deck 2.
 */
function round2LayoutProblems(pavs: readonly Pavilion[]): string[] {
  const out: string[] = []
  const get = (id: string) => pavs.find((p) => p.id === id)!
  const bar = get('bar')
  const cine = get('cine')
  if (!overlapping(bar, pavs).some((q) => q.id === 'cine')) out.push('O81: the bar does not share a wall with the cinema')
  if (!innerDoor('bar', 'cine')) out.push('O81: no inner door between the bar and the cinema')
  if (overlapping(bar, pavs).some((q) => q.id !== 'cine')) out.push('O81: the bar overlaps another pavilion')
  if (!doorOf(bar) || !doorOf(cine)) out.push('O81: the bar or the cinema lost its street door')
  const cafe = get('cafe')
  if (cafe.deck === 1) out.push('O82: the café is still on deck 1')
  if (cafe.deck !== 2) out.push('O82: the canteen is not on deck 2')
  if (!(cafe.r < 9)) out.push('O82: the canteen is not smaller than the café (r 9)')
  if (overlapping(cafe, pavs).length) out.push('O82: the canteen overlaps another pavilion')
  if (signOf('cafe') !== 'CANTEEN') out.push('O82: the sign does not read CANTEEN')
  return out
}

describe('deck 1 orders, round 2 (owner playthrough 2026-12-05): bar joins the cinema (O81), café to deck 2 as a canteen (O82)', () => {
  it('KNOWN POSITIVE: deck 1 as it stood on main (98d7701) fails both', () => {
    const before = PAVILIONS.map((p) => {
      if (p.id === 'bar') return pavilionOf(['bar', 1, 38, -10, 7, 'clear', 'BAR'], p.index)
      if (p.id === 'cafe') return pavilionOf(['cafe', 1, 56, 30, 9, 'clear', 'CAFÉ'], p.index)
      return p
    })
    const problems = round2LayoutProblems(before)
    console.info('[round 2 layout planted]', problems)
    for (const o of ['O81: the bar does not share a wall', 'O82: the café is still on deck 1', 'O82: the canteen is not smaller']) expect(problems.some((q) => q.startsWith(o)), o).toBe(true)
  })
  it('as built: no problems; legal on the generator’s loop', () => {
    const problems = round2LayoutProblems(PAVILIONS)
    const b = PAVILIONS.find((p) => p.id === 'bar')!
    const c = PAVILIONS.find((p) => p.id === 'cafe')!
    console.info('[round 2 layout]', JSON.stringify({ bar: [b.x, b.z, b.r], canteen: [c.deck, c.x, c.z, c.r, +(Math.PI * c.r * c.r).toFixed(0)] }))
    expect(problems).toEqual([])
    expect(generatorViolations([b, c])).toEqual([])
  })
})

// The pavilion list itself stays the generator's (a port, not a re-derivation).
describe('the port: pavilions are the generator’s N', () => {
  it('40 pavilions, ids and positions as in layout-v3.py (owner orders O61, O64, O65 applied there too; O81, O82 here only)', () => {
    expect(PAVILIONS).toHaveLength(40)
    expect(pavilionsFrom().map((p) => [p.id, p.deck, p.x, p.z, p.r])).toEqual(N.map((r) => [r[0], r[1], r[2], r[3], r[4]]))
  })
})
