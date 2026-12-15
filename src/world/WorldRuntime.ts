/**
 * The universe runtime (owner 2026-12-05: "They all share the build for the universe, station, and the rest. Perhaps
 * just a different state of it, but the world building is unified across"; design `docs/architecture/UNIVERSE-RUNTIME.md`).
 *
 * One instance per session of play (`session.ts`: opened when the player enters /game, closed after the last scene
 * unmounts). It owns what every scene used to build for itself:
 * - the clock: ONE `UniverseTime`, at the Settings → Time pace, never reset by a scene switch;
 * - the scale profile the session plays (`activeProfile()`), read once per grade;
 * - the renderers: one per depth setup (`space` with a logarithmic depth buffer for the system's 9 orders of magnitude,
 *   `interior` with a plain one), each made once; a scene borrows the canvas into its container and gives it back;
 * - the built parts (the system layer, the station's hull, later the interior and the surface): built once on first
 *   ask, kept across switches, rebuilt only when the profile grade changes.
 *
 * A scene is then a view and control state over these, not a builder. Every part and renderer opens an entry in the
 * resource ledger (`world:<key>`) and closes it on `dispose()`, so the scene-switch leak check still sees everything.
 */
import { WebGLRenderer } from 'three'
import { UniverseTime } from '@/universe/time'
import { timeSettings } from '@/universe/timeSettings'
import { activeProfile, prepareProfile } from '@/universe/activeProfile'
import { profileKey } from '@/universe/combinations'
import { stationMinPerUniverseS, type ScaleProfile } from '@/universe/profiles'
import { resourceLedger } from './ledger'
import { rendererPixelRatio } from '@/universe/device'

/** `space`: log depth (orbit view, ship flight); `interior`: plain depth (the station's rooms, the surface). */
export type RendererKind = 'space' | 'interior'

/** What the runtime makes; tests without WebGL hand in stand-ins. */
export interface WorldBuilders {
  renderer(kind: RendererKind): WebGLRenderer
}

export const defaultBuilders: WorldBuilders = {
  renderer(kind) {
    const r = new WebGLRenderer({ antialias: true, logarithmicDepthBuffer: kind === 'space' })
    r.setPixelRatio(rendererPixelRatio())
    return r
  },
}

interface Part {
  value: Promise<unknown>
  stamp: string
  dispose: (v: never) => void
}

export class WorldRuntime {
  /** The one universe clock: orbits, spin, sunlight and the station clock read it; the view on screen steps it. */
  readonly clock: UniverseTime
  /** Times each part (and renderer, as `renderer:<kind>`) was built this session: the identity test reads it. */
  readonly builds = new Map<string, number>()
  private readonly parts = new Map<string, Part>()
  private readonly renderers = new Map<RendererKind, WebGLRenderer>()
  private readonly offPace: () => void
  private prepared: { key: string; profile: Promise<ScaleProfile> } | null = null
  private disposed = false

  constructor(private readonly builders: WorldBuilders = defaultBuilders) {
    this.clock = new UniverseTime(timeSettings.get().timeScale)
    this.offPace = timeSettings.subscribe(() => (this.clock.scale = timeSettings.get().timeScale))
  }

  get isDisposed(): boolean {
    return this.disposed
  }

  /** The profile the session plays (Settings → Time & scale), loaded once per grade and combination. */
  profile(): Promise<ScaleProfile> {
    const p = activeProfile()
    this.clock.stationMinPerS = stationMinPerUniverseS(p) // pseudo-real runs on real time (owner 2026-12-07)
    const key = profileKey(p)
    if (this.prepared?.key !== key) this.prepared = { key, profile: prepareProfile(p) }
    return this.prepared.profile
  }

  /** The stamp a profile-dependent part is built under: a new grade or combination rebuilds it on its next ask. */
  profileStamp(): string {
    return profileKey(activeProfile())
  }

  /**
   * A part of the world, built on the first ask and shared after: `key` names it, `stamp` says what it was built from
   * (an ask with another stamp disposes it and builds anew). `dispose` runs when the session closes.
   */
  part<T>(key: string, build: () => T | Promise<T>, dispose: (v: T) => void, stamp = ''): Promise<T> {
    if (this.disposed) throw new Error(`world: part "${key}" asked after the session closed`)
    const have = this.parts.get(key)
    if (have && have.stamp === stamp) return have.value as Promise<T>
    if (have) this.drop(key)
    const value = Promise.resolve().then(build)
    this.parts.set(key, { value, stamp, dispose: dispose as (v: never) => void })
    this.builds.set(key, (this.builds.get(key) ?? 0) + 1)
    resourceLedger.open(`world:${key}`)
    return value
  }

  /** Whether a part is built (or building). */
  has(key: string): boolean {
    return this.parts.has(key)
  }

  /** Disposes one part now (an explicit rebuild); its next ask builds it again. */
  drop(key: string): void {
    const p = this.parts.get(key)
    if (!p) return
    this.parts.delete(key)
    resourceLedger.close(`world:${key}`)
    void p.value.then((v) => p.dispose(v as never), () => undefined)
  }

  /** The renderer of a kind, made once per session. */
  renderer(kind: RendererKind): WebGLRenderer {
    let r = this.renderers.get(kind)
    if (!r) {
      if (this.disposed) throw new Error(`world: renderer "${kind}" asked after the session closed`)
      r = this.builders.renderer(kind)
      this.renderers.set(kind, r)
      const key = `renderer:${kind}`
      this.builds.set(key, (this.builds.get(key) ?? 0) + 1)
      resourceLedger.open(`world:${key}`)
    }
    return r
  }

  /**
   * Puts a renderer's canvas into a scene's container and keeps it sized; the returned function takes it out again
   * (the renderer lives on). `onSize` hears every size, the first at once.
   */
  attach(kind: RendererKind, container: HTMLElement, onSize: (w: number, h: number) => void, style = ''): () => void {
    const r = this.renderer(kind)
    const canvas = r.domElement
    canvas.style.cssText = `display:block;width:100%;height:100%;outline:none;touch-action:none;${style}`
    container.insertBefore(canvas, container.firstChild) // under the scene's overlays (HUD, hints, sheets)
    const resize = () => {
      const w = Math.max(1, container.clientWidth)
      const h = Math.max(1, container.clientHeight)
      r.setSize(w, h, false)
      onSize(w, h)
    }
    resize()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize)
    ro?.observe(container)
    return () => {
      ro?.disconnect()
      if (canvas.parentElement === container) canvas.remove()
    }
  }

  /** Closes the session's world: parts newest first, then the renderers. */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.offPace()
    for (const key of [...this.parts.keys()].reverse()) this.drop(key)
    for (const [kind, r] of this.renderers) {
      r.dispose()
      r.forceContextLoss?.()
      r.domElement.remove()
      resourceLedger.close(`world:renderer:${kind}`)
    }
    this.renderers.clear()
  }
}
