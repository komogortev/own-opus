/**
 * R3 fix 1: after the cassette's yes the hint over the plinth read "Talk to Theo Marsh": the cassette point is withdrawn,
 * so the host beside the plinth (a staff line waiting) won the general talk rule over the performance. While the
 * Concert performs (hush → tape → silence → reaction → end card) the interact key offers no talk.
 */
import { describe, expect, it, vi } from 'vitest'
import type { CassetteEvent } from '@/episodes/cassette'
import type { NpcPawn } from '@/station/npc/NpcPawn'
import { AGITATION_S, Concert, HUSH_S } from './concert'
import { Interaction } from './interaction'
import { StoryLog } from './storyLog'

const host = { id: 'pr', feet: [1.6, 0, 1.4], cast: { name: 'Theo Marsh', title: 'Fourth assistant' }, archetype: { id: 'staff' } } as unknown as NpcPawn

function setup(episode = 'Concert') {
  const story = new StoryLog()
  const complete = vi.fn()
  const concert = new Concert({ story, show: () => {}, engine: () => undefined, episode: () => episode, complete, pawns: () => [host], resolveConcert: () => null })
  concert.cassette = { deck: { playFromTop: vi.fn(async () => {}) }, device: { place: 'stage', distanceTo: () => 0.8 } } as unknown as Concert['cassette']
  const approach = vi.fn()
  const interaction = new Interaction({
    pawns: () => [host],
    feet: () => ({ x: 0, y: 0, z: 0.8 }), // at the plinth, 0.82 m from the cassette player
    dialogOpen: () => false,
    stageBusy: () => concert.performing,
    hasDialog: (id) => id === 'pr', // the host's Concert line still waits
    canChat: () => true,
    point: () => undefined, // the cassette point is withdrawn on its yes
    usePoint: () => {},
    approach,
    render: () => {},
    story,
  })
  return { concert, interaction, complete, approach }
}

let clock = 0
const step = (c: Concert, s: number) => {
  for (let t = 0; t < s; t += 1 / 60) c.stepAgitation(1 / 60), c.voice.tick((clock += 1 / 60))
}

describe('the plinth hint during the Concert (R3 fix 1)', () => {
  it('before the tape the host is the target (the word is asked there)', () => {
    const t = setup()
    t.interaction.refresh()
    expect(t.interaction.target).toMatchObject({ kind: 'npc', label: 'Theo Marsh' })
  })

  it('from the yes to the end card no talk is offered; after the card it is again', () => {
    const t = setup()
    t.concert.playTape()
    t.interaction.refresh()
    expect(t.interaction.target).toBeUndefined() // the hush
    step(t.concert, HUSH_S + 0.1)
    t.interaction.refresh()
    expect(t.interaction.target).toBeUndefined() // the tape plays
    t.concert.onDeckEvent({ type: 'end' } as unknown as CassetteEvent)
    t.interaction.refresh()
    expect(t.interaction.target).toBeUndefined() // the silence and the reaction
    t.interaction.interact()
    expect(t.approach).not.toHaveBeenCalled()
    step(t.concert, AGITATION_S + 5)
    expect(t.complete).toHaveBeenCalled()
    t.interaction.refresh()
    expect(t.interaction.target).toMatchObject({ kind: 'npc', label: 'Theo Marsh' })
  })

  it('outside the Concert a played tape does not hold anything', () => {
    const t = setup('Roam')
    t.concert.playTape()
    t.interaction.refresh()
    expect(t.interaction.target).toMatchObject({ kind: 'npc' })
  })
})
