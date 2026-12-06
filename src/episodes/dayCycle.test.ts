import { describe, expect, it, vi } from 'vitest'
import { PromptPoints, ZooStream, PROMPT_POINTS, QUARTERS_BED } from './dayCycle'
import { QUARTERS_TABLE } from './cassetteDevice'
import { EPISODE_START } from './episodeStart'
import { PAVILIONS, doorOf, innerDoorOf, insidePavilion, ownsShared } from '@/station/pavilions'
import { SECTOR_VOLUMES, type LogicalVolume } from '@/station/venues'

const volumeContains = (v: LogicalVolume, x: number, z: number) => v.zones.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)
import type { ChoicePresentedPayload } from '@/narrative/engine/types'

const bed = PROMPT_POINTS.bed

describe('PromptPoints (bed, zoo button)', () => {
  it('walking up asks nothing; in reach the interact key asks, and yes calls onYes (owner 2026-12-03)', () => {
    const shown: ChoicePresentedPayload[] = []
    const onYes = vi.fn()
    const pp = new PromptPoints({ present: (p) => shown.push(p), onYes })
    pp.setLive(['bed'])
    pp.update({ x: bed.x + 5, y: bed.y, z: bed.z })
    expect(pp.reach).toBeUndefined()
    expect(pp.trigger()).toBe(false)
    pp.update({ x: bed.x + 1, y: bed.y, z: bed.z })
    pp.update({ x: bed.x + 1.2, y: bed.y, z: bed.z })
    expect(shown).toHaveLength(0) // proximity alone opens nothing
    expect(pp.reach?.id).toBe('bed')
    expect(pp.trigger()).toBe(true)
    expect(shown).toHaveLength(1)
    expect(shown[0].prompt).toBe('Go to sleep?')
    pp.answer(shown[0].choiceId, 1)
    expect(onYes).not.toHaveBeenCalled()
    pp.trigger()
    pp.answer(shown[1].choiceId, 0)
    expect(onYes).toHaveBeenCalledWith('bed')
  })

  it('KNOWN NEGATIVE: a point that is not live, or on another deck, asks nothing; foreign choices are not ours', () => {
    const shown: ChoicePresentedPayload[] = []
    const pp = new PromptPoints({ present: (p) => shown.push(p), onYes: () => {} })
    pp.update({ x: bed.x, y: bed.y, z: bed.z })
    expect(pp.trigger()).toBe(false)
    pp.setLive(['bed'])
    pp.update({ x: bed.x, y: bed.y + 6, z: bed.z })
    expect(pp.trigger()).toBe(false)
    expect(shown).toHaveLength(0)
    expect(pp.answer('lab:npc-1', 0)).toBe(false)
  })
})

describe('ZooStream', () => {
  function rig() {
    let present = 0
    const cleared = vi.fn()
    const zs = new ZooStream({ spawn: (n) => (present += n), visitors: () => present, onCleared: cleared, everyS: 5, batch: 3, cap: 7 })
    return { zs, cleared, leave: (n: number) => (present -= n), count: () => present }
  }

  it('batches up to the cap while arriving; never clears while arriving, even when empty', () => {
    const r = rig()
    r.zs.begin()
    for (let i = 0; i < 30; i++) r.zs.update(1)
    expect(r.count()).toBe(7)
    r.leave(7)
    r.zs.update(0.1)
    expect(r.cleared).not.toHaveBeenCalled()
  })

  it('after the button: no more arrivals; cleared once when the last visitor leaves', () => {
    const r = rig()
    r.zs.begin()
    r.zs.update(1)
    expect(r.count()).toBe(3)
    r.zs.stopArrivals()
    for (let i = 0; i < 20; i++) r.zs.update(1)
    expect(r.count()).toBe(3)
    expect(r.cleared).not.toHaveBeenCalled()
    r.leave(3)
    r.zs.update(1)
    r.zs.update(1)
    expect(r.cleared).toHaveBeenCalledOnce()
  })
})

