// @vitest-environment happy-dom
/**
 * Overlay stacking: a choice dialog presented while the melody keyboard is open must be drawn above it (seen in the
 * pane 2026-12-03: both at z-index 5, the keyboard mounted later, so its panel covered the question). The question
 * lives in the dialogue bar since the dialogue pass (2026-12-05).
 */
import { describe, expect, it } from 'vitest'
import { ChoiceDialog } from '@/episodes/choiceDialog'
import { mountDialogue } from './dialogue'
import { mountMelodyKeyboard } from '@/episodes/melodyKeyboardView'

describe('overlay stacking', () => {
  it('the dialogue bar sits above the melody keyboard panel, mounted in the Station order (dialog first)', () => {
    const container = document.createElement('div')
    const ui = mountDialogue(container, new ChoiceDialog({ submit: () => {} }))
    const kb = mountMelodyKeyboard(container, { state: () => undefined })
    const z = (id: string) => Number((container.querySelector(`[data-testid="${id}"]`) as HTMLElement).style.zIndex)
    expect(z('dialogue-bar')).toBeGreaterThan(z('melody-keyboard'))
    kb.dispose()
    ui.dispose()
  })
})
