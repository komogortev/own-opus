/**
 * The crew (owner orders O73 O76 O78, playthrough 2026-12-05; ledger Q39 `[assumed]`): the receptionist at the greeter's
 * desk outside the reception's main door, the mechanic in the workshop, the gift shop clerk; and the barista at his café
 * (the minibar). Posts come from pavilion ids, never fixed coordinates. Each post must be reachable by a resident body
 * from the lift on deck 1 with the station props and the rooms' furniture closed on the NPC grid.
 */
import { Scene, Texture } from 'three'
import { describe, expect, it } from 'vitest'
import { castEntry, NAMED_CAST } from '@/characters/cast'
import { generateCharacter } from '@/characters/generate'
import { tagLabel } from '@/characters/NameTags'
import { BARKS, LEAVE_LINES } from '@/narrative/content/staffLines'
import { MotifRegistry } from '@/narrative/motifs'
import { createState } from '@/narrative/store'
import { NavGrid } from '@/station/npc/navGrid'
import { ARCHETYPES } from '@/station/npc/archetypes'
import { GREETER, GREETER_DESK_PLACEMENT } from '@/station/greeter'
import { LIFT_FRONT } from '@/station/Lift'
import { MAIN_DOOR_W, PAVILIONS, doorOf, inRoom, insidePavilion, toLocal } from '@/station/pavilions'
import { mountRooms, wornObstacles } from '@/station/rooms/mount'
import { ROOM_DEFS, ROOM_SPECS } from '@/station/rooms/catalog'
import { DECK1_SPOTS, MINI_COUNTER_GAP } from '@/station/rooms/deck1'
import { solveRoom } from '@/station/rooms/solve'
import { STATION_PROP_PLACEMENTS, closePropCells, mountStationProps } from '@/station/stationProps'
import { SECTOR_BOXES, deckFloorY } from '@/station/sectorLayout'
import { SECTOR_VOLUMES } from '@/station/venues'
import { CAFE_SPOT, CREW, CREW_IDS, crewPresent, pavilionPost, postAccess, STAFF_HOURS } from './personnel'
import { barkSpeaker, PhaseTalk } from './phaseTalk'

const pav = (id: string) => PAVILIONS.find((p) => p.id === id)!
const Y1 = deckFloorY(1)
const port = { setGroup: () => {}, commit: () => {} }

