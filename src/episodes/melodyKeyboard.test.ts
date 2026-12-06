// @vitest-environment happy-dom
/**
 * The melody keyboard, headless: real KeyboardEvents dispatched on document.body, the keyboard capturing on
 * window, the Station scene's own listener stood in by a bubble listener on window (as in StationModule).
 * House rule: every check is first run against a planted defect and must fail there.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { MelodyRecorder, QWERTY_TWO_OCTAVES } from '@/narrative/melody'
import { createState, type NarrativeState, type Note } from '@/narrative/store'
import { MELODY_TOGGLE_KEY, MelodyKeyboard, layoutKey } from './melodyKeyboard'
import { CONFIRM_SILENCE_LINE, mountMelodyKeyboard } from './melodyKeyboardView'

let now = 0
const codeOf = (k: string) => (/^[a-z]$/.test(k) ? `Key${k.toUpperCase()}` : /^[0-9]$/.test(k) ? `Digit${k}` : k)
function press(type: 'keydown' | 'keyup', key: string, t: number, extra: KeyboardEventInit = {}): KeyboardEvent {
  now = t
  const e = new KeyboardEvent(type, { key, code: codeOf(key), bubbles: true, cancelable: true, ...extra })
  document.body.dispatchEvent(e)
  return e
}
const tap = (key: string, t0: number, t1: number) => { press('keydown', key, t0); press('keyup', key, t1) }

/** The scene's listener: what the Station scene would hear (bubble phase on window). */
function sceneEar() {
  const heard: string[] = []
  const fn = (e: Event) => heard.push((e as KeyboardEvent).key.toLowerCase())
  window.addEventListener('keydown', fn)
  return { heard, off: () => window.removeEventListener('keydown', fn) }
}

const opened: MelodyKeyboard[] = []
function keyboard(state: NarrativeState, extra: Partial<ConstructorParameters<typeof MelodyKeyboard>[0]> = {}) {
  const kb = new MelodyKeyboard({ state: () => state, clock: () => now, ...extra })
  opened.push(kb)
  return kb
}
afterEach(() => { opened.splice(0).forEach((kb) => kb.close(now)) })

/** A short phrase: z (C4) 0–0.5, x (D4) 0.52–0.98 (off-grid), q (C5) 1.01–1.24. */
function playPhrase(kb: MelodyKeyboard) {
  kb.open(window)
  tap('z', 10.0, 10.5)
  tap('x', 10.52, 10.98)
  tap('q', 11.01, 11.24)
  press('keydown', 'Enter', 11.3)
}
const PHRASE: Note[] = [
  { pitch: 60, t: 0, dur: 0.5 },
  { pitch: 62, t: 0.5, dur: 0.5 },
  { pitch: 72, t: 1.0, dur: 0.25 },
]

describe('melody keyboard: down/up → quantised notes in the opus', () => {
  const check = (s: NarrativeState) => JSON.stringify(s.opus.userMelody) === JSON.stringify({ notes: PHRASE, mode: 'add' })

  it('planted defect first: a keymap one semitone off fails the check', () => {
    const shifted = Object.fromEntries(Object.entries(QWERTY_TWO_OCTAVES).map(([k, p]) => [k, p + 1]))
    const s = createState({ mode: 'normal' })
    playPhrase(keyboard(s, { keymap: shifted }))
    expect(check(s)).toBe(false)
  })

  it('known positive: the phrase lands quantised, logged, and the take is cleared', () => {
    const s = createState({ mode: 'normal' })
    const kb = keyboard(s)
    playPhrase(kb)
    expect(check(s)).toBe(true)
    expect(s.log.slice(-2)).toMatchObject([{ kind: 'melody', label: 'add' }, { kind: 'branch', label: 'B14:melody' }])
    expect(kb.take()).toEqual([])
    expect(kb.lastSaved).toEqual({ count: 3, mode: 'add' })
  })

  it('an empty take is recorded as silence; `/` switches to replace', () => {
    const s = createState({ mode: 'normal' })
    const kb = keyboard(s)
    kb.open(window)
    press('keydown', 'Enter', 1)
    expect(s.opus.userMelody).toMatchObject({ notes: [], mode: 'add' })
    expect(s.log).toMatchObject([{ kind: 'melody' }, { kind: 'branch', label: 'B14:silence' }])
    press('keydown', '/', 2)
    tap('m', 3, 3.25)
    press('keydown', 'Enter', 4)
    expect(s.opus.userMelody).toEqual({ mode: 'replace', notes: [{ pitch: 71, t: 0, dur: 0.25 }] })
  })
})

