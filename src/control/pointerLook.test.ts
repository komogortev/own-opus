/**
 * Back from the orbit view the mouse is captured again (owner 2026-12-08: "in tab mode ship doesnt rotate after mouse"):
 * going out releases the lock so the cursor is free there; coming in left it free, so plain movement turned nothing
 * until a click. Known positive: no capture while a choice dialog is open (the cursor must reach the options).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PointerLook } from './pointerLook'

function fakes(dialog = false) {
  const doc = { pointerLockElement: null as unknown, addEventListener: vi.fn(), removeEventListener: vi.fn(), exitPointerLock: vi.fn() }
  vi.stubGlobal('document', doc)
  const canvas = { addEventListener: vi.fn(), removeEventListener: vi.fn(), focus: vi.fn(), requestPointerLock: vi.fn(() => Promise.resolve()) }
  const look = new PointerLook({ canvas: canvas as unknown as HTMLCanvasElement, sink: () => undefined, dialogOpen: () => dialog })
  return { doc, canvas, look }
}

afterEach(() => vi.unstubAllGlobals())

describe('PointerLook.capture', () => {
  it('asks for the lock when the view comes back in', () => {
    const { canvas, look } = fakes()
    look.capture()
    expect(canvas.requestPointerLock).toHaveBeenCalledTimes(1)
  })

  it('KNOWN POSITIVE: not while a dialog is open, nor when already held', () => {
    const a = fakes(true)
    a.look.capture()
    expect(a.canvas.requestPointerLock).not.toHaveBeenCalled()
    const b = fakes()
    b.doc.pointerLockElement = b.canvas
    b.look.capture()
    expect(b.canvas.requestPointerLock).not.toHaveBeenCalled()
  })
})

describe('back from the orbit view where the lock is refused (owner 2026-12-13: "Click to steer", after "New line after Tab")', () => {
  function pane() {
    const docL: Record<string, () => void> = {}
    vi.stubGlobal('document', { pointerLockElement: null, addEventListener: (t: string, f: () => void) => (docL[t] = f), removeEventListener: vi.fn(), exitPointerLock: vi.fn() })
    ;(globalThis as unknown as { __docL: typeof docL }).__docL = docL
    const canL: Record<string, (e: unknown) => void> = {}
    const canvas = { addEventListener: (t: string, f: (e: unknown) => void) => (canL[t] = f), removeEventListener: vi.fn(), focus: vi.fn(), requestPointerLock: vi.fn(() => Promise.reject(new Error('refused'))), getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) }
    const looks: number[] = []
    const sink = { look: (dx: number) => looks.push(dx) }
    const look = new PointerLook({ canvas: canvas as unknown as HTMLCanvasElement, sink: () => sink as never, dialogOpen: () => false })
    docL['pointerlockerror']!() // the pane refuses the lock: hover look
    const move = () => canL['pointermove']!({ buttons: 0, movementX: 40, movementY: 0, clientX: 400, clientY: 300 })
    return { look, looks, move, canL }
  }

  it('plain movement turns nothing until a click; KNOWN POSITIVE: without the pause (the old return) one move turns her', () => {
    const old = pane()
    old.look.capture()
    old.move()
    expect(old.looks).toEqual([40]) // KNOWN POSITIVE: the hand on the way back turned her
    const now = pane()
    now.look.pauseHover()
    now.look.capture()
    now.move()
    expect(now.looks).toEqual([])
    expect(now.look.hoverPaused).toBe(true)
    now.canL['pointerdown']!({ button: 0, clientX: 400, clientY: 300 }) // the click
    now.canL['pointerup']?.({ type: 'pointerup', button: 0, clientX: 400, clientY: 300 })
    now.move()
    expect(now.look.hoverPaused).toBe(false)
    expect(now.looks).toEqual([40])
  })

  it('a lock granted later clears the pause (review: "Click to steer" stayed while the lock steered)', () => {
    const { look } = pane()
    look.pauseHover()
    expect(look.hoverPaused).toBe(true) // KNOWN POSITIVE: refused, it pauses
    const doc = document as unknown as { pointerLockElement: unknown }
    doc.pointerLockElement = (look as unknown as { o: { canvas: unknown } }).o.canvas
    ;(globalThis as unknown as { __docL: Record<string, () => void> }).__docL['pointerlockchange']!()
    expect(look.hoverPaused).toBe(false)
  })

  it('where the lock is granted, the return sets no pause', () => {
    const { look } = fakes()
    look.pauseHover()
    expect(look.hoverPaused).toBe(false)
  })
})
