// @vitest-environment happy-dom
/**
 * Owner playthrough 2026-12-05, round 3 (O86 O90 O91 O96; ledger Q22 Q50 Q53). House rule: planted first, the known
 * positive before the change (today the Doctor's dialog closes after her first question; the Zoo button asks its stop
 * question on the first E; a drop is only a toast; no goal anywhere).
 */
import { describe, expect, it, vi } from 'vitest'
import { ChoiceDialog } from '@/episodes/choiceDialog'
import { LabInterview, type Speaker } from '@/episodes/labInterview'
import { OPENING_LINES } from '@/episodes/personnel'
import { PromptPoints, PROMPT_POINTS } from '@/episodes/dayCycle'
import { ITEM_PREFIX, ItemInspect } from '@/episodes/itemInspect'
import { ITEMS, ZOO_NOTE } from '@/narrative/content/items'
import { BED_GOAL, CONCERT_GOAL } from '@/narrative/content/goals'
import { DROP_KINDS } from '@/episodes/zooDrops'
import { routeChoice } from './choiceRouter'
import { OpeningDay, type OpeningDayOptions } from './openingDay'
import { ZooDay } from './zooDay'
import type { ChoicePresentedPayload } from '@/narrative/engine/types'

/** The dialog with the interview behind it, answers routed back as the scene does (choiceRouter → interview.answer). */
function openingTalk(o: { chain?: boolean; endWhenHeard?: boolean; goal?: number; followUps?: boolean }) {
  let iv!: LabInterview
  const dialog = new ChoiceDialog({ submit: (s) => void iv.answer(s.payload.choiceId, s.payload.option) })
  const onComplete = vi.fn()
  iv = new LabInterview({ present: (q) => dialog.present(q), onComplete, ...o })
  const doc: Speaker = { npcId: 'doc', who: 'director', endNeeds: true, speaker: 'Doctor', lines: OPENING_LINES.director! }
  iv.begin([doc], 'doc')
  return { dialog, iv, onComplete }
}
/** As `openingInterview` builds it since Q131. */
const GREETING = { endWhenHeard: true, goal: Infinity, followUps: true }

describe('Q131 (owner 2026-12-05, option A; was O86): the greeting is the Opening; no chain', () => {
  it('KNOWN NEGATIVE (the old rule: 3 yes, the chain): the greeting answered does not end the Opening', () => {
    const { dialog, iv, onComplete } = openingTalk({ chain: true })
    iv.approach('doc')
    dialog.answer(0)
    expect(onComplete).not.toHaveBeenCalled()
  })

  it('"OK": one E, one answer, the Opening ends; the dialog closes and nothing else is asked', () => {
    const { dialog, iv, onComplete } = openingTalk(GREETING)
    expect(iv.approach('doc')).toBe(true)
    dialog.answer(0)
    expect(onComplete).toHaveBeenCalledOnce()
    expect(dialog.open).toBe(false)
    expect(iv.approach('doc')).toBe(false)
  })

  it('"Can I ask more?": her detail on the same card (the dialog never closes), then the Opening ends on its OK', () => {
    const { dialog, iv, onComplete } = openingTalk(GREETING)
    iv.approach('doc')
    dialog.answer(1)
    expect(dialog.open).toBe(true)
    expect(dialog.current!.prompt).toBe(OPENING_LINES.director![0]!.followUp!.line.text)
    expect(onComplete).not.toHaveBeenCalled()
    dialog.answer(0)
    expect(onComplete).toHaveBeenCalledOnce()
    expect(dialog.open).toBe(false)
  })
})