describe('melody keyboard: silence over a saved melody asks first (owner 2026-12-04)', () => {
  const enter = (t: number) => press('keydown', 'Enter', t)

  it('a second Enter right after saving keeps the melody and asks; the next Enter records the silence', () => {
    const s = createState({ mode: 'normal' })
    const kb = keyboard(s)
    playPhrase(kb)
    enter(12)
    expect(s.opus.userMelody?.notes).toEqual(PHRASE)
    expect(kb.confirmingSilence).toBe(true)
    expect(kb.lastSaved).toEqual({ count: 3, mode: 'add' })
    enter(13)
    expect(s.opus.userMelody?.notes).toEqual([])
    expect(kb.confirmingSilence).toBe(false)
  })

  for (const [name, key] of [['Backspace', 'Backspace'], ['/', '/'], ['an unbound key', 'p'], ['closing', MELODY_TOGGLE_KEY], ['Escape', 'Escape']] as const) {
    it(`${name} drops the question: the next Enter asks again`, () => {
      const s = createState({ mode: 'normal' })
      const kb = keyboard(s)
      playPhrase(kb)
      enter(12)
      press('keydown', key, 13)
      expect(kb.confirmingSilence).toBe(false)
      kb.open(window)
      enter(14)
      expect(s.opus.userMelody?.notes).toEqual(PHRASE)
      expect(kb.confirmingSilence).toBe(true)
    })
  }

  it('a new take with notes saves at once, and silence over silence does not ask', () => {
    const s = createState({ mode: 'normal' })
    const kb = keyboard(s)
    playPhrase(kb)
    enter(12)
    tap('m', 13, 13.25)
    enter(14)
    expect(s.opus.userMelody?.notes.map((n) => n.pitch)).toEqual([71])
    enter(15)
    enter(16)
    enter(20)
    expect(s.opus.userMelody?.notes).toEqual([])
    expect(kb.confirmingSilence).toBe(false)
  })

  it('the screen shows the question while it is open', () => {
    const c = document.createElement('div')
    const s = createState({ mode: 'normal' })
    const m = mountMelodyKeyboard(c, { state: () => s })
    opened.push(m.keyboard)
    m.keyboard.open(window)
    press('keydown', 'z', 1)
    press('keyup', 'z', 1.5)
    press('keydown', 'Enter', 2)
    expect(c.textContent).not.toContain(CONFIRM_SILENCE_LINE)
    press('keydown', 'Enter', 3)
    expect(c.textContent).toContain(CONFIRM_SILENCE_LINE)
    press('keydown', 'Backspace', 4)
    expect(c.textContent).not.toContain(CONFIRM_SILENCE_LINE)
  })

  // Owner playthrough 2026-12-04, twice: "how do I get out?", "too much text, no UI". A close button he can click
  // (the pointer may be locked, and the browser takes Escape to release it), and a legend of two short lines.
  it('a close button closes it, and the legend is two short lines', () => {
    const c = document.createElement('div')
    const s = createState({ mode: 'normal' })
    const m = mountMelodyKeyboard(c, { state: () => s })
    opened.push(m.keyboard)
    m.keyboard.open(window)
    const legend = (c.querySelector('[data-testid=melody-legend]')?.textContent ?? '').split(String.fromCharCode(10)).filter(Boolean)
    expect(legend.length).toBeLessThanOrEqual(2)
    for (const line of legend) expect(line.length).toBeLessThanOrEqual(60)
    const close = c.querySelector('[data-testid=melody-close]') as HTMLButtonElement | null
    expect(close).not.toBeNull()
    close!.click()
    expect(m.keyboard.isOpen).toBe(false)
  })
})

describe('melody keyboard: overlapping keys', () => {
  const play = (kb: MelodyKeyboard) => {
    kb.open(window)
    press('keydown', 'z', 0)       // C4 held …
    press('keydown', 'c', 0.25)    // … E4 joins
    press('keydown', 'b', 0.5)     // … G4 joins: a chord
    press('keyup', 'z', 1.0)
    press('keyup', 'c', 1.0)
    press('keyup', 'b', 1.0)
    return kb.take()
  }
  const check = (take: Note[]) => JSON.stringify(take) === JSON.stringify([
    { pitch: 60, t: 0, dur: 1 }, { pitch: 64, t: 0.25, dur: 0.75 }, { pitch: 67, t: 0.5, dur: 0.5 },
  ])

  it('planted defect first: a monophonic recorder (a new key ends the held one) fails', () => {
    class Mono extends MelodyRecorder {
      override down(key: string, t: number) { this.release(t); super.down(key, t) }
    }
    expect(check(play(keyboard(createState({ mode: 'normal' }), { recorder: new Mono() })))).toBe(false)
  })

  it('known positive: three held keys make three overlapping notes', () => {
    expect(check(play(keyboard(createState({ mode: 'normal' }))))).toBe(true)
  })
})

