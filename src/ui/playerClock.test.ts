// @vitest-environment happy-dom
/**
 * The player's clock (owner playthrough 2026-12-04, named twice: "I don't see the clock", "still see no clock"):
 * a game-sized digital clock in a bottom corner, read from the station clock. House rule: planted first.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountPlayerClock } from './playerClock'

afterEach(() => vi.useRealTimers())

describe('player clock', () => {
  it('shows the station time, follows it, and goes on dispose', () => {
    vi.useFakeTimers()
    const c = document.createElement('div')
    let label = 'Day 1 07:00'
    const dispose = mountPlayerClock(c, { label: () => label })
    const el = c.querySelector('[data-testid=player-clock]') as HTMLElement
    expect(el).not.toBeNull()
    expect(el.textContent).toContain('07:00')
    expect(el.textContent).toContain('Day 1')
    label = 'Day 1 07:05'
    vi.advanceTimersByTime(1000)
    expect(el.textContent).toContain('07:05')
    expect(el.style.bottom).not.toBe('')
    expect(parseInt(el.style.fontSize || '0', 10)).toBeGreaterThanOrEqual(20)
    dispose()
    expect(c.querySelector('[data-testid=player-clock]')).toBeNull()
  })
})
