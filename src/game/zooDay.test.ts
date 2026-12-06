/** M4.6c: the Zoo morning out of `StationModule`, same behaviour; every timer runs on the fixed step's dt. */
import { describe, expect, it, vi } from 'vitest'
import { ZOO_CORE } from '@/station/venueDressings'
import { BARK_REACH_M, LAST_LOOK_S, PILOT_HOLD_S, PILOT_STAY_M, SEED_VISITORS, STREET_DEPTH, STREET_RISE_S, WALLS_SINK_S, ZooDay, type ZooDayOptions } from './zooDay'
import { StoryLog } from './storyLog'

const FIXED_DT = 1 / 60

interface MockPawn {
  id: string
  archetype: { id: string }
  state: string
  volume: string | null
  feet: [number, number, number]
  walker: { position: { x: number; z: number }; feetY: number; heading: { x: number; z: number }; placeAt: ReturnType<typeof vi.fn> }
  reschedule: ReturnType<typeof vi.fn>
  face: ReturnType<typeof vi.fn>
  /** Q90: set on a body cast as the pilot. */
  cast?: { id: string }
  holdDwell?: ReturnType<typeof vi.fn>
}

export function mockPawn(id: string, state: string, x = 0, y = 0, z = 0, heading = { x: 0, z: 1 }): MockPawn {
  const p: MockPawn = {
    id,
    archetype: { id: 'visitor' },
    state,
    volume: 'atrium-hall',
    feet: [x, y, z],
    walker: { position: { x, z }, feetY: y, heading: { ...heading }, placeAt: vi.fn() },
    reschedule: vi.fn(),
    face: vi.fn((fx: number, fz: number) => {
      const d = Math.hypot(fx - p.walker.position.x, fz - p.walker.position.z)
      p.walker.heading = { x: (fx - p.walker.position.x) / d, z: (fz - p.walker.position.z) / d }
    }),
  }
  return p
}

function setup(episode = 'Zoo', o: Partial<ZooDayOptions> = {}) {
  const pawns: MockPawn[] = []
  const nav = { setBlock: vi.fn() }
  let n = 0
  const crowd = {
    pawns,
    nav,
    spawnCrowd: vi.fn((_v: string, [k]: [number, number]) => {
      const out = Array.from({ length: k }, () => mockPawn(`s${n++}`, 'idle', 0, 0, -60))
      pawns.push(...out)
      return out
    }),
    remove: vi.fn((p: MockPawn) => void pawns.splice(pawns.indexOf(p), 1)),
  }
  const complete = vi.fn()
  const sinkWalls = vi.fn()
  const ep = { now: episode as string | undefined }
  const story = new StoryLog()
  const zoo = new ZooDay({ crowd: crowd as unknown as ZooDayOptions['crowd'], story, episode: () => ep.now, complete, sinkWalls, ...o })
  return { zoo, crowd, nav, complete, sinkWalls, ep, story, pawns }
}

const core = () => {
  const o = ZOO_CORE.half + ZOO_CORE.wall
  return { x0: -o, x1: o, z0: -o, z1: o }
}