describe('crew posts (by pavilion)', () => {
  it('the clerk in the gift shop, the barista in the minibar (the mechanic is in the underdeck since O98: `underdeck.test.ts`)', () => {
    const where = { clerk: 'gift' } as const
    for (const [id, room] of Object.entries(where)) {
      const p = CREW[id as keyof typeof where].post()
      expect(inRoom(pav(room), p.at[0], p.at[2]), id).toBe(true)
      expect(p.volume, id).toBe(pav(room).role.volume)
      expect(p.at[1]).toBe(Y1)
    }
    expect(inRoom(pav('mini'), CAFE_SPOT.at[0], CAFE_SPOT.at[2])).toBe(true)
    expect(CAFE_SPOT.volume).toBe('minibar')
    // Known positive of the room check: the old provisional café spot (12, -40) is in no pavilion of deck 1.
    expect(PAVILIONS.filter((p) => p.deck === 1).some((p) => inRoom(p, 12, -40))).toBe(false)
    expect(() => pavilionPost('nope')).toThrow(/nope/)
  })

  it('the greeter desk (O73): on the common floor outside the reception door, beside the passage, clear of every pavilion and the guard post', () => {
    const rec = doorOf(pav('rec'))!
    const { desk, stand } = GREETER
    expect(GREETER_DESK_PLACEMENT.at).toEqual([desk.x, Y1, desk.z])
    expect(STATION_PROP_PLACEMENTS).toContain(GREETER_DESK_PLACEMENT)
    for (const p of PAVILIONS.filter((q) => q.deck === 1)) {
      expect(insidePavilion(p, desk.x, desk.z, 1.0), `desk in ${p.id}`).toBe(false)
      expect(insidePavilion(p, stand.x, stand.z, 0.5), `receptionist in ${p.id}`).toBe(false)
    }
    // Out of the passage: the main door's width plus 1.5 m each side stays free.
    expect(Math.abs(desk.x - rec.x) - 0.7).toBeGreaterThan(MAIN_DOOR_W / 2 + 1.5)
    const post = STATION_PROP_PLACEMENTS.find((p) => p.id === 'prop:guard-post')!
    expect(Math.hypot(desk.x - post.at[0], desk.z - post.at[2])).toBeGreaterThan(4)
    // She stands behind it (0.85 m), facing the passage.
    expect(Math.hypot(stand.x - desk.x, stand.z - desk.z)).toBeCloseTo(0.85, 5)
    expect(Math.abs(GREETER.face[0] - rec.x)).toBeLessThan(Math.abs(stand.x - rec.x))
    const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
    expect(nav.volumeAt(1, stand.x, stand.z)).toBe('common-floor')
  })

  it('KNOWN POSITIVE: the desk closes its cells on the grid; every post is reached from the lift on deck 1 with props and rooms closed', () => {
    const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
    const g = nav.decks[1]
    const deskCell = nav.cellOf(g, GREETER.desk.x, GREETER.desk.z)
    expect(g.open[deskCell]).toBe(1) // before: open floor
    closePropCells(nav, mountStationProps(new Scene(), port, new Texture()))
    closePropCells(nav, mountRooms(new Scene(), port, new Texture(), 'base').world, 'rooms')
    expect(g.open[deskCell]).toBe(0) // the desk is solid for the crowd
    // Deck 1 posts; the mechanic's (deck 0, O98) is reached from the lift's deck 0 side in `underdeck.test.ts`.
    const posts = { ...Object.fromEntries(CREW_IDS.filter((id) => id !== 'mechanic').map((id) => [id, CREW[id].post()])), barista: CAFE_SPOT }
    // The pane (2026-12-05): the barista stood `lost` at the minibar post, "no portal path minibar → minibar within
    // access": a resident's access lacks the minibar. The shifts give each body its post's volume (`postAccess`).
    expect(ARCHETYPES.resident.access).not.toContain('minibar')
    for (const [id, p] of Object.entries(posts)) {
      const allowed = nav.mask(postAccess(p))
      const c = nav.nearest(g, p.at[0], p.at[2], allowed, 2)
      expect(c, `${id}: no open cell within 2 m of the post`).toBeGreaterThanOrEqual(0)
      const at = nav.centre(g, c)
      expect(nav.volumeAt(1, at.x, at.z), `${id}: the nearest open cell is outside the post's volume`).toBe(p.volume)
      const path = nav.path(1, LIFT_FRONT.x, LIFT_FRONT.z, at.x, at.z, allowed)
      expect(path, `${id}: no path from the lift`).not.toBeNull()
    }
  })
})

describe('crew cast (Q39)', () => {
  it('each has a seed of its own; the name follows the sex the seed draws; the receptionist is a woman (O73: "she")', () => {
    const seeds = Object.values(NAMED_CAST).map((e) => e.seed)
    expect(new Set(seeds).size).toBe(seeds.length)
    for (const id of CREW_IDS) {
      const e = castEntry(id)
      const sex = generateCharacter({ ...e, params: { clothing: e.params!.clothing } }).sex
      expect(e.params!.sex, id).toBe(sex)
      expect(e.name, id).toBe(e.names![sex === 'female' ? 0 : 1])
      expect(tagLabel({ cast: e })).toBe(e.name)
      expect(e.params!.clothing).toBe(id)
    }
    expect(NAMED_CAST.receptionist.params!.sex).toBe('female')
    expect(barkSpeaker('receptionist')).toBe('Receptionist')
    expect(barkSpeaker('mechanic')).toBe('Mechanic')
    expect(barkSpeaker('clerk')).toBe('Shop clerk')
  })

  it('hours: the receptionist and the clerk come by day; the mechanic lives in the workshop (O78)', () => {
    const night = STAFF_HOURS.to + 60
    expect(crewPresent('receptionist', 9 * 60)).toBe(true)
    expect(crewPresent('receptionist', night)).toBe(false)
    expect(crewPresent('clerk', night)).toBe(false)
    expect(crewPresent('mechanic', night)).toBe(true)
  })
})

