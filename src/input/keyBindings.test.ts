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
    expect(b.action('z')).toBeUndefined()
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
