// @vitest-environment happy-dom
/**
 * The dialogue bar (dialogue pass 2026-12-05, Q63): one bar at the bottom carries questions, spoken lines and barks
 * in large type; the advance keys and the history key; buttons never take focus; above the melody keyboard.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { ChoiceDialog } from '@/episodes/choiceDialog'
import type { ChoicePresentedPayload } from '@/narrative/engine/types'
import { BAR_TYPE } from './dialogueBar'
import { mountDialogue } from './dialogue'

const q = (n = 2): ChoicePresentedPayload =>
  ({ choiceId: 'lab:director:1', speakerId: 'Doctor Brandt', prompt: 'Stay up here. Agreed?', options: Array.from({ length: n }, (_, i) => ({ index: i, text: `option ${i + 1}` })) }) as ChoicePresentedPayload

let t = 0
const container = document.createElement('div')
function setup(o: { melodyOpen?: boolean } = {}) {
  container.replaceChildren()
  t = 0
  let advanced = 0
  const sent: number[] = []
  const dialog: ChoiceDialog = new ChoiceDialog({ submit: (s) => sent.push(s.payload.option), onChange: () => ui.render(), onAnswered: () => {} })
  const ui = mountDialogue(container, dialog, { now: () => t, melodyOpen: () => !!o.melodyOpen, onAdvance: () => advanced++ })
  const $ = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null
  return { dialog, ui, $, sent, advanced: () => advanced }
}
afterEach(() => container.replaceChildren())

describe('ui/dialogueBar', () => {
  it('a question sits in the bar at the bottom, in large type, with numbered options that never take focus', () => {
    const { dialog, $, sent } = setup()
    dialog.present(q(2))
    const bar = $('dialogue-bar')!
    expect(bar.style.display).toBe('block')
    expect(bar.style.bottom).not.toBe('')
    expect(bar.style.top).toBe('')
    expect($('dialogue-line')!.textContent).toBe('Stay up here. Agreed?')
    expect(parseFloat(getComputedStyle($('dialogue-line')!).fontSize || bar.style.font)).toBeGreaterThanOrEqual(20)
    expect(BAR_TYPE.line).toBeGreaterThanOrEqual(20)
    expect(BAR_TYPE.option).toBeGreaterThanOrEqual(18)
    const b = $('choice-option-2') as HTMLButtonElement
    expect(b.tabIndex).toBe(-1)
    expect(b.style.font).toContain(`${BAR_TYPE.option}px`)
    b.click()
    expect(sent).toEqual([1])
    expect(bar.style.display).toBe('none')
  })
  it('N2 (owner 2026-12-05): a line keeps its paragraphs; KNOWN NEGATIVE: a line without breaks wraps as before', () => {
    const { dialog, ui, $ } = setup()
    dialog.present({ ...q(2), prompt: 'Good morning.\n\nYou are Mr. Mozart.' })
    expect($('dialogue-line')!.style.whiteSpace).toBe('pre-line')
    expect($('dialogue-line')!.textContent).toBe('Good morning.\n\nYou are Mr. Mozart.')
    dialog.answer(0)
    ui.say('Doctor Brandt', 'One.\n\nTwo.')
    expect($('dialogue-line')!.style.whiteSpace).toBe('pre-line')
    expect($('dialogue-line')!.textContent).toBe('One.\n\nTwo.')
    expect($('dialogue-bar')!.style.height).toBe('') // no fixed height: the bar grows with the text
  })
  it('a spoken line waits for the advance key; the key goes to the voice queue too', () => {
    const { ui, $, advanced } = setup()
    ui.say('Doctor Brandt', 'You will compose for the Concert.')
    expect($('dialogue-line')!.textContent).toMatch(/Concert/)
    expect(ui.key('e', true)).toBe(false) // the held E that walked up is not a press
    expect(ui.key('w')).toBe(false) // movement passes
    expect(ui.key(' ')).toBe(true)
    expect(advanced()).toBe(1)
    expect($('dialogue-bar')!.style.display).toBe('none')
    expect(ui.key(' ')).toBe(false) // nothing waits: Space jumps again
  })
  it('a bark takes no key; an open question keeps its own keys', () => {
    const { ui, dialog } = setup()
    ui.say('Guard', 'Evening.', 'bark')
    expect(ui.key('enter')).toBe(false)
    ui.say('Doctor Brandt', 'A line.')
    dialog.present(q(1))
    expect(ui.key('enter')).toBe(false) // the dialog's CLOSE_KEYS, not the bar's advance
  })
  it('the history key toggles the last lines, also over a question; not while the melody keyboard has the keys', () => {
    const { ui, $, dialog } = setup()
    ui.say('Doctor Brandt', 'First.')
    ui.lines.advance()
    expect(ui.key('h')).toBe(true)
    expect($('dialogue-history')!.textContent).toContain('First.')
    dialog.present(q(2))
    expect(ui.key('h')).toBe(true)
    expect($('dialogue-history')).toBeNull()
    const m = setup({ melodyOpen: true })
    expect(m.ui.key('h')).toBe(false)
  })
  it('sits above the melody keyboard panel (z 5)', () => {
    const { $, dialog } = setup()
    dialog.present(q(2))
    expect(Number($('dialogue-bar')!.style.zIndex)).toBeGreaterThan(5)
  })
})

describe('ui/dialogue review fixes (2026-12-05)', () => {
  it('a held Space that advanced a line keeps its repeats (no jump after); the line advanced is passed on', () => {
    const got: string[] = []
    const c = document.createElement('div')
    const ui = mountDialogue(c, new ChoiceDialog({ submit: () => {} }), { now: () => 0, onAdvance: (l) => void got.push(l.text) })
    ui.say('Doctor Brandt', 'One.')
    expect(ui.key(' ')).toBe(true)
    expect(ui.key(' ', true)).toBe(true)
    expect(got).toEqual(['One.'])
    expect(ui.key('w')).toBe(false)
    expect(ui.key(' ', true)).toBe(false) // a new hold, nothing to read: the scene's again
    ui.dispose()
  })
})
