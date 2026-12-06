/** M4.5: the interact key's target out of `StationModule`, same behaviour (the hint: `ui/interactHint.test.ts`). */
import { describe, expect, it, vi } from 'vitest'
import type { NpcPawn } from '@/station/npc/NpcPawn'
import { Interaction, type InteractionOptions } from './interaction'
import { StoryLog } from './storyLog'

const pawn = (id: string, x: number, z: number) => ({ id, feet: [x, 0, z], cast: { name: `N-${id}`, title: 'T' } }) as unknown as NpcPawn

function setup(o: Partial<InteractionOptions> & { pawns?: () => readonly NpcPawn[] } = {}) {
  const story = new StoryLog()
  const render = vi.fn<InteractionOptions['render']>()
  const usePoint = vi.fn()
  const approach = vi.fn()
  const opts = {
    pawns: () => [] as NpcPawn[],
    feet: () => ({ x: 0, y: 0, z: 0 }),
    dialogOpen: () => false,
    hasDialog: () => false,
    canChat: () => false,
    point: () => undefined,
    usePoint,
    approach,
    render,
    story,
    ...o,
  }
  return { i: new Interaction(opts), opts: { usePoint, approach, render }, story }
}

describe('Interaction (M4.5)', () => {
  it('nothing in reach: the story says so, nothing is used or approached', () => {
    const t = setup({ pawns: () => [pawn('far', 50, 0)], canChat: () => true })
    t.i.interact()
    expect(t.story.last).toBe('interact: nothing in reach')
    expect(t.opts.usePoint).not.toHaveBeenCalled()
    expect(t.opts.approach).not.toHaveBeenCalled()
  })

  it('a person with a dialog in reach is approached, and marked; refreshed before and after', () => {
    const near = pawn('doc', 1, 0)
    const t = setup({ pawns: () => [near], hasDialog: (id) => id === 'doc', canChat: () => true })
    t.i.interact()
    expect(t.opts.approach).toHaveBeenCalledWith('doc')
    expect(t.opts.render).toHaveBeenCalledTimes(2)
    expect(t.opts.render.mock.calls[0]![0]).toMatchObject({ kind: 'npc', id: 'doc', label: 'N-doc', dialog: true })
    expect(t.opts.render.mock.calls[0]![1]).toEqual([near])
  })

  it('the point in reach is used when no person competes', () => {
    const t = setup({ point: () => ({ id: 'bed', y: 0, x: 0, z: 1, r: 1.8, speaker: 'Bed', prompt: 'Go to sleep?', d: 1 }) })
    t.i.interact()
    expect(t.opts.usePoint).toHaveBeenCalledTimes(1)
    expect(t.opts.approach).not.toHaveBeenCalled()
  })

  it('a dialog open: no target, and the key does nothing at all', () => {
    const t = setup({ pawns: () => [pawn('doc', 1, 0)], hasDialog: () => true, canChat: () => true, dialogOpen: () => true })
    t.i.refresh()
    expect(t.i.target).toBeUndefined()
    expect(t.opts.render).toHaveBeenLastCalledWith(undefined, expect.any(Array))
    t.opts.render.mockClear()
    t.i.interact()
    expect(t.opts.render).not.toHaveBeenCalled()
    expect(t.opts.approach).not.toHaveBeenCalled()
    expect(t.story.last).toBe('')
  })
})
