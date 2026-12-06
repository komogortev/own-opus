// @vitest-environment happy-dom
/** O96 / Q53 `[assumed]`: his goal, one line in the HUD. Planted with the round 3 story tests. */
import { describe, expect, it, vi } from 'vitest'
import { mountGoalHint } from './goalHint'
import { CONCERT_GOAL } from '@/narrative/content/goals'

describe('goal hint', () => {
  it('the HUD goal hint shows the current goal and hides with none', () => {
    vi.useFakeTimers()
    const c = document.createElement('div')
    let goal: string | null = null
    const dispose = mountGoalHint(c, () => goal)
    const el = c.querySelector('[data-testid=goal-hint]') as HTMLElement
    expect(el.style.display).toBe('none')
    goal = CONCERT_GOAL.hint
    vi.advanceTimersByTime(1000)
    expect(el.style.display).not.toBe('none')
    expect(el.textContent).toContain(CONCERT_GOAL.hint)
    dispose()
    expect(c.querySelector('[data-testid=goal-hint]')).toBeNull()
    vi.useRealTimers()
  })
})
