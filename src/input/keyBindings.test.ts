import { describe, expect, it } from 'vitest'
import { ACTIONS, KeyBindings, RESERVED_KEYS, STORAGE_KEY, keyLabel, layoutKey, type BindingStorage } from './keyBindings'
import { QWERTY_TWO_OCTAVES } from '@/narrative/melody'

function memory(init: Record<string, string> = {}): BindingStorage & { data: Record<string, string> } {
  const data = { ...init }
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => void (data[k] = v),
    removeItem: (k) => void delete data[k],
  }
}

describe('KeyBindings', () => {
  it('defaults: every action has its own key, none reserved, the melody toggle is not a note key', () => {
    const b = new KeyBindings()
    const keys = ACTIONS.map((a) => b.get(a.id))
    expect(new Set(keys).size).toBe(ACTIONS.length)
    for (const k of keys) expect(RESERVED_KEYS.has(k)).toBe(false)
    expect(QWERTY_TWO_OCTAVES[b.get('melody')]).toBeUndefined()
    expect(b.action('w')).toBe('forward')
    expect(b.action('j')).toBeUndefined()
  })

  it('interact is F (owner 2026-12-08: "move interact to f"); E is free; crowd speed has no key (menu only)', () => {
    const b = new KeyBindings()
    expect(b.get('interact')).toBe('f')
    expect(b.action('f')).toBe('interact')
    expect(b.action('e')).toBeUndefined()
    expect(ACTIONS.map((a) => a.id as string)).not.toContain('crowdSpeed')
  })

  it('a stored map naming the retired crowdSpeed keeps its other overrides (known negative: an unknown id drops the map)', () => {
    const s = memory({ [STORAGE_KEY]: JSON.stringify({ crowdSpeed: 'q', meditate: 'g' }) })
    expect(new KeyBindings(s).get('meditate')).toBe('g')
    const bad = memory({ [STORAGE_KEY]: JSON.stringify({ nonsense: 'q', meditate: 'g' }) })
    expect(new KeyBindings(bad).get('meditate')).toBe('m')
  })

  it('a map saved before the AR key, with Z given to another action, is kept; the AR switch takes a free letter', () => {
    const s = memory({ [STORAGE_KEY]: JSON.stringify({ tour: 'z', meditate: 'g' }) })
    const b = new KeyBindings(s)
    expect(b.get('tour')).toBe('z') // KNOWN POSITIVE (the first R1 build): the duplicate dropped the map, tour back on T
    expect(b.get('meditate')).toBe('g')
    expect(b.get('arView')).toBe('b')
    expect(new Set(Object.values(b.all())).size).toBe(ACTIONS.length)
  })

  it('P pauses the world; the cassette has no play key of its own (owner 2026-12-14: "cassette should interact normally through f")', () => {
    const b = new KeyBindings()
    expect(b.action('p')).toBe('pause') // KNOWN POSITIVE (before pause world): P was the cassette's play / stop
    expect(ACTIONS.map((a) => a.id as string)).not.toContain('cassettePlay')
    expect(b.get('cassetteRewind')).toBe('r')
  })

  it('a map saved with the cassette on its own key keeps its other overrides, and pause takes P; with P given away, a free letter', () => {
    const s = memory({ [STORAGE_KEY]: JSON.stringify({ cassettePlay: 'o', meditate: 'g' }) })
    const b = new KeyBindings(s)
    expect(b.get('meditate')).toBe('g')
    expect(b.get('pause')).toBe('p')
    const t = new KeyBindings(memory({ [STORAGE_KEY]: JSON.stringify({ tour: 'p' }) }))
    expect(t.get('tour')).toBe('p')
    expect(t.get('pause')).not.toBe('p')
    expect(QWERTY_TWO_OCTAVES[t.get('pause')]).toBeUndefined() // KNOWN POSITIVE (first build): the first free letter, b, a note key
    expect(new Set(Object.values(t.all())).size).toBe(ACTIONS.length)
  })

  it('the pause may not go on a melody note key (the shell would take the note from the open keyboard)', () => {
    const b = new KeyBindings(memory())
    expect(b.set('pause', 'b').ok).toBe(false)
    expect(b.set('pause', 'o').ok).toBe(true)
    expect(b.set('jump', 'o')).toEqual({ ok: true, swapped: 'pause' }) // the pause takes Space: no note
    expect(b.get('pause')).toBe(' ')
  })

  it('rebinds, persists only the overrides, and a fresh instance reads them back', () => {
    const s = memory()
    const b = new KeyBindings(s)
    let changes = 0
    b.subscribe(() => changes++)
    expect(b.set('meditate', 'g')).toEqual({ ok: true })
    expect(b.action('g')).toBe('meditate')
    expect(b.action('m')).toBeUndefined()
    expect(JSON.parse(s.data[STORAGE_KEY])).toEqual({ meditate: 'g' })
    expect(changes).toBe(1)
    expect(new KeyBindings(s).get('meditate')).toBe('g')
  })

  it('a key another action holds is swapped, so no action is left without a key', () => {
    const b = new KeyBindings(memory())
    expect(b.set('forward', 'arrowup')).toEqual({ ok: true, swapped: 'tiltUp' })
    expect(b.get('forward')).toBe('arrowup')
    expect(b.get('tiltUp')).toBe('w')
  })

  it('KNOWN NEGATIVE: reserved keys and a note key for the melody toggle are refused and change nothing', () => {
    const s = memory()
    const b = new KeyBindings(s)
    for (const k of ['escape', '1', '0', 'enter', 'backspace', '/']) expect(b.set('jump', k).ok).toBe(false)
    expect(b.set('melody', 'z').ok).toBe(false) // z plays C4
    // The swap would hand the toggle a note key the other way round: meditate holds m (B4 on the melody keyboard).
    expect(b.set('meditate', 'k').ok).toBe(false)
    expect(b.get('meditate')).toBe('m')
    b.set('meditate', 'g')
    expect(b.get('melody')).toBe('k')
    expect(b.get('jump')).toBe(' ')
    expect(Object.keys(JSON.parse(s.data[STORAGE_KEY]))).toEqual(['meditate'])
  })

  it('KNOWN NEGATIVE: a corrupt or conflicting stored map falls back to the defaults and is dropped', () => {
    for (const raw of ['{not json', '{"forward":"s"}', '{"nope":"q"}', '{"jump":"escape"}', '{"melody":"z","visitors":"k"}']) {
      const s = memory({ [STORAGE_KEY]: raw })
      const b = new KeyBindings(s)
      expect(b.get('forward')).toBe('w')
      expect(b.get('melody')).toBe('k')
      expect(s.data[STORAGE_KEY]).toBeUndefined()
    }
  })

  it('reset restores the defaults and clears storage', () => {
    const s = memory()
    const b = new KeyBindings(s)
    b.set('run', 'q')
    b.reset()
    expect(b.get('run')).toBe('shift')
    expect(s.data[STORAGE_KEY]).toBeUndefined()
  })
})

describe('layoutKey and keyLabel', () => {
  it('reads the physical key for letters and digits, the key name otherwise', () => {
    expect(layoutKey({ key: 'я', code: 'KeyZ' })).toBe('z')
    expect(layoutKey({ key: '@', code: 'Digit2' })).toBe('2')
    expect(layoutKey({ key: ' ', code: 'Space' })).toBe(' ')
    expect(layoutKey({ key: 'Shift', code: 'ShiftLeft' })).toBe('shift')
    expect(layoutKey({ key: 'ArrowUp' })).toBe('arrowup')
  })

  it('shows keys readably', () => {
    expect(keyLabel(' ')).toBe('Space')
    expect(keyLabel('arrowleft')).toBe('←')
    expect(keyLabel('w')).toBe('W')
    expect(keyLabel('pagedown')).toBe('Pagedown')
  })
})
