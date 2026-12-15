/**
 * The station scene's keyboard (M4.3, moved out of `StationModule`): which keys are held, and the keyboard look.
 * What a key does stays with the scene (`onKey`); this file only knows bindings (`input/keyBindings`).
 */
import { keyBindings, layoutKey, type ActionId } from '@/input/keyBindings'

/** Keyboard look rates, rad/s. */
export const KEY_TURN_RAD_S = 2.2
export const KEY_TILT_RAD_S = 1.2

export interface StationInputOptions {
  /** The scene's canvas: a key pressed while it (or the page body) has focus is the game's. */
  canvas: HTMLElement
  /** The choice dialog's filter: true = the dialog took the key, so it is neither held nor passed on. */
  consume(k: string, e: KeyboardEvent): boolean
  /** Every key that got through, after it is added to the held set (`k` is the layout key). */
  onKey(k: string, e: KeyboardEvent): void
}

export class StationInput {
  private readonly keys = new Set<string>()
  /** Down when the view came back in: they act again once let go and pressed anew (`letGoFirst`). */
  private readonly stale = new Set<string>()
  private readonly offs: (() => void)[] = []
  private frozenNow = false

  constructor(private readonly o: StationInputOptions) {
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && t !== document.body && t !== o.canvas && t.closest('button, input, textarea, select, [contenteditable]')) return
      const k = layoutKey(e)
      if (this.frozenNow) return // the capture beat: his keys do nothing any more
      if (o.consume(k, e)) return // the choice dialog owns the keyboard while open (§4g)
      this.keys.add(k)
      o.onKey(k, e)
    }
    const up = (e: KeyboardEvent) => (this.keys.delete(layoutKey(e)), this.stale.delete(layoutKey(e)))
    const blur = () => (this.keys.clear(), this.stale.clear())
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    this.offs.push(() => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    })
  }

  /** 1 while the key bound to `a` is down (read through the live bindings), else 0. */
  held(a: ActionId): 0 | 1 {
    const k = keyBindings.get(a)
    return this.keys.has(k) && !this.stale.has(k) ? 1 : 0
  }

  /**
   * Back from the orbit view: the keys down now (walk, arrow look) do nothing until let go (owner 2026-12-13: "do not
   * change course while rotating in it"; review: an arrow held through the Tab close turned her on the first frame).
   */
  letGoFirst(): void {
    for (const k of this.keys) this.stale.add(k)
  }

  /** Walk axes: forward/right ∈ {-1, 0, 1}, run while held. */
  axes(): { forward: number; right: number; run: boolean } {
    return { forward: this.held('forward') - this.held('back'), right: this.held('right') - this.held('left'), run: this.held('run') === 1 }
  }

  /**
   * Keyboard look (the app's browser pane refuses pointer lock): ←/→ turn, ↑/↓ tilt, as a look delta in pixels for this
   * frame; null when neither is held (the camera is then not asked to look at all).
   */
  keyLook(dtFrame: number, lookPerPx: number): [dxPx: number, dyPx: number] | null {
    const turn = this.held('turnLeft') - this.held('turnRight')
    const tilt = this.held('tiltDown') - this.held('tiltUp')
    if (!turn && !tilt) return null
    return [(-turn * KEY_TURN_RAD_S * dtFrame) / lookPerPx, (tilt * KEY_TILT_RAD_S * dtFrame) / lookPerPx]
  }

  /** Nothing held (a dialog or the melody keyboard opened: a held W must not keep walking under it). */
  clear(): void {
    this.keys.clear()
    this.stale.clear()
  }

  /**
   * The capture beat (deny slice 1, Q65): he is disabled. Nothing is held and no key reaches the scene again (walk, look,
   * interact, the keyboard); the end card's own buttons still work, and Escape is the shell's.
   */
  freeze(): void {
    this.frozenNow = true
    this.keys.clear()
  }

  get frozen(): boolean {
    return this.frozenNow
  }

  /** Removes the three window listeners. */
  dispose(): void {
    this.offs.splice(0).forEach((off) => off())
  }
}
