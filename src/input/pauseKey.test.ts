import { describe, expect, it } from 'vitest'
import { KeyBindings } from './keyBindings'
import { routePauseKey, type PauseKeyState } from './pauseKey'

const b = new KeyBindings()
const at = (over: Partial<PauseKeyState> = {}): PauseKeyState => ({ paused: false, overlayOpen: false, inField: false, repeat: false, ...over })

describe('pause world: the shell routes P', () => {
  it('P toggles, running or paused; a held P repeats nothing', () => {
    expect(routePauseKey('p', at(), b)).toBe('toggle')
    expect(routePauseKey('p', at({ paused: true }), b)).toBe('toggle')
    expect(routePauseKey('p', at({ repeat: true }), b)).toBe('hold-back')
  })

  it('running, every other key reaches the scene (KNOWN NEGATIVE for the hold-back below)', () => {
    for (const k of ['w', 'f', ' ', 'r', 'tab', '1']) expect(routePauseKey(k, at(), b)).toBe('pass')
  })

  it('paused, looking keeps working (Tab, the arrows, the AR switch); acting and moving keys are held back', () => {
    for (const k of ['tab', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'z', 'escape']) expect(routePauseKey(k, at({ paused: true }), b)).toBe('pass')
    for (const k of ['w', 'a', 's', 'd', 'f', ' ', 'r', 'k', '1', 'm']) expect(routePauseKey(k, at({ paused: true }), b)).toBe('hold-back')
  })

  it('the menu, the controls card and a text field own the keyboard: P there is not the pause', () => {
    expect(routePauseKey('p', at({ overlayOpen: true }), b)).toBe('pass')
    expect(routePauseKey('p', at({ inField: true, paused: true }), b)).toBe('pass')
  })

  it('browser shortcuts pass, paused or not: Ctrl/Alt/Meta held, F1–F12 (review: F5 and Ctrl+R were held back)', () => {
    expect(routePauseKey('p', at({ modifier: true }), b)).toBe('pass')
    for (const k of ['r', 'l', 'f']) expect(routePauseKey(k, at({ paused: true, modifier: true }), b)).toBe('pass')
    for (const k of ['f5', 'f12']) expect(routePauseKey(k, at({ paused: true }), b)).toBe('pass')
    expect(routePauseKey('f', at({ paused: true }), b)).toBe('hold-back') // the interact key F is not F1–F12
  })

  it('a rebound pause key: the new key pauses, P is then just a key', () => {
    const r = new KeyBindings()
    expect(r.set('pause', 'o').ok).toBe(true)
    expect(routePauseKey('o', at(), r)).toBe('toggle')
    expect(routePauseKey('p', at(), r)).toBe('pass')
  })
})
