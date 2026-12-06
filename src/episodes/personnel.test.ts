import { Scene, Texture } from 'three'
import { describe, expect, it } from 'vitest'
import { StationClock } from './stationClock'
import { PATROLS, PERSONNEL_IDS, SHIFTS, placements, shiftAt, type Phase } from './personnel'
import { paint } from '@/render/palette'
import { NavGrid } from '@/station/npc/navGrid'
import { closePropCells, mountStationProps } from '@/station/stationProps'
import { SECTOR_BOXES, deckAt } from '@/station/sectorLayout'
import { SECTOR_VOLUMES } from '@/station/venues'
import { DRESSINGS, LAB_BED, STAFF_SEATS, STAGE_PLINTH, STAGE_Y } from '@/station/venueDressings'
import { TALK_REACH_M } from './interact'
import { EPISODE_START } from './episodeStart'
import { PAVILIONS, toWorld } from '@/station/pavilions'

describe('StationClock', () => {
  it('runs, meditation skips an hour, sleep goes to the next morning', () => {
    const c = new StationClock()
    expect(c.label()).toBe('Day 1 07:00')
    c.tick(90)
    expect(c.label()).toBe('Day 1 08:30')
    c.skip()
    expect(c.label()).toBe('Day 1 09:30')
    c.toNextMorning()
    expect(c.label()).toBe('Day 2 07:00')
    c.skip(23 * 60)
    expect(c.label()).toBe('Day 3 06:00')
  })
})

describe('guard shifts', () => {
  it('early 06–14, late 14–22, night 22–06 across midnight', () => {
    expect(shiftAt(6 * 60).id).toBe('early')
    expect(shiftAt(13 * 60 + 59).id).toBe('early')
    expect(shiftAt(14 * 60).id).toBe('late')
    expect(shiftAt(23 * 60).id).toBe('night')
    expect(shiftAt(3 * 60).id).toBe('night')
    expect(new Set(SHIFTS.flatMap((s) => s.guards)).size).toBe(6)
  })
})

describe('personnel spots and rounds stand on open nav cells inside their volumes', () => {
  const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
  const open = (p: [number, number, number]) => {
    const d = deckAt(p[1])
    const g = nav.decks[d]
    return g.open[nav.cellOf(g, p[0], p[2])] === 1
  }
  it('KNOWN POSITIVE: a point on the lab pavilion’s outer glass is not open', () => {
    const lab = PAVILIONS.find((p) => p.id === 'lab')!
    const [x, z] = toWorld(lab, 0, -lab.rz)
    expect(open([x, 12, z])).toBe(false)
  })
  it('every phase places all four, each spot open and in its volume; every round and patrol stop open', () => {
    for (const phase of ['Opening', 'Roam', 'Zoo', 'Reception', 'Concert'] as Phase[]) {
      const pl = placements(phase)
      expect(Object.keys(pl).sort()).toEqual([...PERSONNEL_IDS].sort())
      for (const [id, p] of Object.entries(pl)) {
        expect(open(p.at), `${phase} ${id} open`).toBe(true)
        expect(nav.volumeAt(deckAt(p.at[1]), p.at[0], p.at[2]), `${phase} ${id} volume`).toBe(p.volume)
        for (const s of p.round ?? []) if ('at' in s && s.at) expect(open(s.at), `${phase} ${id} round`).toBe(true)
      }
    }
    for (const r of PATROLS) for (const s of r) if ('at' in s && s.at) expect(open(s.at)).toBe(true)
  })
  it('the Opening has the Doctor and the historian in the lab; the technician is on her maintenance round (O42, Q25)', () => {
    // Owner 2026-12-05 (O42) supersedes 2026-12-02's "may or may not be": she is not in the lab at the start, whatever
    // the roll. KNOWN POSITIVE: the old coin toss put her at the lab cabinet for any draw under 0.5.
    const rnd = Math.random
    try {
      for (const draw of [0, 0.1, 0.49, 0.5, 0.9]) {
        Math.random = () => draw
        const o = placements('Opening')
        expect(o.technician.volume, `draw ${draw}`).not.toBe('room-ne-a')
        expect(o.technician.round, `draw ${draw}`).toBeDefined()
        expect([o.director.volume, o.historian.volume]).toEqual(['room-ne-a', 'room-ne-a'])
      }
    } finally {
      Math.random = rnd
    }
  })
})

