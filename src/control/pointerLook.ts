/**
 * The station scene's mouse look (M4.3, moved out of `StationModule`). Owner 2026-12-01: no holding a button to look.
 * One click on the canvas captures the mouse (pointer lock); plain movement then turns the view. Esc releases it
 * (browser default; the shell's Esc menu still opens). Without a lock, drag-to-look still works, and where the lock is
 * refused (the app's browser pane) hovering turns the view (L toggles it).
 *
 * No free zoom (owner 2026-12-05: "no free zoom on the third-person camera; zoom only by dialogue or cinematic
 * direction"): the wheel does not reach the camera; directed shots set the distance themselves.
 * Right-button focus (owner 2026-12-07: "right click while in character should zoom in onto whatever mouse points as
 * focus effect"): holding the right button zooms onto the point under the cursor (the view's centre while the mouse
 * is captured) and lets go on release; it never captures the mouse or drags the view, and the context menu is off.
 * The press and release are cancelled (no mouse events for a gesture to read), and the router refuses navigation
 * while it is held and just after (`rightHold.ts`: "moving mouse while right click navigates browser history").
 *
 * The view is reached only through `LookSink` (today the layer's camera rig): the camera plan's C0 redirects this one
 * seam instead of the listeners.
 */

/** Where look and zoom input goes. */
export interface LookSink {
  look(dxPx: number, dyPx: number): void
  zoom(deltaY: number): void
  /** Right-button focus on/off at the cursor, normalized device coordinates (−1..1, y up). Optional: a sink without it ignores the button. */
  focus?(on: boolean, ndcX: number, ndcY: number): void
}

export interface PointerLookOptions {
  canvas: HTMLCanvasElement
  /** The sink now, or undefined while the scene has no view (input is then dropped, and the wheel is not cancelled). */
  sink(): LookSink | undefined
  /** A choice dialog is open: a click must not capture the mouse (the cursor must reach the options). */
  dialogOpen(): boolean
}

export class PointerLook {
  /** The browser refused pointer lock (the app's pane does); the HUD says so. */
  lockRefused = false
  /** Hover look on/off where the lock is refused (L). */
  hoverLook = true
  /**
   * Back from the orbit view where the lock is refused, hover look waits for a click on the view (owner 2026-12-13:
   * "Click to steer", after "New line after Tab": the hand moving the mouse on the way back turned her).
   */
  hoverPaused = false
  private readonly offs: (() => void)[] = []

  constructor(private readonly o: PointerLookOptions) {
    const { canvas } = o
    let dragging = false
    let lastX = 0
    let lastY = 0
    let focusing = false
    /** Focus follows the right button (`buttons` bit 2: a chorded press arrives as a move, not a down). */
    const syncFocus = (e: PointerEvent) => {
      const want = ((e.buttons ?? 0) & 2) !== 0
      if (!want && !focusing) return
      focusing = want
      let x = 0
      let y = 0
      if (!this.locked()) {
        const r = canvas.getBoundingClientRect()
        if (r.width > 0 && r.height > 0) {
          x = ((e.clientX - r.left) / r.width) * 2 - 1
          y = 1 - ((e.clientY - r.top) / r.height) * 2
        }
      }
      o.sink()?.focus?.(want, x, y)
    }
    const pd = (e: PointerEvent) => {
      canvas.focus()
      if (e.button === 2) {
        e.preventDefault() // no compatibility mousedown for a gesture to start from
        syncFocus(e)
        return
      }
      this.hoverPaused = false // the click: the mouse steers again
      this.capture()
      dragging = true
      lastX = e.clientX
      lastY = e.clientY
    }
    const pm = (e: PointerEvent) => {
      syncFocus(e)
      const sink = o.sink()
      if (!sink) return
      if (this.locked()) {
        sink.look(e.movementX, e.movementY)
        return
      }
      if (!dragging) {
        // Hover look: where the browser refuses the lock (the app pane), plain movement over the
        // view turns it once the first click was refused. The cursor still stops at the edge.
        if (this.lockRefused && this.hoverLook && !this.hoverPaused) sink.look(e.movementX, e.movementY)
        return
      }
      sink.look(e.clientX - lastX, e.clientY - lastY)
      lastX = e.clientX
      lastY = e.clientY
    }
    const pu = (e: PointerEvent) => {
      if (e.type === 'pointercancel' && focusing) {
        focusing = false
        o.sink()?.focus?.(false, 0, 0)
      } else if (e.button === 2) {
        e.preventDefault()
        syncFocus(e)
      }
      if (e.button !== 2) dragging = false
    }
    const noMenu = (e: Event) => e.preventDefault()
    canvas.addEventListener('pointerdown', pd)
    canvas.addEventListener('pointermove', pm)
    canvas.addEventListener('pointerup', pu)
    canvas.addEventListener('pointercancel', pu)
    canvas.addEventListener('contextmenu', noMenu)
    const lockError = () => (this.lockRefused = true)
    const lockChange = () => {
      if (this.locked()) (this.lockRefused = false), (this.hoverPaused = false) // captured: the mouse steers (review)
    }
    document.addEventListener('pointerlockerror', lockError)
    document.addEventListener('pointerlockchange', lockChange)
    canvas.focus()
    this.offs.push(() => {
      canvas.removeEventListener('pointerdown', pd)
      canvas.removeEventListener('pointermove', pm)
      canvas.removeEventListener('pointerup', pu)
      canvas.removeEventListener('pointercancel', pu)
      canvas.removeEventListener('contextmenu', noMenu)
      document.removeEventListener('pointerlockerror', lockError)
      document.removeEventListener('pointerlockchange', lockChange)
      if (this.locked()) document.exitPointerLock()
    })
  }

  /**
   * Captures the mouse unless it is held or a dialog is open: on a click, and when the view comes back in from the
   * orbit view (owner 2026-12-08: "in tab mode ship doesnt rotate after mouse"; the Tab press is the gesture it needs).
   */
  /** Back from the orbit view: where the lock is refused, plain movement turns nothing until a click. */
  pauseHover(): void {
    if (this.lockRefused) this.hoverPaused = true
  }

  capture(): void {
    if (this.locked() || this.o.dialogOpen()) return
    // requestPointerLock returns a promise in current browsers; a refusal (e.g. right after Esc) is harmless.
    const r = this.o.canvas.requestPointerLock() as unknown as Promise<void> | undefined
    r?.catch?.(() => {})
  }

  /** The mouse is captured by this canvas. */
  locked(): boolean {
    return document.pointerLockElement === this.o.canvas
  }

  /** Lets the mouse go, whoever holds the lock (a dialog opened: the cursor must reach the options). */
  release(): void {
    if (document.pointerLockElement) document.exitPointerLock()
  }

  /** Removes the 5 canvas and 2 document listeners; exits the lock if this canvas holds it. */
  dispose(): void {
    this.offs.splice(0).forEach((off) => off())
  }
}