describe('Q50 [assumed]: items inspected in the dialog panel', () => {
  it('every drop kind and the Zoo note has a name and a line', () => {
    for (const id of [...DROP_KINDS.map((k) => k.id), ZOO_NOTE]) {
      expect(ITEMS[id]?.name, id).toBeTruthy()
      expect(ITEMS[id]?.text.length, id).toBeGreaterThan(20)
    }
  })

  it('inspect shows name + text with one option; F (interact), Enter or Escape put it away; it is read once answered', () => {
    const dialog = new ChoiceDialog({ submit: (s) => void items.answer(s.payload.choiceId, s.payload.option) })
    const items = new ItemInspect({ present: (q) => dialog.present(q) })
    expect(items.inspect('coin')).toBe(true)
    const c = dialog.current!
    expect(c.choiceId).toBe(`${ITEM_PREFIX}coin`)
    expect(c.speakerId).toBe(ITEMS.coin.name)
    expect(c.prompt).toBe(ITEMS.coin.text)
    expect(c.options).toHaveLength(1)
    expect(items.isRead('coin')).toBe(false)
    expect(dialog.handleKey('f')).toBe(true)
    expect(dialog.open).toBe(false)
    expect(items.isRead('coin')).toBe(true)
    items.inspect('ticket')
    dialog.handleKey('Escape')
    expect(dialog.open).toBe(false)
    expect(items.inspect('no-such-thing')).toBe(false)
  })

  it('KNOWN NEGATIVE: F (interact) does not answer a two-option question', () => {
    const dialog = new ChoiceDialog({ submit: vi.fn() })
    dialog.present({ choiceId: 'pt:bed', speakerId: 'Bed', prompt: 'Go to sleep?', options: [{ index: 0, text: 'Yes' }, { index: 1, text: 'No' }] })
    dialog.handleKey('f')
    dialog.handleKey('Enter')
    expect(dialog.open).toBe(true)
  })

  it('the router handles an item answer (never sent to the engine)', () => {
    const items = new ItemInspect({ present: vi.fn() })
    const r = routeChoice({ type: 'choice_made', entityId: 'A coin', payload: { choiceId: `${ITEM_PREFIX}coin`, option: 0 } }, { meditate: () => '', items, story: { say: vi.fn() } as never })
    expect(r).toBe('handled')
    expect(items.isRead('coin')).toBe(true)
  })

  it('a found drop is inspected (onFound), no toast; KNOWN POSITIVE: without onFound the toast stays', () => {
    const show = vi.fn()
    const crowd = { pawns: [], spawnCrowd: () => [], remove: vi.fn(), nav: { setBlock: vi.fn() } }
    const zoo = new ZooDay({ crowd: crowd as never, story: { say: vi.fn() } as never, episode: () => 'Zoo', complete: vi.fn(), sinkWalls: vi.fn(), show })
    const drop = () => zoo.drops.items.push({ n: zoo.drops.items.length + 1, kind: DROP_KINDS[1], x: 0, y: -100, z: 0, vy: 0, landed: true, found: false })
    // His feet on deck 1's floor at the drop (the floor height is the drops' own).
    const floor = () => ({ x: last(zoo.drops.items).x, y: (last(zoo.drops.items).y = floorY()), z: 0 })
    drop()
    const him = floor()
    zoo.stepPublic(0.1, 1, him)
    expect(show).toHaveBeenCalledWith('Found', DROP_KINDS[1].label)
    const found = vi.fn()
    zoo.onFound = found
    show.mockClear()
    drop()
    zoo.stepPublic(0.1, 1, floor())
    expect(found).toHaveBeenCalledWith(DROP_KINDS[1].id)
    expect(show).not.toHaveBeenCalled()
  })
})

const last = <T>(a: readonly T[]): T => a[a.length - 1]

function floorY(): number {
  return PROMPT_POINTS['zoo-button'].y
}