describe('melody keyboard: key repeat is ignored', () => {
  const check = (take: Note[]) => take.length === 1 && take[0].t === 0 && take[0].dur === 1
  /** A recorder without its own repeat guard: a second down ends the note and starts another. */
  class Restarts extends MelodyRecorder {
    override down(key: string, t: number) { if (this.held().includes(key)) super.up(key, t); super.down(key, t) }
  }

  it('planted defect first: a recorder fed the repeats raw restarts the note', () => {
    const r = new Restarts()
    r.down('z', 0); r.down('z', 0.5); r.down('z', 0.53); r.up('z', 1)
    expect(check(r.notes())).toBe(false)
  })

  it('known positive: the keyboard drops `repeat` events, even over that recorder', () => {
    for (const recorder of [new MelodyRecorder(), new Restarts()]) {
      const kb = keyboard(createState({ mode: 'normal' }), { recorder })
      kb.open(window)
      press('keydown', 'z', 0)
      press('keydown', 'z', 0.5, { repeat: true })
      press('keydown', 'z', 0.53, { repeat: true })
      press('keyup', 'z', 1)
      expect(check(kb.take())).toBe(true)
      kb.close(2)
    }
  })

  it('known positive: repeats of a key held through Enter do not start a new note (the held-key check cannot see it)', () => {
    const s = createState({ mode: 'normal' })
    const kb = keyboard(s)
    kb.open(window)
    press('keydown', 'z', 0)
    press('keydown', 'Enter', 0.4)               // saves z, ending it at 0.4
    press('keydown', 'z', 0.5, { repeat: true }) // the key is still down: the browser keeps repeating
    press('keydown', 'z', 0.53, { repeat: true })
    press('keyup', 'z', 1)
    expect(s.opus.userMelody?.notes).toEqual([{ pitch: 60, t: 0, dur: 0.375 }])
    expect(kb.take()).toEqual([])
  })
})

describe('melody keyboard: closing mid-note ENDS the note at the close instant (kept, not committed)', () => {
  const play = (kb: MelodyKeyboard, s: NarrativeState) => {
    kb.open(window)
    tap('z', 0, 0.25)
    press('keydown', 'x', 0.5)
    press('keydown', MELODY_TOGGLE_KEY, 1.0)   // K closes while x is held
    press('keyup', 'x', 1.5)                    // its key-up arrives after the close
    return { take: kb.take(), stored: s.opus.userMelody }
  }
  const check = (r: { take: Note[]; stored: unknown }) =>
    JSON.stringify(r.take) === JSON.stringify([{ pitch: 60, t: 0, dur: 0.25 }, { pitch: 62, t: 0.5, dur: 0.5 }]) &&
    r.stored === undefined

  it('planted defect first: a close that drops held keys loses the note', () => {
    class Drops extends MelodyRecorder { override release() { /* planted: held keys are forgotten, not ended */ } }
    const s = createState({ mode: 'normal' })
    const kb = keyboard(s, { recorder: new Drops() })
    expect(check(play(kb, s))).toBe(false)
  })

  it('known positive: the held note ends at 1.0 s, the late key-up is ignored, nothing is committed', () => {
    const s = createState({ mode: 'normal' })
    const kb = keyboard(s)
    expect(check(play(kb, s))).toBe(true)
    expect(kb.isOpen).toBe(false)
    expect(kb.held()).toEqual([])
    // the take waits across reopen; Enter then commits it
    kb.open(window)
    press('keydown', 'Enter', 3)
    expect(s.opus.userMelody?.notes).toEqual([{ pitch: 60, t: 0, dur: 0.25 }, { pitch: 62, t: 0.5, dur: 0.5 }])
  })

  it('the window losing focus closes it the same way', () => {
    const kb = keyboard(createState({ mode: 'normal' }))
    kb.open(window)
    press('keydown', 'q', 0)
    now = 0.75
    window.dispatchEvent(new Event('blur'))
    expect(kb.isOpen).toBe(false)
    expect(kb.take()).toEqual([{ pitch: 72, t: 0, dur: 0.75 }])
  })
})

