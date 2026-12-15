/**
 * The AR view switch (INBOX `26050a28`, readouts sheet `docs/research/flight-readouts.md` F5–F6, owner 2026-12-14:
 * "Accept all eight", "Z for the AR key"): one flag over every tier-2 overlay (brackets, tags, orbit lines, markers).
 * On by default; Z (the bindable `arView` action) flips it. The flight instruments (the speed gauge, the motion cue)
 * are tier 1 and never read it.
 *
 * Followed by R3's markers and aim figure, R4's brackets and the orbit view's ground track (`arTier2`).
 * In memory: every page load starts with it on [proposal].
 */
export type ArListener = (on: boolean) => void

export class ArView {
  private value = true
  private readonly listeners = new Set<ArListener>()

  get on(): boolean {
    return this.value
  }

  set(on: boolean): void {
    if (on === this.value) return
    this.value = on
    for (const l of [...this.listeners]) l(on)
  }

  toggle(): boolean {
    this.set(!this.value)
    return this.value
  }

  /** Calls `l` now with the current value and on every change; returns the unsubscribe. */
  follow(l: ArListener): () => void {
    this.listeners.add(l)
    l(this.value)
    return () => void this.listeners.delete(l)
  }
}

/** The page's one switch. */
export const arView = new ArView()

/**
 * A tier-2 object in the world (a three.js line or group: the ground track, later her orbit line) shown and hidden by
 * the switch with the DOM overlays (the Elite lesson: one key flips the world's lines too). Returns the unfollow.
 */
export function arTier2(obj: { visible: boolean }, view: ArView = arView): () => void {
  return view.follow((on) => void (obj.visible = on))
}
