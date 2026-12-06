/**
 * Choice dialog, headless (EPISODES §4g). Each check is a function run twice: against the real
 * ChoiceDialog (known positive, must pass) and against a planted defect (must fail), so a check that
 * cannot fail is caught. The last block drives the real ReactionEngine with the PLACEHOLDER sample pack.
 */
import { describe, expect, it } from 'vitest'
import { ReactionEngine } from '@/narrative/engine/ReactionEngine'
import { NARRATIVE_EVENTS, type ChoicePresentedPayload } from '@/narrative/engine/types'
import { COUNTERS, counter, createState, npc } from '@/narrative/store'
import { SAMPLE_CHOICES, SAMPLE_ENTRIES, SAMPLE_MOTIFS, SAMPLE_NPCS as N } from '@/narrative/content/samplePack'
import { ChoiceDialog, autoChoiceParam, type ChoiceDialogOptions, type ChoiceMadeStimulus } from './choiceDialog'

const payload = (id: string, n = 3, speakerId = 'npc.x'): ChoicePresentedPayload => ({
  choiceId: id,
  speakerId,
  prompt: `[placeholder] ${id}`,
  options: Array.from({ length: n }, (_, index) => ({ index, text: `[placeholder] ${index}` })),
})

type Make = (o: ChoiceDialogOptions) => ChoiceDialog

// ── Planted defects ──
/** Sends option 0 whatever was picked (the old auto-answer behaviour). */
class AlwaysZero extends ChoiceDialog {
  override answer(_i: number): boolean { return super.answer(0) }
}
/** A second choice replaces the one on screen instead of queueing. */
class Overwrites extends ChoiceDialog {
  override present(p: ChoicePresentedPayload): void {
    if (this.open) (this as unknown as { queue: ChoicePresentedPayload[] }).queue[0] = p
    else super.present(p)
  }
}
/** Teardown forgets to drop the queue: input stays captured. */
class KeepsOpen extends ChoiceDialog {
  override dispose(): void {}
}
/** Non-digit keys fall through to movement while open. */
class LeaksKeys extends ChoiceDialog {
  override handleKey(key: string): boolean { return /^[1-9]$/.test(key) ? super.handleKey(key) : false }
}

const real: Make = (o) => new ChoiceDialog(o)

/** present → answer(1) by key '2' → exactly one choice_made with option 1, addressed to the speaker. */
function checkAnswer(make: Make): string | null {
  const sent: ChoiceMadeStimulus[] = []
  const d = make({ submit: (s) => sent.push(s) })
  d.present(payload('c1', 3, 'npc.handler'))
  if (!d.open) return 'not open after present'
  d.handleKey('2')
  if (sent.length !== 1) return `sent ${sent.length}`
  const s = sent[0]
  if (s.entityId !== 'npc.handler' || s.payload.choiceId !== 'c1' || s.payload.option !== 1) return `wrong stimulus ${JSON.stringify(s)}`
  if (d.open) return 'still open after answer'
  return null
}

/** A second present while open queues behind the first; answers go out in order. */
function checkQueue(make: Make): string | null {
  const sent: ChoiceMadeStimulus[] = []
  const d = make({ submit: (s) => sent.push(s) })
  d.present(payload('first'))
  d.present(payload('second'))
  if (d.current?.choiceId !== 'first') return `on screen: ${d.current?.choiceId}`
  if (d.queued !== 1) return `queued ${d.queued}`
  d.answer(2)
  if ((d.current as ChoicePresentedPayload | null)?.choiceId !== 'second') return `after first answer: ${d.current?.choiceId}`
  d.answer(0)
  const got = sent.map((s) => `${s.payload.choiceId}:${s.payload.option}`).join(',')
  return got === 'first:2,second:0' ? null : `sent ${got}`
}

/** While open every key is consumed (no movement leak); dispose releases input and drops the queue. */
function checkInputRelease(make: Make): string | null {
  const sent: ChoiceMadeStimulus[] = []
  const d = make({ submit: (s) => sent.push(s) })
  if (d.handleKey('w')) return 'closed dialog consumed a key'
  d.present(payload('a'))
  d.present(payload('b'))
  for (const k of ['w', 'a', 's', 'd', ' ', 'shift', 'n', '9']) if (!d.handleKey(k)) return `key "${k}" leaked while open`
  if (sent.length) return 'an out-of-range key answered'
  d.dispose()
  if (d.capturesInput || d.open) return 'still capturing input after dispose'
  if (d.handleKey('w')) return 'consumed a key after dispose'
  d.present(payload('late'))
  return d.open ? 'opened after dispose' : null
}