describe('melody keyboard: input capture', () => {
  it('planted defect first: a target that never removes listeners keeps swallowing after close', () => {
    const leaky = new EventTarget()
    leaky.removeEventListener = () => { /* planted: listeners leak */ }
    const kb = keyboard(createState({ mode: 'normal' }))
    kb.open(leaky)
    kb.close(0)
    let heard = 0
    leaky.addEventListener('keydown', () => heard++)
    const e = new KeyboardEvent('keydown', { key: 'w', code: 'KeyW', cancelable: true })
    leaky.dispatchEvent(e)
    expect(heard === 1 && !e.defaultPrevented).toBe(false)
  })

  it('known positive: while open the scene hears nothing (WASD included); after close it hears everything', () => {
    const ear = sceneEar()
    let opens = 0
    const kb = keyboard(createState({ mode: 'normal' }), { onOpen: () => opens++ })
    kb.open(window)
    expect(opens).toBe(1)                        // the scene clears its held movement keys here
    for (const k of ['w', 'a', 's', 'd', 'n', 'v', 't', 'c', ' ', 'p']) {
      const e = press('keydown', k, 1)
      expect(e.defaultPrevented).toBe(true)
      press('keyup', k, 1.1)
    }
    expect(ear.heard).toEqual([])
    press('keydown', MELODY_TOGGLE_KEY, 3)      // K closes; the closing K itself is not heard
    expect(ear.heard).toEqual([])
    const e = press('keydown', 'w', 4)
    expect(ear.heard).toEqual(['w'])
    expect(e.defaultPrevented).toBe(false)
    ear.off()
  })

  it('Escape closes the keyboard and keeps the press: the shell menu does not open over it (owner 2026-12-03)', () => {
    const ear = sceneEar()
    const kb = keyboard(createState({ mode: 'normal' }))
    kb.open(window)
    press('keydown', 'z', 0)
    const esc = press('keydown', 'Escape', 0.5)
    expect(ear.heard).toEqual([])
    expect(esc.defaultPrevented).toBe(true)
    expect(kb.isOpen).toBe(false)
    expect(kb.take()).toEqual([{ pitch: 60, t: 0, dur: 0.5 }])
    ear.off()
  })
})

describe('melody keyboard: a dialog over it takes the keys (STATE Broken, 2026-12-03)', () => {
  // Seen in the pane: New game → K → a choice presented → '2' recorded C♯5 and the dialog never heard it.
  it('outranked: digits, letters and Escape pass to the scene, nothing is recorded; back on top it records again', () => {
    const ear = sceneEar()
    let dialogOpen = true
    const kb = keyboard(createState({ mode: 'normal' }), { outranked: () => dialogOpen })
    kb.open(window)
    for (const k of ['1', '2', 'w', 'Escape']) {
      const e = press('keydown', k, 1)
      expect(e.defaultPrevented).toBe(false)
      press('keyup', k, 1.1)
    }
    expect(ear.heard).toEqual(['1', '2', 'w', 'escape'])
    expect(kb.isOpen).toBe(true)                // the keyboard waits under the dialog
    expect(kb.take()).toEqual([])
    dialogOpen = false
    tap('2', 2, 2.5)
    expect(kb.take()).toEqual([{ pitch: QWERTY_TWO_OCTAVES['2'], t: 2, dur: 0.5 }])
    expect(ear.heard).toEqual(['1', '2', 'w', 'escape'])
    ear.off()
  })

  it('a note held when the dialog opens still ends on its key-up (no stuck note)', () => {
    let dialogOpen = false
    const offs: number[] = []
    const kb = keyboard(createState({ mode: 'normal' }), { outranked: () => dialogOpen, onNote: (p, on) => { if (!on) offs.push(p) } })
    kb.open(window)
    press('keydown', 'z', 0)
    dialogOpen = true
    press('keyup', 'z', 0.5)
    expect(kb.held()).toEqual([])
    expect(offs).toEqual([60])
    expect(kb.take()).toEqual([{ pitch: 60, t: 0, dur: 0.5 }])
  })
})

describe('layoutKey: the physical key, not the character', () => {
  const check = (f: (e: { key: string; code?: string }) => string) =>
    f({ key: 'я', code: 'KeyZ' }) === 'z' && f({ key: '@', code: 'Digit2' }) === '2' && f({ key: 'Z', code: 'KeyZ' }) === 'z'

  it('planted defect first: reading `key` misses a Cyrillic layout and Shift+2', () => {
    expect(check((e) => e.key.toLowerCase())).toBe(false)
  })

  it('known positive', () => {
    expect(check(layoutKey)).toBe(true)
    expect(layoutKey({ key: 'Enter', code: 'Enter' })).toBe('enter')
  })
})