describe('crew talk (E): marked until they have spoken, then hearsay', () => {
  const setup = () => {
    const barks: [string, string][] = []
    const roles: Record<string, 'receptionist' | 'mechanic' | 'clerk' | 'barista'> = { rc: 'receptionist', me: 'mechanic', cl: 'clerk', ba: 'barista' }
    const t = 0
    const talk = new PhaseTalk({
      present: () => {}, bark: (s, x) => void barks.push([s, x]), staff: () => new Map(),
      roleOf: (id) => roles[id] ?? null, visitors: () => [], state: () => createState({ mode: 'normal', substrate: 'clone' }), motifs: new MotifRegistry(), showStance: () => false, now: () => t,
      rnd: () => 0,
    })
    talk.begin('Roam')
    return { talk, barks }
  }

  it('the receptionist: her first word to him is that he cannot leave; after it, hearsay; the barista is unmarked as before', () => {
    const { talk, barks } = setup()
    expect(talk.hasDialog('rc')).toBe(true)
    expect(talk.canChat('rc')).toBe(true)
    expect(talk.hasDialog('ba')).toBe(false) // known negative: a role with no first line is not marked
    expect(talk.approach('rc')).toBe(true)
    expect(barks[0]).toEqual(['Receptionist', LEAVE_LINES[0]])
    expect(talk.hasDialog('rc')).toBe(false)
    expect(talk.approach('rc')).toBe(true)
    expect(barks[1][1]).not.toBe(LEAVE_LINES[0])
    expect(BARKS.receptionist.any).toContain(barks[1][1])
  })

  it('the mechanic and the clerk: talkable, an introduction first, then a line from their pool', () => {
    const { talk, barks } = setup()
    for (const [id, role, speaker] of [['me', 'mechanic', 'Mechanic'], ['cl', 'clerk', 'Shop clerk']] as const) {
      expect(talk.hasDialog(id)).toBe(true)
      talk.approach(id)
      expect(barks[barks.length - 1]).toEqual([speaker, BARKS[role].first])
      talk.approach(id)
      expect(BARKS[role].any).toContain(barks[barks.length - 1][1])
      expect(BARKS[role].any.length).toBeGreaterThanOrEqual(4)
    }
  })
})

/**
 * Q48 (owner 2026-12-05: "put the barista behind the order counter"): his post is `DECK1_SPOTS.barista`, between the
 * minibar's order counter and its back glass. The counter stands `MINI_COUNTER_GAP` off the glass so a body fits there.
 */
describe('the barista behind the order counter (Q48)', () => {
  const mini = pav('mini')
  const byId = new Map(ROOM_DEFS.map((d) => [d.def, d]))
  const withGap = (gap: number) => ({ ...ROOM_SPECS, mini: { ...ROOM_SPECS.mini, items: ROOM_SPECS.mini.items.map((i) => (i.key === 'counter' ? { ...i, gap } : i)) } })
  /** Where the barista's post stands against the counter, and whether a body can stand and arrive there. */
  function check(specs: typeof ROOM_SPECS, post: { x: number; z: number }) {
    const solved = solveRoom(mini, specs.mini, byId, PAVILIONS, wornObstacles(mini))
    const c = solved.placements.find((p) => p.id === 'room:mini:counter')!
    const [cu, cv] = toLocal(mini, c.at[0], c.at[2])
    const [pu, pv] = toLocal(mini, post.x, post.z)
    const nav = new NavGrid(SECTOR_BOXES, SECTOR_VOLUMES)
    closePropCells(nav, mountRooms(new Scene(), port, new Texture(), 'base', specs).world, 'rooms')
    const g = nav.decks[1]
    const allowed = nav.mask(postAccess(CAFE_SPOT))
    const cell = nav.cellOf(g, post.x, post.z)
    const open = nav.passable(g, cell, allowed)
    const path = open ? nav.path(1, LIFT_FRONT.x, LIFT_FRONT.z, post.x, post.z, allowed) : null
    return { behind: pv < cv - 0.35, alongside: Math.abs(pu - cu) < 1.0, open, reached: !!path, rejected: solved.rejected }
  }

  it('KNOWN POSITIVE: with the counter flush to the glass (gap 0), there is no open floor behind it', () => {
    const r = check(withGap(0), DECK1_SPOTS.barista)
    expect(r.behind).toBe(false) // the post is inside or before the counter
  })

  it('shipped: the post is behind the counter, along it, on open floor reached from the lift; he faces the door', () => {
    expect(MINI_COUNTER_GAP).toBeGreaterThan(0)
    const r = check(ROOM_SPECS, DECK1_SPOTS.barista)
    console.info('[barista post]', JSON.stringify(r))
    expect(r).toMatchObject({ behind: true, alongside: true, open: true, reached: true, rejected: [] })
    expect([CAFE_SPOT.at[0], CAFE_SPOT.at[2]]).toEqual([DECK1_SPOTS.barista.x, DECK1_SPOTS.barista.z])
    const door = doorOf(mini)!
    expect(Math.hypot(CAFE_SPOT.face![0] - door.x, CAFE_SPOT.face![1] - door.z)).toBeLessThan(0.01)
  })
})
