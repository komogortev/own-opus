/** Bodies carry people (path Q): the crowd dresses every pawn; the view draws them instanced; tags only close up. */
import { beforeAll, describe, expect, it } from 'vitest'
import { DataTexture } from 'three'
import { genericCast, NAMED_CAST } from '@/characters/cast'
import { nearest, tagLabel } from '@/characters/NameTags'
import { PART } from '@/characters/shapes'
import { SECTOR_BOXES } from '../sectorLayout'
import { StationPhysics } from '../StationPhysics'
import { StationCrowd } from './crowd'
import { CrowdView } from './CrowdView'

let physics: StationPhysics
beforeAll(async () => {
  physics = await StationPhysics.create(SECTOR_BOXES)
})

describe('dressed pawns', () => {
  it('Q90: dressRecurring puts the recurring visitor entry on the body; any other cast leaves the look alone', () => {
    const crowd = new StationCrowd(physics)
    const [a, b] = [crowd.spawn('visitor', [0, 6, 0], []), crowd.spawn('visitor', [2, 6, 0], [])]
    crowd.dressRecurring(a.id, 'pilot')
    expect(a.cast).toBe(NAMED_CAST.pilot)
    const before = b.cast
    crowd.dressRecurring(b.id, 'director') // planted negative: not a recurring visitor
    crowd.dressRecurring(b.id, 'visitor.9')
    expect(b.cast).toBe(before)
    crowd.dispose()
  })
  it('generic bodies take consecutive entries by role; dress() recasts; clear restarts', () => {
    const crowd = new StationCrowd(physics)
    const a = crowd.spawn('visitor', [0, 6, 0], [])
    const g = crowd.spawn('guard', [2, 6, 0], [])
    const b = crowd.spawn('resident', [4, 6, 0], [])
    expect([a.cast.id, g.cast.id, b.cast.id]).toEqual(['visitor.0', 'guard.0', 'visitor.1'])
    expect(g.look.outfit.cap).toBeDefined()
    b.dress(NAMED_CAST.director)
    expect(tagLabel(b)).toBe(NAMED_CAST.director.name)
    crowd.clear()
    expect(crowd.spawn('visitor', [0, 6, 0], []).cast).toEqual(genericCast('visitor', 0))
    crowd.dispose()
  })

  it('the view draws a crowd in the same few instanced meshes', () => {
    const crowd = new StationCrowd(physics)
    const view = new CrowdView(crowd, new DataTexture())
    // figures v2: one draw per part kind in use, so the calls are capped by the kinds, never by the heads
    const lift = view.drawCalls
    const cap = lift + Object.keys(PART).length
    for (let i = 0; i < 12; i++) crowd.spawn(i % 3 ? 'visitor' : 'guard', [i * 2 - 12, 6, 0], [])
    view.update()
    expect(view.drawCalls).toBeGreaterThan(lift)
    expect(view.drawCalls).toBeLessThanOrEqual(cap)
    const count = (name: string) => (view.group.getObjectByName(name) as unknown as { count: number }).count
    expect([count('npc:torso'), count('npc:head'), count('npc:hand')]).toEqual([12, 12, 24])
    expect(count('npc:crown')).toBeGreaterThanOrEqual(4) // the four guards' caps, plus any visitor's sun hat
    for (let i = 0; i < 36; i++) crowd.spawn(i % 3 ? 'visitor' : 'guard', [i - 18, 6, 4], [])
    view.update()
    expect(view.drawCalls).toBeLessThanOrEqual(cap)
    expect(count('npc:torso')).toBe(48)
    view.dispose()
    crowd.dispose()
  })

  it('tags: only the nearest within 4 m, on this deck', () => {
    const at = (x: number, y = 0) => ({ walker: { position: { x, y, z: 0 } } })
    const near = at(1)
    expect(nearest([at(5), near, at(1, 6)], { x: 0, y: 0, z: 0 })).toEqual([near])
  })
})
