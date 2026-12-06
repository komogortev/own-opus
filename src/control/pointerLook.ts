/**
 * The station scene's mouse look (M4.3, moved out of `StationModule`). Owner 2026-12-01: no holding a button to look.
 * One click on the canvas captures the mouse (pointer lock); plain movement then turns the view. Esc releases it
 * (browser default; the shell's Esc menu still opens). Without a lock, drag-to-look still works, and where the lock is
 * refused (the app's browser pane) hovering turns the view (L toggles it).
 *
 * No free zoom (owner 2026-12-05: "no free zoom on the third-person camera; zoom only by dialogue or cinematic
 * direction"): the wheel does not reach the camera; directed shots set the distance themselves.
 *
 * The view is reached only through `LookSink` (today the layer's camera rig): the camera plan's C0 redirects this one
 * seam instead of the listeners.
 */

/** Where look and zoom input goes. */
export interface LookSink {
  look(dxPx: number, dyPx: number): void
  zoom(deltaY: number): void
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
  private readonly offs: (() => void)[] = []

  constructor(private readonly o: PointerLookOptions) {
    const { canvas } = o
    let dragging = false
    let lastX = 0
    let lastY = 0
    const pd = (e: PointerEvent) => {
      canvas.focus()
      if (!this.locked() && !o.dialogOpen()) {
        // requestPointerLock returns a promise in current browsers; a refusal (e.g. right after Esc) is harmless.
        const r = canvas.requestPointerLock() as unknown as Promise<void> | undefined
        r?.catch?.(() => {})
      }
      dragging = true
      lastX = e.clientX
      lastY = e.clientY
    }
    const pm = (e: PointerEvent) => {
      const sink = o.sink()
      if (!sink) return
      if (this.locked()) {
        sink.look(e.movementX, e.movementY)
        return
      }
      if (!dragging) {
        // Hover look: where the browser refuses the lock (the app pane), plain movement over the
        // view turns it once the first click was refused. The cursor still stops at the edge.
        if (this.lockRefused && this.hoverLook) sink.look(e.movementX, e.movementY)
        return
      }
      sink.look(e.clientX - lastX, e.clientY - lastY)
      lastX = e.clientX
      lastY = e.clientY
    }
    const pu = () => (dragging = false)
    canvas.addEventListener('pointerdown', pd)
    canvas.addEventListener('pointermove', pm)
    canvas.addEventListener('pointerup', pu)
    canvas.addEventListener('pointercancel', pu)
    const lockError = () => (this.lockRefused = true)
    const lockChange = () => {
      if (this.locked()) this.lockRefused = false
    }
    document.addEventListener('pointerlockerror', lockError)
    document.addEventListener('pointerlockchange', lockChange)
    canvas.focus()
    this.offs.push(() => {
      canvas.removeEventListener('pointerdown', pd)
      canvas.removeEventListener('pointermove', pm)
      canvas.removeEventListener('pointerup', pu)
      canvas.removeEventListener('pointercancel', pu)
      document.removeEventListener('pointerlockerror', lockError)
      document.removeEventListener('pointerlockchange', lockChange)
      if (this.locked()) document.exitPointerLock()
    })
  }

  /** The mouse is captured by this canvas. */
  locked(): boolean {
    return document.pointerLockElement === this.o.canvas
  }

  /** Lets the mouse go, whoever holds the lock (a dialog opened: the cursor must reach the options). */
  release(): void {
    if (document.pointerLockElement) document.exitPointerLock()
  }

  /** Removes the 4 canvas and 2 document listeners; exits the lock if this canvas holds it. */
  dispose(): void {
    this.offs.splice(0).forEach((off) => off())
  }
}