describe('zooVisitPlan (the funnel)', () => {
  it('everyone starts at the glass; about 40 % leave there, 30 % reach the terrace; every plan ends by leaving', async () => {
    const { zooVisitPlan, ZOO_FUNNEL } = await import('./dayCycle')
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const plans = Array.from({ length: 2000 }, () => zooVisitPlan(rnd))
    const vols = (p: ReturnType<typeof zooVisitPlan>) => p.map((s) => ('leave' in s ? 'leave' : s.volume))
    expect(plans.every((p) => vols(p)[0] === 'atrium-hall' && vols(p)[p.length - 1] === 'leave')).toBe(true)
    const glassOnly = plans.filter((p) => p.length === 2).length / plans.length
    const terrace = plans.filter((p) => vols(p).includes('obs-deck')).length / plans.length
    expect(glassOnly).toBeCloseTo(ZOO_FUNNEL.leaveAfterGlass, 1)
    expect(terrace).toBeCloseTo((1 - ZOO_FUNNEL.leaveAfterGlass) * (1 - ZOO_FUNNEL.leaveAfterBalcony), 1)
  })

  it('the glass spot is on the hall floor just outside the walls', async () => {
    const { glassSpot } = await import('./dayCycle')
    const { ZOO_CORE } = await import('@/station/venueDressings')
    for (let i = 0; i < 50; i++) {
      const [x, , z] = glassSpot()
      const edge = Math.max(Math.abs(x), Math.abs(z))
      expect(edge).toBeGreaterThan(ZOO_CORE.half + ZOO_CORE.wall)
      expect(edge).toBeLessThan(ZOO_CORE.half + 2)
    }
  })
})

describe('the bed stands in his quarters (v3.2 pavilion `his`, owner walk-through 2026-12-03)', () => {
  const his = PAVILIONS.find((p) => p.id === 'his')!
  const hisw = PAVILIONS.find((p) => p.id === 'hisw')!
  const corners = (b: { center: readonly number[]; half: readonly number[] }, pad = 0): [number, number][] =>
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => [b.center[0] + sx * (b.half[0] + pad), b.center[2] + sz * (b.half[2] + pad)])
  const dist = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z)

  it('every footprint corner is inside his pavilion with 0.5 m to the glass, and in his room volume', () => {
    const vol = SECTOR_VOLUMES.find((v) => v.id === 'room-nw-a')!
    for (const [x, z] of corners(QUARTERS_BED)) {
      expect(insidePavilion(his, x, z, -0.5)).toBe(true)
      expect(insidePavilion(hisw, x, z)).toBe(false)
      expect(volumeContains(vol, x, z)).toBe(true)
    }
    expect([PROMPT_POINTS.bed.x, PROMPT_POINTS.bed.z]).toEqual([QUARTERS_BED.center[0], QUARTERS_BED.center[2]])
  })

  it('clears the doors, the cassette table and the quarters start point', () => {
    const door = doorOf(his)!
    const inner = ownsShared(his, hisw) ? innerDoorOf(his, hisw) : innerDoorOf(hisw, his)
    for (const [x, z] of corners(QUARTERS_BED)) {
      expect(dist(door, x, z)).toBeGreaterThan(2.5)
      expect(dist(inner, x, z)).toBeGreaterThan(2.5)
    }
    const t = QUARTERS_TABLE
    const gap = Math.max(Math.abs(t.center[0] - QUARTERS_BED.center[0]) - t.half[0] - QUARTERS_BED.half[0],
      Math.abs(t.center[2] - QUARTERS_BED.center[2]) - t.half[2] - QUARTERS_BED.half[2])
    expect(gap).toBeGreaterThan(0.8)
    const [sx, , sz] = EPISODE_START.Resident.feet
    expect(dist(PROMPT_POINTS.bed, sx, sz)).toBeGreaterThan(PROMPT_POINTS.bed.r + 0.5)
  })

  it('KNOWN NEGATIVE: the v2 spot (−41.5, 46) fails the same pavilion check', () => {
    expect(insidePavilion(his, -41.5, 46, -0.5)).toBe(false)
  })
})

describe('point markers (Zoo scene pass T-A)', () => {
  it('only a live point that carries a mark gets one, over the point', async () => {
    const { pointMarks, PROMPT_POINTS } = await import('./dayCycle')
    const b = PROMPT_POINTS['zoo-button']
    expect(pointMarks(['zoo-button'])).toEqual([[b.x, b.y + b.mark!, b.z]])
    expect(pointMarks(['bed', 'cassette'])).toEqual([]) // known negative: unmarked points
    // The Reception pass (T-A) marks the dismiss button too.
    const d = PROMPT_POINTS.dismiss
    expect(pointMarks(['bed', 'dismiss'])).toEqual([[d.x, d.y + d.mark!, d.z]])
    expect(pointMarks([])).toEqual([])
  })
})

describe('the buttons answer from where he stops (R3 fix 3)', () => {
  // Playtest 2026-12-03: he stopped in front of the zoo button at 1.82 m and the dismiss button at 1.52 m.
  it.each([
    ['zoo-button', 1.82],
    ['dismiss', 1.52],
  ] as const)('%s is in reach at %s m (people answer from 2.5 m)', (id, d) => {
    const p = new PromptPoints({ present: () => {}, onYes: () => {} })
    p.setLive([id])
    const pt = PROMPT_POINTS[id]
    p.update({ x: pt.x + d, y: pt.y, z: pt.z })
    expect(p.reach?.id).toBe(id)
  })
})
