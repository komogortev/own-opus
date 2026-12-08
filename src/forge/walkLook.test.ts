// @vitest-environment happy-dom
/** Owner L7: walk mode looks through the game's PointerLook (click locks, movement turns); inspect leaves the mouse to the orbit. */
import { describe, expect, it, vi } from 'vitest'
import type { LookSink } from '@/control/pointerLook'
import type { BenchMode } from './modes'
import { walkLook } from './walkLook'

const ptr = (el: HTMLElement, type: string, init: Record<string, number>) => {
  const e = new Event(type, { bubbles: true }) as Event & Record<string, number>
  Object.assign(e, init)
  el.dispatchEvent(e)
}

describe('forge walk look (L7)', () => {
  it('walk: a click asks for the lock and locked movement turns the view without a button held', () => {
    const canvas = document.createElement('canvas')
    const req = vi.fn()
    canvas.requestPointerLock = req as never
    document.body.appendChild(canvas)
    const sink: LookSink = { look: vi.fn(), zoom: vi.fn() }
    let mode: BenchMode = 'walk'
    const p = walkLook(canvas, () => mode, () => sink)
    ptr(canvas, 'pointerdown', { clientX: 0, clientY: 0 })
    ptr(canvas, 'pointerup', {})
    expect(req).toHaveBeenCalledTimes(1)
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => canvas })
    ptr(canvas, 'pointermove', { movementX: 7, movementY: -2, clientX: 0, clientY: 0 })
    expect(sink.look).toHaveBeenLastCalledWith(7, -2)
    // known negative: inspect mode, the same movement does not reach the walker, a click does not lock
    mode = 'inspect'
    ptr(canvas, 'pointermove', { movementX: 9, movementY: 9, clientX: 0, clientY: 0 })
    expect(sink.look).toHaveBeenCalledTimes(1)
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => null })
    ptr(canvas, 'pointerdown', { clientX: 0, clientY: 0 })
    expect(req).toHaveBeenCalledTimes(1)
    p.dispose()
    canvas.remove()
  })
})
