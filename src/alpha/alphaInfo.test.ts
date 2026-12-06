/**
 * Alpha tester surface (A4, alpha gap 2026-12-06). House rule: each check first meets a planted defect and fails there.
 */
import { describe, expect, it } from 'vitest'
import { ACTIONS, KeyBindings, keyLabel } from '@/input/keyBindings'
import {
  CONTROLS_SEEN_KEY,
  FEEDBACK_URL,
  GAME_TITLE,
  controlsCardRows,
  formatBuildId,
  markControlsSeen,
  shouldShowControls,
} from './alphaInfo'

const mem = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }
}

describe('controls card reads the live bindings', () => {
  const keysOf = (rows: ReturnType<typeof controlsCardRows>) => rows.flatMap((g) => g.rows.map((r) => `${r.label}=${r.key}`))

  it('planted defect first: a card frozen at the defaults misses a rebound key', () => {
    const b = new KeyBindings(mem())
    const frozen = controlsCardRows(new KeyBindings(mem()).all())
    b.set('interact', 'g')
    expect(keysOf(frozen)).not.toContain(`${ACTIONS.find((a) => a.id === 'interact')!.label}=G`)
  })

  it('shows every player action with its current key, and no Dev action', () => {
    const b = new KeyBindings(mem())
    b.set('interact', 'g')
    const rows = controlsCardRows(b.all())
    const shown = keysOf(rows)
    for (const a of ACTIONS.filter((x) => x.group !== 'Dev')) expect(shown).toContain(`${a.label}=${keyLabel(b.get(a.id))}`)
    expect(shown).toContain(`${ACTIONS.find((a) => a.id === 'interact')!.label}=G`)
    for (const a of ACTIONS.filter((x) => x.group === 'Dev')) expect(shown.some((s) => s.startsWith(`${a.label}=`))).toBe(false)
  })

  it('lists the fixed keys: Esc for the menu, digits for dialogue answers', () => {
    const fixed = controlsCardRows(new KeyBindings(mem()).all()).find((g) => g.group === 'Fixed')
    expect(fixed?.rows.map((r) => r.key)).toEqual(expect.arrayContaining(['Esc', '1 – 9']))
  })
})

describe('controls card on first entry only', () => {
  it('planted defect first: without the stored flag a returning player sees it again', () => {
    const s = mem()
    markControlsSeen({ setItem: () => {} }) // a write that goes nowhere
    expect(shouldShowControls(s)).toBe(true)
  })

  it('shows on first entry, not after dismissal; survives a blocked storage', () => {
    const s = mem()
    expect(shouldShowControls(s)).toBe(true)
    markControlsSeen(s)
    expect(s.m.get(CONTROLS_SEEN_KEY)).toBeTruthy()
    expect(shouldShowControls(s)).toBe(false)
    const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(shouldShowControls(blocked)).toBe(true)
    expect(() => markControlsSeen(blocked)).not.toThrow()
  })
})

describe('tester-facing constants', () => {
  it('title and feedback channel (owner-approved repo name; issues page is the default)', () => {
    expect(GAME_TITLE).toBe('Own Opus')
    expect(FEEDBACK_URL).toMatch(/^https:\/\/github\.com\/komogortev\/own-opus\/issues$/)
  })
})

describe('build id', () => {
  it('short sha and date; a missing sha reads as a local build, never blank', () => {
    expect(formatBuildId({ sha: '10f981d1cb7bae771372979fe72ef4f75c12f3eb', date: '2026-12-06', dirty: false })).toBe('10f981d · 2026-12-06')
    expect(formatBuildId({ sha: 'abcdef1234', date: '2026-12-06', dirty: true })).toBe('abcdef1+ · 2026-12-06')
    expect(formatBuildId({ sha: '', date: '2026-12-06', dirty: false })).toBe('local · 2026-12-06')
  })
})
