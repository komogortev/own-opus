/**
 * The hub's experience host (H1 step 2; contract in `./contract.ts`, note `docs/plans/experience-contract.md`).
 *
 * The base layer asks it for offers (`offers(visitor)`) and hands it the one the player takes (`accept`). The host:
 * - mounts one experience at a time (a second enter while one is open is refused, `busy`);
 * - loads the experience's lazy chunk and holds it only while the entry is open;
 * - locks the anchor place for the entry, gives the experience the world clock or its own window (holding the world
 *   clock), and a scope through which everything it opens is counted in the resource ledger (`exp:<kind>`);
 * - routes exit (from the player, or `requestExit` from inside): the experience returns its outcome, the result goes to
 *   the world save, the scope is released newest first, the clock and the lock are given back, the chunk dropped;
 * - returns the player to the base layer: `onReturn` listeners hear where (the anchor) and the result.
 *
 * Three-free; below the scenes, which own a host and its place roots.
 */
import { resourceLedger } from '@/world/ledger'
import {
  LocalClock,
  PlaceLocks,
  offerFor,
  type Anchor,
  type ClockLike,
  type Experience,
  type ExperienceEntry,
  type ExperienceResult,
  type ExperienceScope,
  type ExperienceWorld,
  type ExitReason,
  type Offer,
  type PlaceId,
  type Trigger,
  type VisitorState,
  type WorldSave,
} from './contract'

export type HostState = 'base' | 'entering' | 'in' | 'exiting'

export type EnterRefusal = 'busy' | 'unknown-experience' | 'unknown-place' | 'locked' | 'failed'
export type EnterOutcome = { ok: true } | { ok: false; why: EnterRefusal; error?: unknown }

/** What the base layer hears when the player is back: where to put the visitor, and what the entry left. */
export interface ReturnEvent {
  experience: string
  place: PlaceId
  point: string
  result: ExperienceResult
}

export interface HostOptions<Root> {
  /** The world clock (the session's `UniverseTime`). */
  clock: ClockLike
  save: WorldSave
  entries: readonly ExperienceEntry<Root>[]
  triggers?: readonly Trigger[]
  /** The place's attach root, or undefined when the place is not mounted (streamed out). */
  placeRoot(place: PlaceId): Root | undefined
  locks?: PlaceLocks
}

/** A scope whose handles open in the resource ledger as `exp:<kind>` and close on release. */
class Scope implements ExperienceScope {
  private readonly handles = new Map<number, { kind: string; dispose: () => void }>()
  private next = 1
  open = true

  private assertOpen(): void {
    if (!this.open) throw new Error('experience scope: opened after exit began')
  }

  track(kind: string, dispose: () => void): () => void {
    this.assertOpen()
    const h = this.next++
    const k = `exp:${kind}`
    this.handles.set(h, { kind: k, dispose })
    resourceLedger.open(k)
    return () => this.release(h)
  }

  listen(target: EventTarget, type: string, fn: EventListener, options?: AddEventListenerOptions | boolean): () => void {
    this.assertOpen() // before the listener exists: a refused open leaves nothing live
    target.addEventListener(type, fn, options)
    return this.track('listener', () => target.removeEventListener(type, fn, options))
  }

  timeout(fn: () => void, ms: number): () => void {
    this.assertOpen()
    let release = (): void => undefined
    const id = setTimeout(() => {
      release() // fired: closed before it runs, so `fn` may open another
      fn()
    }, ms)
    release = this.track('timer', () => clearTimeout(id))
    return release
  }

  interval(fn: () => void, ms: number): () => void {
    this.assertOpen()
    const id = setInterval(fn, ms)
    return this.track('timer', () => clearInterval(id))
  }

  frame(fn: (t: number) => void): () => void {
    this.assertOpen()
    let release = (): void => undefined
    const id = requestAnimationFrame((t) => {
      release()
      fn(t)
    })
    release = this.track('raf', () => cancelAnimationFrame(id))
    return release
  }

  private release(h: number): void {
    const e = this.handles.get(h)
    if (!e) return
    this.handles.delete(h)
    try {
      e.dispose()
    } finally {
      resourceLedger.close(e.kind)
    }
  }