describe('ChoiceDialog — checks against the real controller and planted defects', () => {
  it('answer: the chosen option index reaches choice_made', () => {
    expect(checkAnswer(real)).toBeNull()
    expect(checkAnswer((o) => new AlwaysZero(o))).toMatch(/wrong stimulus/)
  })
  it('a second choice queues instead of overwriting', () => {
    expect(checkQueue(real)).toBeNull()
    expect(checkQueue((o) => new Overwrites(o))).not.toBeNull()
  })
  it('input: captured while open, released by dispose', () => {
    expect(checkInputRelease(real)).toBeNull()
    expect(checkInputRelease((o) => new KeepsOpen(o))).toMatch(/after dispose/)
    expect(checkInputRelease((o) => new LeaksKeys(o))).toMatch(/leaked/)
  })
  it('onChange fires on open and on close (the overlay re-renders)', () => {
    let changes = 0
    const d = new ChoiceDialog({ submit: () => {}, onChange: () => changes++ })
    d.present(payload('a'))
    d.answer(0)
    expect(changes).toBe(2)
  })
})

describe('auto-answer fallback (?autoChoice=n)', () => {
  it('parses the query param; absent or junk → no auto-answer', () => {
    expect(autoChoiceParam('?autoChoice=0')).toBe(0)
    expect(autoChoiceParam('?x=1&autoChoice=2')).toBe(2)
    expect(autoChoiceParam('')).toBeUndefined()
    expect(autoChoiceParam('?autoChoice=')).toBeUndefined()
    expect(autoChoiceParam('?autoChoice=-1')).toBeUndefined()
    expect(autoChoiceParam('?autoChoice=a')).toBeUndefined()
  })
  it('answers on a microtask without opening; clamps to the last option', async () => {
    const sent: ChoiceMadeStimulus[] = []
    const d = new ChoiceDialog({ submit: (s) => sent.push(s), autoAnswer: 5 })
    d.present(payload('auto', 3))
    expect(d.open).toBe(false)
    expect(sent).toEqual([])
    await Promise.resolve()
    expect(sent.map((s) => s.payload.option)).toEqual([2])
  })
})

describe('ChoiceDialog on the real engine (PLACEHOLDER sample pack)', () => {
  /** The handler's P1 choice, presented by the pack's own entry; `submit` may be planted to drop. */
  function rig(drop = false) {
    const engine = new ReactionEngine({ state: createState({ mode: 'easy', substrate: 'clone' }), motifs: SAMPLE_MOTIFS })
    engine.registerAll(SAMPLE_ENTRIES)
    const d = new ChoiceDialog({ submit: (s) => { if (!drop) engine.emitStimulus(s) } })
    engine.on(NARRATIVE_EVENTS.CHOICE_PRESENTED, (p) => d.present(p as ChoicePresentedPayload))
    engine.state.visit = { type: 'resident', index: 0 }
    npc(engine.state, N.pilot).threadStage = 1
    engine.emitStimulus({ type: 'proximity_enter', entityId: N.handler, sourceId: 'player' })
    return { engine, d }
  }

  it('reply B (key 2) records the himself stance and applies its effect', () => {
    const { engine, d } = rig()
    expect(d.current?.choiceId).toBe(SAMPLE_CHOICES.handlerP1)
    // easy mode shows stance hints: the payload carries them, so the overlay shows them.
    expect(d.current?.options.map((o) => o.stance)).toEqual(['expected', 'himself', 'evasive'])
    d.handleKey('2')
    expect(counter(engine.state, COUNTERS.stance('himself'))).toBe(1)
    expect(counter(engine.state, COUNTERS.stance('expected'))).toBe(0)
    expect(npc(engine.state, N.handler).relationship).toBe(1)
    expect(engine.state.pendingChoice).toBeNull()
  })

  it('planted: a dialog that never submits leaves the choice pending', () => {
    const { engine, d } = rig(true)
    d.handleKey('2')
    expect(counter(engine.state, COUNTERS.stance('himself'))).toBe(0)
    expect(engine.state.pendingChoice?.choiceId).toBe(SAMPLE_CHOICES.handlerP1)
  })
})

describe('ChoiceDialog.withdraw (a choice whose asker is gone)', () => {
  it('takes back matching queued choices, keeps the rest, and re-renders when the one on screen changed', () => {
    let changes = 0
    const d = new ChoiceDialog({ submit: () => {}, onChange: () => changes++ })
    const mk = (id: string) => ({ choiceId: id, speakerId: 's', prompt: 'p', options: [{ index: 0, text: 'Yes' }] })
    d.present(mk('lab:a'))
    d.present(mk('x'))
    d.present(mk('lab:b'))
    const before = changes
    expect(d.withdraw((c) => c.choiceId.startsWith('lab:'))).toBe(2)
    expect(d.current?.choiceId).toBe('x')
    expect(d.queued).toBe(0)
    expect(changes).toBe(before + 1)
    expect(d.withdraw((c) => c.choiceId.startsWith('lab:'))).toBe(0)
  })
})