describe('personnel with the furniture on the grid (the historian lost in the lab bay, 2026-12-02)', () => {
  const PHASE_DRESSINGS: Record<Phase, string[]> = { Opening: ['lab'], Roam: ['lab', 'street'], Zoo: ['lab', 'zoo'], Reception: ['lab', 'reception'], Concert: ['lab', 'concert'] }
  const blockAll = (nav: NavGrid, ids: string[]) =>
    ids.forEach((id) =>
      nav.setBlocks(
        `dressing:${id}`,
        DRESSINGS[id].boxes.filter((b) => b.collide).map((b) => ({ deck: deckAt(b.center[1] - b.half[1]), rect: { x0: b.center[0] - b.half[0], x1: b.center[0] + b.half[0], z0: b.center[2] - b.half[2], z1: b.center[2] + b.half[2] } })),
      ),
    )
  it('scene pass: at the Concert the fourth assistant is placed on the stage within talk reach of the plinth; nobody else stays', () => {
    const c = placements('Concert')
    expect(c.pr.stay).toBe(true)
    expect(c.pr.at[1]).toBe(STAGE_Y)
    expect(Math.hypot(c.pr.at[0] - STAGE_PLINTH.x, c.pr.at[2] - STAGE_PLINTH.z)).toBeLessThan(TALK_REACH_M)
    // in reach from where he stands when the Concert starts (the first pane run had him at 2.56 m: out of reach)
    const [sx, , sz] = EPISODE_START.Concert.feet
    expect(Math.hypot(c.pr.at[0] - sx, c.pr.at[2] - sz)).toBeLessThan(TALK_REACH_M - 0.5)
    expect(c.director).toMatchObject({ seated: true, at: STAFF_SEATS[1] })
    for (const phase of Object.keys(PHASE_DRESSINGS) as Phase[])
      for (const [id, p] of Object.entries(placements(phase))) if (p.stay) expect(`${phase} ${id}`).toBe('Concert pr')
  })
  it('every phase spot stays open with that phase’s furniture blocked', () => {
    for (const phase of Object.keys(PHASE_DRESSINGS) as Phase[]) {
      const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
      blockAll(nav, PHASE_DRESSINGS[phase])
      for (const [id, p] of Object.entries(placements(phase))) {
        if (p.stay) continue // placed, never walked (below)
        const g = nav.decks[deckAt(p.at[1])]
        expect(g.open[nav.cellOf(g, p.at[0], p.at[2])], `${phase} ${id}`).toBe(1)
      }
    }
  })
  it('every phase spot and patrol stop stays open with the station props’ cells closed', () => {
    const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
    closePropCells(nav, mountStationProps(new Scene(), { setGroup: () => {}, commit: () => {} }, new Texture()))
    const isOpen = (p: readonly number[]) => {
      const g = nav.decks[deckAt(p[1]!)]!
      return g.open[nav.cellOf(g, p[0]!, p[2]!)] === 1
    }
    for (const phase of Object.keys(PHASE_DRESSINGS) as Phase[])
      for (const [id, p] of Object.entries(placements(phase))) if (!p.stay) expect(isOpen(p.at), `${phase} ${id}`).toBe(true)
    for (const stop of PATROLS.flat()) if ('at' in stop && stop.at) expect(isOpen(stop.at), `patrol ${stop.at}`).toBe(true)
  })
  // The known positive (the route clipped the curtain across the bay unless the lab was blocked) held until the Opening
  // pass drew the curtain back to the bay's side (S-A, 2026-12-04): the same route now keeps clear of it unblocked too.
  it('from the bed bay to the archive, the route keeps clear of the drawn curtain, blocked or not', () => {
    const curtain = DRESSINGS.lab.boxes.find((b) => b.color === paint('lab.curtain'))!
    const near = (nav: NavGrid) => {
      // From the front of the bed bay toward the street door.
      const S = { x: LAB_BED.x + 1, z: LAB_BED.z - 1.5 }
      const pts = [S, ...nav.path(2, S.x, S.z, 32, -32, null)!]
      let worst = Infinity
      for (let i = 1; i < pts.length; i++)
        for (let k = 0; k <= 200; k++) {
          const x = pts[i - 1].x + ((pts[i].x - pts[i - 1].x) * k) / 200
          const z = pts[i - 1].z + ((pts[i].z - pts[i - 1].z) * k) / 200
          const dx = Math.max(0, Math.abs(x - curtain.center[0]) - curtain.half[0])
          const dz = Math.max(0, Math.abs(z - curtain.center[2]) - curtain.half[2])
          worst = Math.min(worst, Math.hypot(dx, dz))
        }
      return worst
    }
    expect(near(new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES))).toBeGreaterThanOrEqual(0.4)
    const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
    blockAll(nav, ['lab'])
    expect(near(nav)).toBeGreaterThanOrEqual(0.4)
  })
})

