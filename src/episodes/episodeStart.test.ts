/**
 * Start points (owner 2026-12-02: the director places him at each episode's start). Each point lies in its
 * episode's volume, and with that episode's dressings up he stands there for a second without being pushed
 * or dropped (physics, the real walker), and his body overlaps no colliding box: the walker does NOT push itself
 * out of a box it starts inside (found while writing this test), so the overlap check is geometric. Known positives
 * first: a point planted inside a reception table fails the check; the hook teleports on `episode_started` only.
 */
import { describe, expect, it } from 'vitest'
import { StationPhysics } from '@/station/StationPhysics'
import { StationWalker } from '@/station/StationWalker'
import { SECTOR_BOXES } from '@/station/sectorLayout'
import { SECTOR_VOLUMES } from '@/station/venues'
import { DRESSINGS, DRESSING_DEFAULTS, ZOO_CORE, type DressingBox } from '@/station/venueDressings'
import { VenueColliders } from '@/station/venueGates'
import { SLICE_EPISODES } from '@/station/venues'
import { createEventBus, type DirectorEvents, type EpisodeId } from '@/station/venueDirector'
import { QUARTERS_TABLE } from './cassetteDevice'
import { EPISODE_START, placeOnEpisodeStart } from './episodeStart'
import { PROMPT_POINTS } from './dayCycle'
import { pickTarget } from './interact'
import { placements } from './personnel'

const DT = 1 / 60
const IDS = Object.keys(EPISODE_START) as EpisodeId[]

/** The props up during `id`: every slot's default, the episode's own dressing on the hall, plus the quarters table. */
function propsFor(id: EpisodeId): DressingBox[] {
  const own = SLICE_EPISODES.find((e) => e.id === id)?.dressing
  const slots = Object.entries(DRESSING_DEFAULTS).map(([slot, def]) => (own && DRESSINGS[own]?.volume === slot ? own : def))
  return [...slots.flatMap((d) => (d ? DRESSINGS[d].boxes : [])), QUARTERS_TABLE]
}

/** Capsule 0.35 m radius, 1.8 m tall (KccWalker profile); 5 cm above the feet so the floor under them is no overlap. */
const BODY = { r: 0.35, h: 1.8, lift: 0.05 }

/** Colliding boxes (station structure + props) the standing body would intersect. */
function overlaps(feet: [number, number, number], props: readonly DressingBox[]): string[] {
  const [x, y, z] = feet
  return [...SECTOR_BOXES, ...props]
    .filter((b) => b.collide)
    .filter((b) => {
      const [cx, cy, cz] = b.center
      const [hx, hy, hz] = b.half
      return x + BODY.r > cx - hx && x - BODY.r < cx + hx && z + BODY.r > cz - hz && z - BODY.r < cz + hz && y + BODY.h > cy - hy && y + BODY.lift < cy + hy
    })
    .map((b) => `${b.kind} at ${b.center.map((n) => n.toFixed(2)).join(',')}`)
}

async function standAt(feet: [number, number, number], boxes: readonly DressingBox[]) {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const venue = new VenueColliders(physics)
  venue.setGroup('dressing', boxes)
  venue.commit()
  const walker = new StationWalker(physics, SECTOR_BOXES)
  walker.placeAt({ x: feet[0], y: feet[1], z: feet[2] })
  for (let i = 0; i < 60; i++) walker.step(DT, { forward: 0, right: 0, jump: false })
  const drift = Math.hypot(walker.position.x - feet[0], walker.position.z - feet[2])
  const dy = walker.feetY - feet[1]
  walker.dispose()
  physics.dispose()
  const hits = overlaps(feet, boxes)
  return { drift: +drift.toFixed(3), dy: +dy.toFixed(3), hits, ok: drift < 0.3 && Math.abs(dy) < 0.2 && hits.length === 0 }
}

describe('episode start points', () => {
  it('starts within reach of the Concert cassette prompt', () => {
    const [x, , z] = EPISODE_START.Concert.feet
    const cassette = PROMPT_POINTS.cassette
    expect(Math.hypot(x - cassette.x, z - cassette.z)).toBeLessThanOrEqual(cassette.r)
  })
  it('at the Concert start the host with a word still wins E over the cassette; without one, the cassette answers', () => {
    const [x, y, z] = EPISODE_START.Concert.feet
    const host = placements('Concert').pr.at
    const people = [{ id: 'pr', label: 'host', x: host[0], y: host[1], z: host[2] }]
    const c = PROMPT_POINTS.cassette
    const point = { ...c, d: Math.hypot(x - c.x, z - c.z) }
    const feet = { x, y, z }
    expect(pickTarget({ feet, people, hasDialog: () => true, canChat: () => true, point })?.id).toBe('pr')
    expect(pickTarget({ feet, people, hasDialog: () => false, canChat: () => false, point })?.id).toBe('cassette')
  })
  it('KNOWN POSITIVE: a reception point planted in a table does not stand', async () => {
    const t = DRESSINGS.reception.boxes[0]
    const r = await standAt([t.center[0], EPISODE_START.Reception.feet[1], t.center[2]], propsFor('Reception'))
    console.info('[start known positive] in a table', JSON.stringify(r))
    expect(r.ok).toBe(false)
  }, 120_000)

  it('every episode has a point, inside its volume on the right deck; the Zoo point is inside the walls', () => {
    expect(IDS.sort()).toEqual(['Concert', 'Opening', 'Reception', 'Resident', 'Zoo'])
    for (const id of IDS) {
      const s = EPISODE_START[id]
      const v = SECTOR_VOLUMES.find((k) => k.id === s.volume)!
      expect(v, id).toBeDefined()
      expect(v.zones.some((r) => s.feet[0] > r.x0 && s.feet[0] < r.x1 && s.feet[2] > r.z0 && s.feet[2] < r.z1), id).toBe(true)
    }
    const z = EPISODE_START.Zoo.feet
    expect(Math.max(Math.abs(z[0]), Math.abs(z[2]))).toBeLessThan(ZOO_CORE.half - 1)
  })

  for (const id of IDS) {
    it(`${id}: he stands at his start for 1 s with the episode's props up`, async () => {
      const r = await standAt(EPISODE_START[id].feet, propsFor(id))
      console.info(`[start] ${id.padEnd(9)} ${EPISODE_START[id].basis.padEnd(8)} ${JSON.stringify(r)}`)
      expect(r.ok, JSON.stringify(r)).toBe(true)
    }, 120_000)
  }

  it('the hook teleports on episode_started (to that episode\'s point) and on nothing else; unsubscribe stops it', () => {
    const bus = createEventBus<DirectorEvents>()
    const calls: string[] = []
    const off = placeOnEpisodeStart(bus, (feet) => calls.push(feet.join(',')))
    bus.emit('visit_started', { index: 2, episode: 'Zoo', volume: 'atrium-hall', headcount: 36, t: 0 })
    expect(calls).toEqual([])
    bus.emit('episode_started', { index: 2, episode: 'Zoo', volume: 'atrium-hall', t: 0 })
    expect(calls).toEqual([EPISODE_START.Zoo.feet.join(',')])
    off()
    bus.emit('episode_started', { index: 6, episode: 'Concert', volume: 'atrium-hall', t: 0 })
    expect(calls).toHaveLength(1)
  })
})
