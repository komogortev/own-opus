/**
 * The station scene's two views (Q105, owner 2026-12-05: "Yes, option A"): inside, he is under direct control in
 * third person; outside, the station in orbit, centred on his place. One mounted scene, one run: a switch swaps which
 * of the world's canvases is in the container and what the frame draws; the station keeps stepping under both, and its
 * fixed steps keep moving the world's clock.
 */
import type { WorldRuntime } from '@/world/WorldRuntime'
import type { OrbitView, OrbitViewFactory, ViewState } from '@/world/views'

export interface StationViewsOptions {
  world: WorldRuntime
  container: HTMLElement
  /** Makes the orbit view (the scenes layer hands it in); none = inside only. */
  orbit?: OrbitViewFactory
  /** What he drives in interior metres (his feet, or the Tern at her helm): the orbit view follows it every frame. */
  feet(): [number, number, number]
  /** The interior canvas's size (the interior camera's aspect). */
  onSize(w: number, h: number): void
  /** After each switch has landed. */
  onChange?(view: ViewState): void
}

export class StationViews {
  view: ViewState = 'inside'
  private orbitView: OrbitView | null = null
  private detachInside: (() => void) | null = null
  private seq = 0
  private disposed = false

  constructor(private readonly o: StationViewsOptions) {
    this.detachInside = o.world.attach('interior', o.container, o.onSize)
  }

  /** Whether the orbit view can be shown at all. */
  get canOrbit(): boolean {
    return !!this.o.orbit
  }

  async set(view: ViewState): Promise<void> {
    if (this.disposed || view === this.view || (view === 'orbit' && !this.o.orbit)) return
    const gen = ++this.seq
    this.view = view
    if (view === 'orbit') {
      this.detachInside?.()
      this.detachInside = null
      if (typeof document !== 'undefined' && document.pointerLockElement) document.exitPointerLock()
      let v: OrbitView
      try {
        v = await this.o.orbit!(this.o.world, this.o.container, this.o.feet(), this.o.feet)
      } catch (err) {
        console.error('[station] the orbit view failed; staying inside', err)
        if (gen === this.seq && !this.disposed) (this.view = 'inside'), (this.detachInside ??= this.o.world.attach('interior', this.o.container, this.o.onSize))
        return
      }
      if (gen !== this.seq || this.disposed) return v.dispose() // switched back (or left) while it was being made
      this.orbitView = v
    } else {
      this.orbitView?.dispose()
      this.orbitView = null
      this.detachInside ??= this.o.world.attach('interior', this.o.container, this.o.onSize)
    }
    this.o.onChange?.(view)
  }

  toggle(): Promise<void> {
    return this.set(this.view === 'orbit' ? 'inside' : 'orbit')
  }

  /** Draws the view on screen: the orbit view, or the interior through `inside`. */
  frame(dtFrame: number, inside: () => void): void {
    if (this.view === 'inside') inside()
    else this.orbitView?.frame(dtFrame)
  }

  dispose(): void {
    this.disposed = true
    this.orbitView?.dispose()
    this.orbitView = null
    this.detachInside?.()
    this.detachInside = null
  }
}