describe('staff hours: he is the only permanent inhabitant (owner 2026-12-02)', () => {
  it('on duty 07:00–19:00, off at night and across midnight', async () => {
    const { staffOnDuty } = await import('./personnel')
    expect(staffOnDuty(6 * 60 + 59)).toBe(false)
    expect(staffOnDuty(7 * 60)).toBe(true)
    expect(staffOnDuty(18 * 60 + 59)).toBe(true)
    expect(staffOnDuty(19 * 60)).toBe(false)
    expect(staffOnDuty(2 * 1440 + 3 * 60)).toBe(false)
  })
})

describe('overnight duty and rotations (owner 2026-12-02)', () => {
  const at = (day: number, h: number, m = 0) => (day - 1) * 1440 + h * 60 + m
  it('one of the personnel stays each night: the Doctor first, then the assistants in turn, skipping the third', async () => {
    const { staffPresent, overnight, PERSONNEL_IDS } = await import('./personnel')
    expect([1, 2, 3, 4, 5].map(overnight)).toEqual(['director', 'technician', 'historian', 'pr', 'director'])
    for (const id of PERSONNEL_IDS) expect(staffPresent(id, at(1, 12))).toBe(true)
    const night1 = PERSONNEL_IDS.filter((id) => staffPresent(id, at(1, 23)))
    const lateNight1 = PERSONNEL_IDS.filter((id) => staffPresent(id, at(2, 3)))
    expect(night1).toEqual(['director'])
    expect(lateNight1).toEqual(['director']) // 03:00 on day 2 is still night 1
    expect(PERSONNEL_IDS.filter((id) => staffPresent(id, at(2, 20)))).toEqual(['technician'])
  })
  it('baristas: day and night shifts, nobody works two in a row', async () => {
    const { baristaOn } = await import('./personnel')
    const seq = [at(1, 12), at(1, 23), at(2, 12), at(2, 23), at(3, 12), at(3, 23)].map(baristaOn)
    expect(seq).toEqual(['Barista 1', 'Barista 2', 'Barista 3', 'Barista 1', 'Barista 2', 'Barista 3'])
    for (let i = 1; i < seq.length; i++) expect(seq[i]).not.toBe(seq[i - 1])
    expect(baristaOn(at(2, 3))).toBe('Barista 2') // still night 1
  })
  it('guard pairs rotate through the shifts day by day, so nights move between pairs', async () => {
    const { guardsOn } = await import('./personnel')
    expect(guardsOn(at(1, 23)).guards).toEqual(['Guard E', 'Guard F'])
    expect(guardsOn(at(2, 3)).guards).toEqual(['Guard E', 'Guard F']) // the same night
    expect(guardsOn(at(2, 23)).guards).toEqual(['Guard A', 'Guard B'])
    expect(guardsOn(at(3, 23)).guards).toEqual(['Guard C', 'Guard D'])
    expect(guardsOn(at(2, 8)).id).toBe('early')
  })
  it('the café spot (his café, the minibar since O75/O76) stands on an open cell of the minibar', async () => {
    const { CAFE_SPOT } = await import('./personnel')
    const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
    const g = nav.decks[1]
    expect(g.open[nav.cellOf(g, CAFE_SPOT.at[0], CAFE_SPOT.at[2])]).toBe(1)
    expect(nav.volumeAt(1, CAFE_SPOT.at[0], CAFE_SPOT.at[2])).toBe('minibar')
  })
})
