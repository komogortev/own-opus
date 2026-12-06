/** Q141: the ceiling switch's stand on deck 3 flips the top floor's ceiling, the C key's state; other points still work. */
import { describe, expect, it, vi } from 'vitest'
import { CEILING_STAND, SECTOR_BOXES, deckFloorY } from '@/station/sectorLayout'
import { CEILING_STAND_ID, ceilingStandReach, withCeilingStand } from './ceilingStand'
import { StoryLog } from './storyLog'
import type { InteractionOptions } from './interaction'

const Y3 = deckFloorY(3)
const at = (x: number, z: number, y = Y3) => ({ x, y, z })

function setup(feet: { x: number; y: number; z: number }, other?: { id: string; d: number }) {
  const ceiling = { ceilingTransparent: false, setCeilingTransparent(on: boolean) { this.ceilingTransparent = on } }
  const usePoint = vi.fn()
  const story = new StoryLog()
  const point = () => other as ReturnType<InteractionOptions['point']>
  const o = withCeilingStand(ceiling, { pawns: () => [], feet: () => feet, dialogOpen: () => false, hasDialog: () => false, canChat: () => false, point, usePoint, approach: () => {}, render: () => {}, story })
  return { ceiling, usePoint, story, o }
}

describe('ceiling stand (Q141)', () => {
  it('KNOWN POSITIVE: 1 m from the stand on deck 3, E opens the ceiling, a second E closes it', () => {
    const t = setup(at(CEILING_STAND.x + 1, CEILING_STAND.z))
    expect(t.o.point()?.id).toBe(CEILING_STAND_ID)
    t.o.usePoint()
    expect(t.ceiling.ceilingTransparent).toBe(true)
    expect(t.story.last).toBe('ceiling: open to the sky (stand)')
    expect(t.o.point()).toMatchObject({ prompt: 'Close the ceiling' })
    t.o.usePoint()
    expect(t.ceiling.ceilingTransparent).toBe(false)
    expect(t.usePoint).not.toHaveBeenCalled()
  })

  it('out of reach, or on another deck under it, the stand is not a point', () => {
    expect(ceilingStandReach(at(CEILING_STAND.x + 3, CEILING_STAND.z), false)).toBeUndefined()
    expect(ceilingStandReach(at(CEILING_STAND.x, CEILING_STAND.z, deckFloorY(2)), false)).toBeUndefined()
  })

  it('a nearer point wins and is used; the ceiling is left alone', () => {
    const t = setup(at(CEILING_STAND.x + 2, CEILING_STAND.z), { id: 'zoo-button', d: 0.5 })
    expect(t.o.point()?.id).toBe('zoo-button')
    t.o.usePoint()
    expect(t.usePoint).toHaveBeenCalledOnce()
    expect(t.ceiling.ceilingTransparent).toBe(false)
  })

  it('the stand is built on the terrace: a solid pedestal and a lit cap, clear of the atrium screen', () => {
    const near = SECTOR_BOXES.filter((b) => Math.abs(b.center[0] - CEILING_STAND.x) < 0.01 && Math.abs(b.center[2] - CEILING_STAND.z) < 0.01 && b.center[1] > Y3 && b.center[1] < Y3 + 2)
    expect(near.map((b) => [b.kind, b.collide])).toEqual([['frame', true], ['light', false]])
    expect(Math.abs(CEILING_STAND.z)).toBeGreaterThan(12 + 2) // the screen stands at |z| = 12; a person fits between
  })
})
