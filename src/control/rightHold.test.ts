// @vitest-environment happy-dom
/** Owner 2026-12-07: "moving mouse while right click navigates browser history, we need fix". */
import { afterEach, describe, expect, it } from 'vitest'
import { GESTURE_GRACE_MS, resetRightHold, rightGestureActive, setRightHeld, watchRightButton } from './rightHold'

afterEach(() => resetRightHold())

describe('right-button gesture guard', () => {
  it('active while held and for the grace after release, then not', () => {
    expect(rightGestureActive(1000)).toBe(false)
    setRightHeld(true, 1000)
    expect(rightGestureActive(5000)).toBe(true)
    setRightHeld(false, 5000)
    expect(rightGestureActive(5000 + GESTURE_GRACE_MS - 1)).toBe(true)
    expect(rightGestureActive(5000 + GESTURE_GRACE_MS)).toBe(false)
  })

  it('the page watcher sees the right button anywhere (the orbit view has no focus handler)', () => {
    const off = watchRightButton(window)
    const el = document.createElement('div')
    document.body.appendChild(el)
    const fire = (type: string, buttons: number) => el.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { buttons }))
    expect(rightGestureActive()).toBe(false) // known negative
    fire('pointerdown', 2)
    expect(rightGestureActive()).toBe(true)
    fire('pointerup', 0)
    expect(rightGestureActive()).toBe(true) // the grace: a gesture fires on release
    expect(rightGestureActive(performance.now() + GESTURE_GRACE_MS + 1)).toBe(false)
    fire('pointerdown', 1) // the left button is no gesture
    resetRightHold()
    fire('pointermove', 1)
    expect(rightGestureActive()).toBe(false)
    off()
    el.remove()
  })
})
