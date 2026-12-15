// @vitest-environment happy-dom
/** M4.3: the station's keyboard and mouse look, out of `StationModule`, same behaviour (default bindings). */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { KEY_TILT_RAD_S, KEY_TURN_RAD_S, StationInput } from './stationInput'
import { PointerLook, type LookSink } from './pointerLook'

const key = (type: 'keydown' | 'keyup', code: string, k: string, init: KeyboardEventInit = {}) =>
  document.body.dispatchEvent(new KeyboardEvent(type, { code, key: k, bubbles: true, ...init })) // a page key: target is the body

describe('StationInput (M4.3)', () => {
  let input: StationInput | undefined
  afterEach(() => input?.dispose())

  it('holds a walk key until keyup or blur; axes and run follow the held keys', () => {
    const onKey = vi.fn()
    input = new StationInput({ canvas: document.createElement('canvas'), consume: () => false, onKey })
    key('keydown', 'KeyW', 'w')
    key('keydown', 'ShiftLeft', 'Shift')
    expect(input.held('forward')).toBe(1)
    expect(input.axes()).toEqual({ forward: 1, right: 0, run: true })
    expect(onKey).toHaveBeenCalledWith('w', expect.any(KeyboardEvent))
    key('keyup', 'KeyW', 'w')
    expect(input.held('forward')).toBe(0)
    key('keydown', 'KeyD', 'd')
    window.dispatchEvent(new Event('blur'))
    expect(input.axes()).toEqual({ forward: 0, right: 0, run: false })
  })

  it('capture beat (Q65): after freeze() no key is held or passed on; KNOWN POSITIVE: the same keys before it walk', () => {
    const onKey = vi.fn()
    input = new StationInput({ canvas: document.createElement('canvas'), consume: () => false, onKey })
    key('keydown', 'KeyW', 'w')
    expect(input.axes().forward).toBe(1) // the control: unfrozen, W walks
    input.freeze()
    expect(input.frozen).toBe(true)
    expect(input.axes()).toEqual({ forward: 0, right: 0, run: false }) // the W already held stops too
    onKey.mockClear()
    key('keydown', 'KeyD', 'd')
    key('keydown', 'KeyE', 'e')
    expect(input.axes()).toEqual({ forward: 0, right: 0, run: false })
    expect(onKey).not.toHaveBeenCalled()
  })

  it('a key the dialog consumes is neither held nor passed on', () => {
    const onKey = vi.fn()
    input = new StationInput({ canvas: document.createElement('canvas'), consume: (k) => k === '1' || k === 'w', onKey })
    key('keydown', 'Digit1', '1')
    key('keydown', 'KeyW', 'w')
    expect(input.held('forward')).toBe(0)
    expect(onKey).not.toHaveBeenCalled()
  })

  it('a key typed into a form field is ignored', () => {
    const onKey = vi.fn()
    input = new StationInput({ canvas: document.createElement('canvas'), consume: () => false, onKey })
    const field = document.createElement('input')
    document.body.appendChild(field)
    field.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true }))
    expect(input.held('forward')).toBe(0)
    expect(onKey).not.toHaveBeenCalled()
    field.remove()
  })

  it('keyboard look: null when no arrow is held, else the old per-frame pixel deltas', () => {
    input = new StationInput({ canvas: document.createElement('canvas'), consume: () => false, onKey: () => {} })
    expect(input.keyLook(0.016, 0.002)).toBeNull()
    key('keydown', 'ArrowLeft', 'ArrowLeft')
    key('keydown', 'ArrowDown', 'ArrowDown')
    const [dx, dy] = input.keyLook(0.016, 0.002)!
    expect(dx).toBeCloseTo((-1 * KEY_TURN_RAD_S * 0.016) / 0.002, 12)
    expect(dy).toBeCloseTo((1 * KEY_TILT_RAD_S * 0.016) / 0.002, 12)
  })

  it('back from the orbit view, an arrow and W held through the close do nothing until let go (review; owner 2026-12-13: "do not change course while rotating in it"); KNOWN POSITIVE: held without the return they act, pressed anew they act', () => {
    input = new StationInput({ canvas: document.createElement('canvas'), consume: () => false, onKey: () => {} })
    key('keydown', 'ArrowLeft', 'ArrowLeft')
    key('keydown', 'KeyW', 'w')
    expect(input.keyLook(0.016, 0.002)).not.toBeNull() // KNOWN POSITIVE: held, the arrow turns
    expect(input.held('forward')).toBe(1)
    input.letGoFirst() // Tab back
    key('keydown', 'ArrowLeft', 'ArrowLeft', { repeat: true }) // the key's own repeat while still held
    expect(input.keyLook(0.016, 0.002)).toBeNull()
    expect(input.held('forward')).toBe(0)
    key('keyup', 'ArrowLeft', 'ArrowLeft')
    key('keydown', 'ArrowLeft', 'ArrowLeft')
    expect(input.keyLook(0.016, 0.002)).not.toBeNull() // KNOWN POSITIVE: pressed anew it turns
    expect(input.held('forward')).toBe(0) // W still down from before the return
  })

  it('clear() empties the held keys; dispose() removes the three window listeners', () => {
    input = new StationInput({ canvas: document.createElement('canvas'), consume: () => false, onKey: () => {} })
    key('keydown', 'KeyW', 'w')
    input.clear()
    expect(input.held('forward')).toBe(0)
    const remove = vi.spyOn(window, 'removeEventListener')
    input.dispose()
    expect(remove.mock.calls.map((c) => c[0]).sort()).toEqual(['blur', 'keydown', 'keyup'])
    remove.mockRestore()
    key('keydown', 'KeyW', 'w')
    expect(input.held('forward')).toBe(0)
    input = undefined
  })
})

