/** The dialogue bar's lines (dialogue pass 2026-12-05): spoken lines wait for the reader; barks pass; a history. */
import { describe, expect, it } from 'vitest'
import { BARK_S, DialogueLines, HISTORY_MAX, lineLingerS } from './dialogueLines'

function setup() {
  let t = 0
  const lines = new DialogueLines({ now: () => t })
  return { lines, at: (s: number) => ((t = s), lines.tick(s)) }
}

describe('ui/dialogueLines', () => {
  it('a spoken line stays past the old 3.5 s toast until he advances it', () => {
    const { lines, at } = setup()
    lines.say('Doctor Brandt', 'You are a copy of a man who died in 1791.')
    at(3.6)
    at(10)
    expect(lines.current?.text).toMatch(/copy/)
    expect(lines.awaitsReader).toBe(true)
    expect(lines.advance()).toBe(true)
    expect(lines.current).toBeNull()
    expect(lines.advance()).toBe(false)
  })
  it('a line he never reads comes down after its linger cap, not before', () => {
    const { lines, at } = setup()
    const text = 'Stay up here. Agreed?'
    lines.say('Doctor Brandt', text)
    at(lineLingerS(text) - 0.1)
    expect(lines.current).not.toBeNull()
    at(lineLingerS(text))
    expect(lines.current).toBeNull()
  })
  it('a bark passes after BARK_S, takes no key, and never hides an unread spoken line', () => {
    const { lines, at } = setup()
    lines.say('Guard', 'Evening.', 'bark')
    expect(lines.awaitsReader).toBe(false)
    expect(lines.advance()).toBe(false)
    at(BARK_S)
    expect(lines.current).toBeNull()
    lines.say('Receptionist', 'You cannot leave, I am afraid.')
    lines.say('Guard', 'Evening.', 'bark')
    expect(lines.current?.speaker).toBe('Receptionist')
    expect(lines.history.map((h) => h.speaker)).toEqual(['Guard', 'Receptionist', 'Guard'])
  })
  it('keeps the last HISTORY_MAX lines, answers marked as his', () => {
    const { lines } = setup()
    for (let i = 0; i < HISTORY_MAX + 3; i++) lines.say('x', `line ${i}`)
    lines.answered('npc.doctor', 'Agreed?', 'Yes.')
    expect(lines.history).toHaveLength(HISTORY_MAX)
    expect(lines.history[lines.history.length - 1]).toEqual({ speaker: 'You', text: 'Yes.', mine: true })
    expect(lines.history[lines.history.length - 2]?.text).toBe('Agreed?')
  })
})

describe('ui/dialogueLines review fixes (2026-12-05)', () => {
  it('a notice said while a spoken line waits shows beside it for its own time, not swallowed', () => {
    const { lines, at } = setup()
    lines.say('Doctor Brandt', 'Listen.')
    lines.say('Motif', 'The window: outside', 'bark')
    expect(lines.current?.speaker).toBe('Doctor Brandt')
    expect(lines.aside?.text).toBe('The window: outside')
    at(BARK_S)
    expect(lines.aside).toBeNull()
    expect(lines.current?.speaker).toBe('Doctor Brandt')
  })
})