  /** Closes the scope: every open handle, newest first. */
  close(): void {
    this.open = false
    const errors: unknown[] = []
    for (const h of [...this.handles.keys()].reverse()) {
      try {
        this.release(h)
      } catch (e) {
        errors.push(e) // one failing disposer does not keep the rest open
      }
    }
    if (errors.length) throw errors[0]
  }
}

interface Entry<Root> {
  experience: Experience<Root>
  anchor: Anchor<Root>
  scope: Scope
  /** The world clock's pace before a window held it (null: the experience runs on the world clock). */
  heldScale: number | null
  releaseChunk: () => void
  pendingExit: ExitReason | null
}

export class ExperienceHost<Root = unknown> {
  readonly locks: PlaceLocks
  private readonly entries = new Map<string, ExperienceEntry<Root>>()
  private readonly triggers = new Map<string, Trigger>()
  private readonly returnListeners = new Set<(e: ReturnEvent) => void>()
  private _state: HostState = 'base'
  private entry: Entry<Root> | null = null
  private exiting: Promise<ExperienceResult | null> | null = null
  private entering: Promise<EnterOutcome> | null = null
  private chunks = 0

  constructor(private readonly opts: HostOptions<Root>) {
    this.locks = opts.locks ?? new PlaceLocks()
    for (const e of opts.entries) this.entries.set(e.id, e)
    for (const t of opts.triggers ?? []) this.triggers.set(t.id, t)
  }

  get state(): HostState {
    return this._state
  }

  /** The open entry's experience id, or null on the base layer. */
  get current(): string | null {
    return this.entry?.experience.id ?? null
  }

  /** Experience chunks the host holds now (0 on the base layer). */
  get liveChunks(): number {
    return this.chunks
  }

  get save(): WorldSave {
    return this.opts.save
  }

  /** Offers for this visitor state; none while an experience is open (one at a time). */
  offers(visitor: VisitorState): Offer[] {
    if (this._state !== 'base') return []
    const out: Offer[] = []
    for (const t of this.triggers.values()) {
      if (this.locks.isLocked(t.place)) continue
      const o = offerFor(t, visitor, this.opts.save)
      if (o) out.push(o)
    }
    return out
  }

  /** Takes an offer: the experience mounts at the trigger's anchor; a handover grants its key (one-time) once it has. */
  async accept(offer: Offer): Promise<EnterOutcome> {
    const t = this.triggers.get(offer.trigger)
    if (!t) return { ok: false, why: 'unknown-experience' }
    if (this._state !== 'base') return { ok: false, why: 'busy' }
    const out = await this.enter(t.experience, t.place, t.point)
    if (out.ok && t.kind === 'handover' && offer.kind === 'handover') this.opts.save.grantKey(t.key) // refused: no key
    return out
  }

  /** Mounts an experience at a place's point. Refused while another is open, or when the place is locked or absent. */
  enter(id: string, place: PlaceId, point: string): Promise<EnterOutcome> {
    if (this._state !== 'base') return Promise.resolve({ ok: false, why: 'busy' })
    const p = this.mount(id, place, point)
    if ((this._state as HostState) === 'entering') { // `mount` set it synchronously, before its first await
      this.entering = p
      void p.finally(() => (this.entering = null))
    }
    return p
  }