describe('PointerLook (M4.3)', () => {
  const setup = (dialogOpen = false) => {
    const canvas = document.createElement('canvas')
    canvas.requestPointerLock = vi.fn() as never // happy-dom has no pointer lock
    document.body.appendChild(canvas)
    const sink: LookSink = { look: vi.fn(), zoom: vi.fn() }
    let present: LookSink | undefined = sink
    const p = new PointerLook({ canvas, sink: () => present, dialogOpen: () => dialogOpen })
    return { canvas, sink, p, drop: () => (present = undefined) }
  }
  const ptr = (canvas: HTMLElement, type: string, init: Record<string, number>) => {
    const e = new Event(type, { bubbles: true }) as Event & Record<string, number>
    Object.assign(e, init)
    canvas.dispatchEvent(e)
  }

  it('drag looks by the client delta; plain movement does nothing until the lock is refused and hover look is on', () => {
    const { canvas, sink, p } = setup()
    ptr(canvas, 'pointermove', { movementX: 5, movementY: 1, clientX: 0, clientY: 0 })
    expect(sink.look).not.toHaveBeenCalled()
    ptr(canvas, 'pointerdown', { clientX: 10, clientY: 10 })
    ptr(canvas, 'pointermove', { clientX: 14, clientY: 7, movementX: 0, movementY: 0 })
    expect(sink.look).toHaveBeenLastCalledWith(4, -3)
    ptr(canvas, 'pointerup', {})
    document.dispatchEvent(new Event('pointerlockerror'))
    expect(p.lockRefused).toBe(true)
    ptr(canvas, 'pointermove', { movementX: 2, movementY: 3, clientX: 0, clientY: 0 })
    expect(sink.look).toHaveBeenLastCalledWith(2, 3)
    p.hoverLook = false
    ptr(canvas, 'pointermove', { movementX: 9, movementY: 9, clientX: 0, clientY: 0 })
    expect(sink.look).toHaveBeenCalledTimes(2)
    p.dispose()
    canvas.remove()
  })

  it('the wheel does not zoom his camera (owner 2026-12-05: "no free zoom ... only by dialogue or cinematic direction")', () => {
    const { canvas, sink, p } = setup()
    const w = new WheelEvent('wheel', { deltaY: 120, cancelable: true })
    canvas.dispatchEvent(w)
    expect(sink.zoom).not.toHaveBeenCalled()
    p.dispose()
    canvas.remove()
  })

  it('right button: focus at the cursor while held, no lock, no drag look, no context menu (owner 2026-12-07)', () => {
    const { canvas, sink, p } = setup()
    const focus = vi.fn()
    sink.focus = focus
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100 }) as DOMRect
    ptr(canvas, 'pointerdown', { button: 2, buttons: 2, clientX: 150, clientY: 25 })
    expect(focus).toHaveBeenLastCalledWith(true, 0.5, 0.5)
    expect(canvas.requestPointerLock).not.toHaveBeenCalled()
    ptr(canvas, 'pointermove', { buttons: 2, clientX: 50, clientY: 75, movementX: 3, movementY: 3 })
    expect(focus).toHaveBeenLastCalledWith(true, -0.5, -0.5)
    expect(sink.look).not.toHaveBeenCalled() // a right drag is not a look drag
    const up = new Event('pointerup', { bubbles: true, cancelable: true }) as Event & Record<string, number>
    Object.assign(up, { button: 2, buttons: 0, clientX: 50, clientY: 75 })
    canvas.dispatchEvent(up)
    expect(up.defaultPrevented).toBe(true)
    expect(focus).toHaveBeenLastCalledWith(false, -0.5, -0.5)
    const calls = focus.mock.calls.length
    ptr(canvas, 'pointermove', { buttons: 0, clientX: 10, clientY: 10, movementX: 0, movementY: 0 })
    expect(focus).toHaveBeenCalledTimes(calls) // released: moves send nothing
    const menu = new Event('contextmenu', { cancelable: true })
    canvas.dispatchEvent(menu)
    expect(menu.defaultPrevented).toBe(true)
    p.dispose()
    canvas.remove()
  })

  it('a click asks for the lock unless a dialog is open', () => {
    const open = setup(true)
    const req = vi.fn()
    open.canvas.requestPointerLock = req as never
    ptr(open.canvas, 'pointerdown', { clientX: 0, clientY: 0 })
    expect(req).not.toHaveBeenCalled()
    open.p.dispose()
    const closed = setup(false)
    closed.canvas.requestPointerLock = req as never
    ptr(closed.canvas, 'pointerdown', { clientX: 0, clientY: 0 })
    expect(req).toHaveBeenCalledTimes(1)
    closed.p.dispose()
  })

  it('dispose() removes 4 canvas and 2 document listeners', () => {
    const { canvas, p } = setup()
    const rc = vi.spyOn(canvas, 'removeEventListener')
    const rd = vi.spyOn(document, 'removeEventListener')
    p.dispose()
    expect(rc.mock.calls.map((c) => c[0]).sort()).toEqual(['contextmenu', 'pointercancel', 'pointerdown', 'pointermove', 'pointerup'])
    expect(rd.mock.calls.map((c) => c[0]).sort()).toEqual(['pointerlockchange', 'pointerlockerror'])
  })
})