describe('ZooDay (M4.6c)', () => {
  it("F7: the Zoo's litter lies there through the break and is gone when any other episode starts (playtest C1)", () => {
    const t = setup()
    t.zoo.episodeStarted('Zoo')
    t.zoo.drops.items.push({ n: 1, kind: { id: 'note', label: 'a note', size: [0.1, 0.1, 0.1], color: 0 }, x: 0, y: 6, z: 0, vy: 0, landed: true, found: false } as never)
    t.zoo.episodeEnded()
    t.zoo.breakStarted()
    expect(t.zoo.drops.items).toHaveLength(1) // he can still pick it up
    t.zoo.episodeStarted('Reception')
    expect(t.zoo.drops.items).toHaveLength(0)
  })

  it('the walls sink over WALLS_SINK_S in fixed steps and end the Zoo exactly once', () => {
    const t = setup()
    t.zoo.wallsSink = 0
    const steps = Math.ceil(WALLS_SINK_S / FIXED_DT) + 5
    for (let i = 0; i < steps; i++) t.zoo.stepWalls(FIXED_DT)
    expect(t.complete).toHaveBeenCalledTimes(1)
    expect(t.zoo.wallsSink).toBeNull()
    expect(t.sinkWalls).toHaveBeenLastCalledWith(ZOO_CORE.height + 0.2)
    // Completion happens on the step that reaches WALLS_SINK_S (float sum: within one step of the exact count).
    expect(Math.abs(t.sinkWalls.mock.calls.length - WALLS_SINK_S / FIXED_DT)).toBeLessThanOrEqual(1)
  })

  it('outside the Zoo a sinking wall just stops', () => {
    const t = setup('Reception')
    t.zoo.wallsSink = 1
    t.zoo.stepWalls(FIXED_DT)
    expect(t.zoo.wallsSink).toBeNull()
    expect(t.sinkWalls).not.toHaveBeenCalled()
    expect(t.complete).not.toHaveBeenCalled()
  })

  it('the core is closed to the grid on the Zoo, opened on any other episode and on the break', () => {
    const t = setup()
    t.zoo.episodeStarted('Zoo')
    expect(t.nav.setBlock).toHaveBeenLastCalledWith('zoo-walls', 1, core())
    expect(t.zoo.stream.arriving).toBe(true)
    t.zoo.episodeStarted('Reception')
    expect(t.nav.setBlock).toHaveBeenLastCalledWith('zoo-walls', 1, null)
    t.zoo.episodeStarted('Zoo')
    t.zoo.breakStarted()
    expect(t.nav.setBlock).toHaveBeenLastCalledWith('zoo-walls', 1, null)
  })

  it('the Zoo start resets the walked-out count and begins the drops; its end stops stream and drops', () => {
    const t = setup()
    t.zoo.walkedOut = 3
    t.zoo.episodeStarted('Zoo')
    expect(t.zoo.walkedOut).toBe(0)
    t.zoo.episodeEnded()
    expect(t.zoo.stream.arriving).toBe(false)
  })

  it('once arrivals stop, lost visitors are walked out and counted; the last one leaving starts the walls', () => {
    const t = setup()
    t.zoo.episodeStarted('Zoo')
    t.pawns.length = 0 // the first crowd is not the point here
    t.pawns.push(mockPawn('a', 'lost'))
    t.zoo.stream.arrived = 1
    t.zoo.stopArrivals()
    for (let i = 0; i < 600 && t.zoo.wallsSink === null; i++) t.zoo.stepPublic(FIXED_DT, 1, { x: 100, y: 0, z: 100 })
    expect(t.zoo.walkedOut).toBe(1)
    expect(t.zoo.wallsSink).toBe(0)
    expect(t.story.last).toBe('the last visitor has left: the walls roll down')
  })

  it('S-A/T-A: the Zoo opens with a first crowd placed at the glass, on the funnel from there', () => {
    const t = setup()
    t.zoo.episodeStarted('Zoo')
    const seeded = t.pawns.filter((p) => p.walker.placeAt.mock.calls.length)
    expect(seeded.length).toBe(SEED_VISITORS)
    expect(t.zoo.stream.arrived).toBe(SEED_VISITORS)
    for (const p of seeded) {
      const { x, z } = p.walker.placeAt.mock.calls[0][0]
      expect(Math.max(Math.abs(x), Math.abs(z))).toBeGreaterThan(ZOO_CORE.half + ZOO_CORE.wall + 1) // behind the floor line
      const plan = p.reschedule.mock.calls[0][0]
      expect(plan[0].at).toEqual([x, expect.any(Number), z])
    }
    // Known negative: any other episode seeds nobody.
    const u = setup('Reception')
    u.zoo.episodeStarted('Reception')
    expect(u.crowd.spawnCrowd).not.toHaveBeenCalled()
  })

  it('S-A: a visitor who stops turns to him once he is off their facing; one already facing him is left alone', () => {
    const t = setup()
    t.zoo.episodeStarted('Zoo')
    t.pawns.length = 0
    const away = mockPawn('away', 'dwell', 0, 6, -14, { x: 0, z: -1 }) // back to him
    const facing = mockPawn('facing', 'dwell', 3, 6, -14, { x: 0, z: 1 })
    t.pawns.push(away, facing)
    t.zoo.stepPublic(FIXED_DT, 1, { x: 3, y: 6, z: 0 })
    expect(away.face).toHaveBeenCalledWith(3, 0)
    expect(facing.face).not.toHaveBeenCalled()
  })

  it('T-A: barks reach him through the glass on his deck within BARK_REACH_M, not from farther or another deck', () => {
    const bark = vi.fn()
    const t = setup('Zoo', { bark })
    t.zoo.episodeStarted('Zoo')
    t.pawns.length = 0
    t.pawns.push(mockPawn('near', 'dwell', 0, 6, -13.8), mockPawn('far', 'dwell', 8, 6, -13.8), mockPawn('above', 'dwell', 0, 12, -13.8))
    t.zoo.stepPublic(FIXED_DT, 1, { x: 0, y: 6, z: -13.8 + BARK_REACH_M - 0.5 })
    expect(bark.mock.calls.map((c) => c[0])).toEqual(['near'])
  })

  it('Q90: the pilot stays at the glass while he stands beside him; not when he is far, on another deck, or after the button', () => {
    const t = setup()
    t.zoo.episodeStarted('Zoo')
    t.pawns.length = 0
    const pilot = (id: string, x: number, y = 6): MockPawn => ({ ...mockPawn(id, 'dwell', x, y, -13.8), cast: { id: 'pilot' }, holdDwell: vi.fn() })
    const near = pilot('near', 0)
    const far = pilot('far', 8)
    const above = pilot('above', 0, 12)
    const other = { ...mockPawn('other', 'dwell', 0, 6, -13.8), cast: { id: 'visitor' }, holdDwell: vi.fn() }
    t.pawns.push(near, far, above, other)
    const him = { x: 0, y: 6, z: -13.8 + PILOT_STAY_M - 0.5 }
    t.zoo.stepPublic(FIXED_DT, 1, him)
    expect(near.holdDwell).toHaveBeenCalledWith(PILOT_HOLD_S)
    for (const p of [far, above, other]) expect(p.holdDwell).not.toHaveBeenCalled()
    near.holdDwell!.mockClear()
    t.zoo.stopArrivals()
    near.state = 'dwell'
    t.zoo.stepPublic(FIXED_DT, 1, him)
    expect(near.holdDwell).not.toHaveBeenCalled() // after the button he leaves like everyone else
  })

  it('T-A: the button lights the cap; dwellers take a last look and leave, walkers leave at once', () => {
    const lightButton = vi.fn()
    const t = setup('Zoo', { lightButton })
    t.zoo.episodeStarted('Zoo')
    expect(lightButton).toHaveBeenLastCalledWith(false)
    t.pawns.length = 0
    const d = mockPawn('d', 'dwell', 0, 6, -13.8)
    const w = mockPawn('w', 'walking', 0, 6, -30)
    t.pawns.push(d, w)
    t.zoo.stopArrivals()
    expect(lightButton).toHaveBeenLastCalledWith(true)
    expect(t.zoo.stream.arriving).toBe(false)
    expect(d.reschedule).toHaveBeenCalledWith([{ volume: 'atrium-hall', at: [0, 6, -13.8], dwell: LAST_LOOK_S }, { leave: true }])
    expect(w.reschedule).toHaveBeenCalledWith([{ leave: true }])
  })

  it('L-A: the exhibit light on the Zoo start; the street light while the walls sink; then the street rises from the floor', () => {
    const set = vi.fn()
    const rumble = vi.fn()
    const murmur = vi.fn()
    const sinkStreet = vi.fn()
    const t = setup('Zoo', { mood: () => ({ set }), hall: (fn) => fn({ murmur, applause: vi.fn(), rumble, dispose: vi.fn() }), sinkStreet })
    t.zoo.episodeStarted('Zoo')
    expect(set).toHaveBeenLastCalledWith('zoo.exhibit', expect.any(Number))
    t.zoo.stepPublic(FIXED_DT, 1, { x: 0, y: 6, z: 0 })
    expect(murmur).toHaveBeenCalled() // the public is heard from the first crowd on
    t.pawns.length = 0
    t.zoo.stopArrivals()
    t.zoo.stepPublic(FIXED_DT, 1, { x: 0, y: 6, z: 0 })
    expect(t.zoo.wallsSink).toBe(0)
    expect(set).toHaveBeenLastCalledWith('street', WALLS_SINK_S)
    expect(rumble).toHaveBeenCalledWith(WALLS_SINK_S)
    for (let i = 0; i < Math.ceil(WALLS_SINK_S / FIXED_DT) + 2 && t.zoo.wallsSink !== null; i++) t.zoo.stepWalls(FIXED_DT)
    expect(t.complete).toHaveBeenCalledTimes(1)
    expect(sinkStreet).toHaveBeenLastCalledWith(STREET_DEPTH) // below the floor before the break wears it
    t.ep.now = undefined // the break
    for (let i = 0; i < Math.ceil(STREET_RISE_S / FIXED_DT) + 2; i++) t.zoo.stepWalls(FIXED_DT)
    expect(sinkStreet).toHaveBeenLastCalledWith(0)
    expect(t.zoo.streetRise).toBeNull()
    // The break after the walls does not set the light again (it is already easing to the street).
    set.mockClear()
    t.zoo.breakStarted()
    expect(set).not.toHaveBeenCalled()
  })

  it('L-A: a Zoo skipped before the walls came down gets the street light back on the break', () => {
    const set = vi.fn()
    const t = setup('Zoo', { mood: () => ({ set }) })
    t.zoo.episodeStarted('Zoo')
    t.zoo.breakStarted()
    expect(set).toHaveBeenLastCalledWith('street', 2)
  })

  it('review fix: a street rise cut short by the next episode puts the street back at the floor; a skipped Zoo silences the murmur', () => {
    const sinkStreet = vi.fn()
    const murmur = vi.fn()
    const t = setup('Zoo', { sinkStreet, hall: (fn) => fn({ murmur, applause: vi.fn(), dispose: vi.fn() }) })
    t.zoo.episodeStarted('Zoo')
    t.pawns.length = 0
    t.zoo.stopArrivals()
    t.zoo.stepPublic(FIXED_DT, 1, { x: 0, y: 6, z: 0 })
    for (let i = 0; i < Math.ceil(WALLS_SINK_S / FIXED_DT) + 2 && t.zoo.wallsSink !== null; i++) t.zoo.stepWalls(FIXED_DT)
    expect(t.zoo.streetRise).toBe(0)
    t.zoo.episodeStarted('Reception') // within the rise
    expect(sinkStreet).toHaveBeenLastCalledWith(0)
    expect(t.zoo.streetRise).toBeNull()
    // Known negative: an episode start with no rise running does not touch the street.
    sinkStreet.mockClear()
    t.zoo.episodeStarted('Concert')
    expect(sinkStreet).not.toHaveBeenCalled()
    // A Zoo skipped before the walls: the break silences the murmur.
    const u = setup('Zoo', { hall: (fn) => fn({ murmur, applause: vi.fn(), dispose: vi.fn() }) })
    u.zoo.episodeStarted('Zoo')
    murmur.mockClear()
    u.zoo.breakStarted()
    expect(murmur).toHaveBeenLastCalledWith(0, 1.5)
  })
})