describe('O90 (Q22 first half): the note on the Zoo button', () => {
  function zooButton() {
    const shown: ChoicePresentedPayload[] = []
    const onYes = vi.fn()
    let items!: ItemInspect
    const route = (q: ChoicePresentedPayload, option: number) => routeChoice({ type: 'choice_made', entityId: q.speakerId, payload: { choiceId: q.choiceId, option } }, { meditate: () => '', items, prompts, story: { say: vi.fn() } as never })
    items = new ItemInspect({ present: (q) => shown.push(q) })
    const prompts = new PromptPoints({ present: (q) => shown.push(q), onYes, items })
    prompts.setLive(['zoo-button'])
    const b = PROMPT_POINTS['zoo-button']
    prompts.update({ x: b.x, y: b.y, z: b.z })
    return { shown, onYes, prompts, route }
  }

  it('the button carries the note', () => {
    expect(PROMPT_POINTS['zoo-button'].note).toBe(ZOO_NOTE)
    expect(ITEMS[ZOO_NOTE].text).toMatch(/agreed/i)
    expect(ITEMS[ZOO_NOTE].text).toMatch(/safe/i)
    expect(ITEMS[ZOO_NOTE].text).toMatch(/press/i)
  })

  it('first E opens the note (hint: read the note); only after it is read does E offer the stop', () => {
    const { shown, onYes, prompts, route } = zooButton()
    expect(prompts.reach!.prompt).toMatch(/note/i)
    expect(prompts.trigger()).toBe(true)
    expect(shown[0].choiceId).toBe(`${ITEM_PREFIX}${ZOO_NOTE}`)
    expect(route(shown[0], 0)).toBe('handled')
    expect(onYes).not.toHaveBeenCalled()
    const b = PROMPT_POINTS['zoo-button']
    prompts.update({ x: b.x, y: b.y, z: b.z })
    expect(prompts.reach!.prompt).toBe(b.prompt)
    prompts.trigger()
    expect(shown[1].choiceId).toBe('pt:zoo-button')
    route(shown[1], 0)
    expect(onYes).toHaveBeenCalledWith('zoo-button')
  })

  it('KNOWN NEGATIVE: a stale stop answer before the note is read does nothing', () => {
    const { onYes, prompts } = zooButton()
    expect(prompts.answer('pt:zoo-button', 0)).toBe(true)
    expect(onYes).not.toHaveBeenCalled()
  })
})

describe('O96 / Q53 [assumed], N1: the Doctor\'s goals, the bed, then the music for the Concert at the meeting', () => {
  const L = { text: 'agreed?', closing: 'You may walk.' }
  function setup(o: Partial<OpeningDayOptions> = {}) {
    const doc = { feet: [0, 13, 0] as [number, number, number], face: vi.fn(), bow: vi.fn(), reschedule: vi.fn() }
    const say = vi.fn()
    const day = new OpeningDay({
      story: { say: vi.fn() },
      say,
      interview: () => ({ isActive: true, counts: { yes: 3 }, goal: 3, heard: () => [], has: () => true }),
      body: () => doc,
      doctor: () => 'doc',
      lab: () => ['doc'],
      doctorLines: [L],
      doctorTitle: 'Doctor Brandt',
      afterwards: { volume: 'room-se-b', at: [21, 13, -39], dwell: [1e6, 1e6] },
      him: () => ({ x: 1, z: 1 }),
      ...o,
    })
    day.episodeStarted('Opening')
    return { day, doc, say }
  }

  it('KNOWN POSITIVE: no goal during the Opening', () => {
    expect(setup().day.goal).toBeNull()
  })

  it('N1: her last line at the end of the Opening sends him to bed; the first roam shows it', () => {
    const { day, doc } = setup()
    const lines = day.complete()
    expect(last(lines)).toEqual({ speaker: 'Doctor Brandt', text: BED_GOAL.given })
    expect(BED_GOAL.given).toMatch(/bed/i)
    expect(BED_GOAL.given).toMatch(/tomorrow/i)
    day.breakStarted('Opening')
    expect(day.goal).toBe(BED_GOAL.hint)
    // She holds for her closing line, the goal line and the mode line.
    expect(doc.reschedule.mock.calls[0][0][0].dwell[0]).toBeGreaterThan(0)
  })

  it('N1: the Zoo morning clears the bed; the meeting after the Zoo gives the music; the Concert clears it; KNOWN NEGATIVE: other breaks set nothing', () => {
    const { day, say } = setup()
    day.breakStarted('Reception')
    expect(day.goal).toBeNull()
    expect(say).not.toHaveBeenCalled()
    day.breakStarted('Opening') // also when the Opening ended without the interview (N)
    expect(day.goal).toBe(BED_GOAL.hint)
    day.episodeStarted('Zoo')
    expect(day.goal).toBeNull()
    day.breakStarted('Zoo')
    expect(say).toHaveBeenCalledWith([{ speaker: 'Doctor Brandt', text: CONCERT_GOAL.given }])
    expect(CONCERT_GOAL.given).toMatch(/music room/i)
    expect(CONCERT_GOAL.given).toMatch(/Concert/)
    expect(day.goal).toBe(CONCERT_GOAL.hint)
    day.episodeStarted('Reception')
    expect(day.goal).toBe(CONCERT_GOAL.hint)
    day.episodeStarted('Concert')
    expect(day.goal).toBeNull()
  })
})