  private async mount(id: string, place: PlaceId, point: string): Promise<EnterOutcome> {
    const def = this.entries.get(id)
    if (!def) return { ok: false, why: 'unknown-experience' }
    const root = this.opts.placeRoot(place)
    if (root === undefined) return { ok: false, why: 'unknown-place' }
    if (this.locks.isLocked(place)) return { ok: false, why: 'locked' }

    this._state = 'entering'
    this.locks.lock(place, id)
    const scope = new Scope()
    let releaseChunk = (): void => undefined
    let heldScale: number | null = null
    try {
      const mod = await def.load()
      this.chunks++
      resourceLedger.open('exp:chunk')
      let held = true
      releaseChunk = () => {
        if (!held) return
        held = false
        this.chunks--
        resourceLedger.close('exp:chunk')
      }
      const experience = mod.create()
      const anchor: Anchor<Root> = { place, point, root }
      let clock: ClockLike = this.opts.clock
      if (experience.clock?.mode === 'window') {
        heldScale = this.opts.clock.scale
        this.opts.clock.scale = 0 // held: the world's view steps it, nothing moves
        clock = new LocalClock(experience.clock.start ?? 0, experience.clock.scale ?? 1)
      }
      const entry: Entry<Root> = { experience, anchor, scope, heldScale, releaseChunk, pendingExit: null }
      this.entry = entry
      const world: ExperienceWorld = {
        clock,
        save: { results: (x) => this.opts.save.results(x), hasKey: (k) => this.opts.save.hasKey(k) },
        scope,
        requestExit: (reason) => this.requestExit(entry, reason),
      }
      await experience.enter(world, anchor)
      this._state = 'in'
      if (entry.pendingExit) this.exitQuietly(entry.pendingExit)
      return { ok: true }
    } catch (error) {
      // Roll back to the base layer as if it never mounted: nothing is recorded.
      const e = this.entry
      if (e) {
        try {
          await e.experience.exit('cancelled')
        } catch {
          /* already failing */
        }
      }
      try {
        scope.close()
      } catch {
        /* already failing */
      }
      if (heldScale !== null) this.opts.clock.scale = heldScale
      this.locks.unlock(place, id)
      releaseChunk()
      this.entry = null
      this._state = 'base'
      return { ok: false, why: 'failed', error }
    }
  }

  /**
   * Ends the open entry: the outcome is recorded, everything it opened disposed, the player back on the base layer.
   * Null when nothing is open. A second call while exiting returns the same result.
   */
  exit(reason: ExitReason): Promise<ExperienceResult | null> {
    if (this.exiting) return this.exiting
    // Asked while the chunk loads or `enter` runs (the bench unmounted, Esc): exit as soon as it is in.
    if (this._state === 'entering' && this.entering) return this.entering.then(() => this.exit(reason))
    const entry = this.entry
    if (!entry || this._state !== 'in') return Promise.resolve(null)
    this._state = 'exiting'
    this.exiting = this.close(entry, reason).finally(() => (this.exiting = null))
    return this.exiting
  }

  onReturn(fn: (e: ReturnEvent) => void): () => void {
    this.returnListeners.add(fn)
    return () => this.returnListeners.delete(fn)
  }

  private requestExit(entry: Entry<Root>, reason: ExitReason): void {
    if (this.entry !== entry) return // a late call from a closed entry
    if (this._state === 'entering') entry.pendingExit ??= reason
    else if (this._state === 'in') this.exitQuietly(reason)
  }

  /** An exit nobody awaits (asked from inside): a failure is reported, not left unhandled. */
  private exitQuietly(reason: ExitReason): void {
    this.exit(reason).catch((error) => console.error('[experience host] exit failed', error))
  }

  private async close(entry: Entry<Root>, reason: ExitReason): Promise<ExperienceResult> {
    let outcome: ExperienceResult['outcome']
    let failure: { error: unknown } | null = null
    try {
      outcome = await entry.experience.exit(reason)
    } catch (error) {
      failure = { error } // still disposed, recorded without an outcome and returned to base; rethrown below
    }
    try {
      entry.scope.close()
    } catch (error) {
      failure ??= { error }
    }
    if (entry.heldScale !== null) this.opts.clock.scale = entry.heldScale
    const result: ExperienceResult = { experience: entry.experience.id, reason, at: this.opts.clock.t, ...(outcome ? { outcome } : {}) }
    try {
      this.opts.save.record(result)
    } catch (error) {
      failure ??= { error } // a save that throws must not keep the host from the base layer
    }
    this.locks.unlock(entry.anchor.place, entry.experience.id)
    entry.releaseChunk()
    this.entry = null
    this._state = 'base'
    const ev: ReturnEvent = { experience: result.experience, place: entry.anchor.place, point: entry.anchor.point, result }
    for (const fn of [...this.returnListeners]) {
      try {
        fn(ev)
      } catch (error) {
        failure ??= { error } // every listener hears it
      }
    }
    if (failure) throw failure.error
    return result
  }
}
