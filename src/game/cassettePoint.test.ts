/**
 * The cassette player on F (pause world, owner 2026-12-14: "cassette should interact normally through f"): F plays it
 * and stops it, P no longer does (P is the pause), and F at the player takes no other target's place.
 */
import { describe, expect, it, vi } from 'vitest'
import { Vector3 } from 'three'
import { Concert, DEVICE_REACH_M, type ConcertOptions } from './concert'
import { Interaction, type InteractionOptions } from './interaction'
import { StoryLog } from './storyLog'
import { CASSETTE_POINT_ID, cassettePoint, withCassette } from './cassettePoint'
import { KeyBindings } from '@/input/keyBindings'
import { DEVICE_PLACES } from '@/episodes/cassetteDevice'
import { PROMPT_POINTS } from '@/episodes/dayCycle'
import { ELEVATOR_FRONT } from '@/station/elevatorShaft'

const [QX, QY, QZ] = DEVICE_PLACES.quarters.at
/** Feet `d` m south of the player, on the quarters' floor (the table top is ~0.8 m over it). */
const near = (d: number) => ({ x: QX, y: QY - 0.75, z: QZ + d })

function setup(place: 'quarters' | 'stage' = 'quarters') {
  const story = new StoryLog()
  const concert = new Concert({ story, show: vi.fn(), engine: () => undefined, episode: () => 'Resident', complete: vi.fn(), pawns: () => [], resolveConcert: () => null } as unknown as ConcertOptions)
  const deck = { playing: false, toggle: vi.fn(async () => void (deck.playing = !deck.playing)), rewind: vi.fn(async () => {}) } // CassetteDeck's `playing`, `toggle`, `rewind`
  const at = new Vector3(...DEVICE_PLACES[place].at)
  const device = { place, object: { position: at }, distanceTo: (x: number, y: number, z: number) => at.distanceTo(new Vector3(x, y, z)) }
  concert.cassette = { deck, device } as unknown as Concert['cassette']
  const feet = { at: near(1) }
  const other = { usePoint: vi.fn(), point: vi.fn((): InteractionOptions['point'] extends () => infer P ? P : never => undefined) }
  const interaction = new Interaction(withCassette(concert, {
    pawns: () => [], feet: () => feet.at, dialogOpen: () => false, hasDialog: () => false, canChat: () => false,
    point: () => other.point(), usePoint: () => other.usePoint(), approach: () => {}, render: () => {}, story,
  }))
  return { concert, deck, feet, other, interaction, story }
}

describe('the cassette player on F', () => {
  it('F at the player in the quarters plays the tape, F again stops it; the hint says which', () => {
    const t = setup()
    t.interaction.refresh()
    expect(t.interaction.target).toMatchObject({ kind: 'point', id: CASSETTE_POINT_ID, label: 'Play the tape' })
    t.interaction.interact()
    expect(t.deck.toggle).toHaveBeenCalledTimes(1)
    expect(t.deck.playing).toBe(true)
    expect(t.interaction.target).toMatchObject({ label: 'Stop the tape' })
    t.interaction.interact()
    expect(t.deck.playing).toBe(false)
    expect(t.other.usePoint).not.toHaveBeenCalled()
  })

  it('P is the pause, not the player: the key P presses is no cassette action, F is interact', () => {
    const b = new KeyBindings()
    expect(b.action('p')).toBe('pause')
    expect(b.action('f')).toBe('interact')
    expect(b.action('r')).toBe('cassetteRewind') // R still rewinds within reach
  })

  it(`KNOWN NEGATIVES: out of reach (${DEVICE_REACH_M} m) no target; a nearer point wins and F uses that one`, () => {
    const t = setup()
    t.feet.at = near(DEVICE_REACH_M + 0.5)
    t.interaction.refresh()
    expect(t.interaction.target).toBeUndefined()
    t.feet.at = near(1.5)
    t.other.point.mockReturnValue({ ...PROMPT_POINTS.bed, d: 0.5 })
    t.interaction.interact()
    expect(t.other.usePoint).toHaveBeenCalledTimes(1)
    expect(t.deck.toggle).not.toHaveBeenCalled()
  })

  it("on the stage the Concert's own prompt holds F (PROMPT_POINTS.cassette): the player adds no second target there", () => {
    const t = setup('stage')
    t.feet.at = { x: DEVICE_PLACES.stage.at[0], y: DEVICE_PLACES.stage.at[1] - 0.75, z: DEVICE_PLACES.stage.at[2] + 1 }
    expect(cassettePoint(t.concert, t.feet.at)).toBeUndefined()
    expect(cassettePoint(setup().concert, near(1))).toBeDefined() // the same distance in the quarters: in reach
  })

  it("no clash in the quarters: every other F point's reach stays clear of the player's", () => {
    const clear = Object.values(PROMPT_POINTS).map((q) => ({ id: q.id, gap: Math.hypot(q.x - QX, q.z - QZ) - q.r - DEVICE_REACH_M }))
    clear.push({ id: 'elevator', gap: Math.hypot(ELEVATOR_FRONT.x - QX, ELEVATOR_FRONT.z - QZ) - 2.5 - DEVICE_REACH_M })
    console.info(`[cassette F] clearance in the quarters: ${clear.map((c) => `${c.id} ${c.gap.toFixed(1)} m`).join(', ')}`)
    for (const c of clear) expect(c.gap, c.id).toBeGreaterThan(0)
  })
})
