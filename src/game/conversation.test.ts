/** The conversation's people (dialogue pass 2026-12-05): who is held, and when they are let go. */
import { describe, expect, it } from 'vitest'
import { REOPEN_GRACE_S } from '@/player/DialogShot'
import { APPROACH_HOLD_S, Conversation } from './conversation'

function setup() {
  let t = 100
  const bodies = new Map<string, { held: boolean; hold(h: unknown): void }>()
  const body = (id: string) => {
    const b = { held: false, hold: (h: unknown) => void (b.held = h !== null) }
    bodies.set(id, b)
    return b
  }
  const cam = { talked: [] as string[], open: [] as boolean[], talkTo: (id: string) => void cam.talked.push(id), dialog: (o: boolean) => void cam.open.push(o) }
  const c = new Conversation({ cam, body: (id) => bodies.get(id), him: () => ({ x: 0, z: 0 }), now: () => t })
  return { c, body, bodies, cam, tick: (s: number) => ((t += s), c.step()) }
}

describe('game/conversation', () => {
  it('pressing E at a person holds them; with no dialog they are let go after APPROACH_HOLD_S', () => {
    const { c, body, cam, tick } = setup()
    const g = body('npc-6')
    c.approach('npc-6')
    expect(g.held).toBe(true)
    expect(cam.talked).toEqual(['npc-6'])
    tick(APPROACH_HOLD_S - 0.1)
    expect(g.held).toBe(true)
    tick(0.2)
    expect(g.held).toBe(false)
    expect(c.holding).toEqual([])
  })
  it('a line put to him holds the asker while the dialog is open and through the chain of questions', () => {
    const { c, body, cam, tick } = setup()
    const d = body('npc-1')
    c.asked('npc-1')
    c.dialog(true)
    tick(30)
    expect(d.held).toBe(true)
    c.dialog(false)
    tick(REOPEN_GRACE_S / 2)
    c.dialog(true) // the Doctor's next question
    tick(REOPEN_GRACE_S)
    expect(d.held).toBe(true)
    c.dialog(false)
    tick(REOPEN_GRACE_S + 0.01)
    expect(d.held).toBe(false)
    expect(cam.open).toEqual([true, false, true, false])
  })
  it('capture beat (Q65): the one who disabled him stays held after every dialog has closed, and the camera is told', () => {
    const { c, body, tick } = setup()
    const d = body('npc-1')
    const captured: string[] = []
    ;(c as unknown as { o: { cam: { capture(id: string): void } } }).o.cam.capture = (id) => void captured.push(id)
    c.asked('npc-1')
    c.dialog(true)
    c.dialog(false)
    c.capture('npc-1')
    tick(REOPEN_GRACE_S + APPROACH_HOLD_S + 600)
    expect(d.held).toBe(true)
    expect(captured).toEqual(['npc-1'])
    c.release() // the scene goes: let go after all
    expect(d.held).toBe(false)
  })
  it('KNOWN NEGATIVE: an unnamed asker (the end beats, off any body) holds nobody; a body that left is dropped', () => {
    const { c, body, bodies, tick } = setup()
    c.asked('')
    expect(c.holding).toEqual([])
    body('npc-2')
    c.approach('npc-2')
    bodies.delete('npc-2') // a shift change took the body
    tick(0.1)
    expect(c.holding).toEqual([])
  })
})

describe('game/conversation review fixes (2026-12-05)', () => {
  it('a body found riding the lift is let go of', () => {
    const { c, body, tick } = setup()
    const b = body('npc-9') as { held: boolean; hold(h: unknown): void; state?: string }
    c.approach('npc-9')
    b.state = 'lift-ride'
    tick(0.1)
    expect(b.held).toBe(false)
    expect(c.holding).toEqual([])
  })
})
