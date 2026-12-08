/**
 * DEV scene: the experience bench (H1 step 2, `docs/plans/experience-contract.md`). A stand-in base layer: the visitor
 * walks between two places and talks to two NPCs, and the hub's two trigger kinds mount the toy "observe" experience:
 * - at the deck window, the guide's dialog option ("Watch the planet rise") on every talk (the gift shop's kind);
 * - at the dock, the courier's one-time handover of a key in range, then "Board" on every later approach (the dock's).
 * Inside, the body rises over the window for a few seconds of the experience's own clock (the world clock is held),
 * Space marks a sighting, Esc cancels. On exit the visitor is back on the base layer at the anchor, and the result is
 * in the save log on screen.
 *
 * Dev menu → "Experience bench". `window.__experienceBench`: `host`, `walk(place, distance?)`, `talk(npc|null)`,
 * `offers()`, `take(i)`.
 */
import { AmbientLight, Color, Group, PerspectiveCamera, Scene, type Object3D } from 'three'
import { SceneModule } from './SceneModule'
import { paint } from '@/render/palette'
import { borrowWorld } from '@/world/session'
import { MemoryWorldSave, type Offer, type Trigger, type VisitorState } from '@/experiences/contract'
import { ExperienceHost } from '@/experiences/ExperienceHost'
import { observeEntry } from '@/experiences/observe'

export const BENCH_TRIGGERS: readonly Trigger[] = [
  { kind: 'dialog-option', id: 'deck-observe', experience: 'observe', npc: 'guide', label: 'Watch the planet rise', place: 'deck', point: 'window' },
  {
    kind: 'handover',
    id: 'dock-observe',
    experience: 'observe-dock',
    npc: 'courier',
    place: 'dock',
    point: 'berth',
    radius: 5,
    key: 'bench-key',
    handoverLabel: 'Take the key ("Yours, fresh from repair")',
    enterLabel: 'Board and watch from the berth',
  },
]

export interface BenchOptions {
  /** Experience seconds an observe entry lasts (tests shorten it). */
  seconds?: number
  tickMs?: number
}

export class ExperienceBench extends SceneModule {
  readonly id = 'experience-bench'
  private _host: ExperienceHost<Object3D> | null = null
  private visitor: VisitorState = { place: 'deck', distanceTo: { window: 2 }, talkingTo: null }
  private redraw: () => void = () => undefined

  constructor(private readonly opts: BenchOptions = {}) {
    super()
  }

  get host(): ExperienceHost<Object3D> {
    if (!this._host) throw new Error('experience bench: not mounted')
    return this._host
  }

  walk(place: string, distance = 2): void {
    const point = place === 'dock' ? 'berth' : 'window'
    this.visitor = { place, distanceTo: { [point]: distance }, talkingTo: null }
    this.redraw()
  }

  talk(npc: string | null): void {
    this.visitor = { ...this.visitor, talkingTo: npc }
    this.redraw()
  }

  offers(): Offer[] {
    return this.host.offers(this.visitor)
  }

  async take(i = 0): Promise<boolean> {
    const offer = this.offers()[i]
    if (!offer) return false
    const out = await this.host.accept(offer)
    this.redraw()
    return out.ok
  }

  protected async onMount(container: HTMLElement): Promise<void> {
    const { world, release } = borrowWorld()
    this.track('world', release)

    const scene = new Scene()
    scene.background = new Color(paint('tmpl.ext.space'))
    scene.add(new AmbientLight(paint('tmpl.panel'), 1))
    const camera = new PerspectiveCamera(55, 1, 0.1, 200)
    const places: Record<string, Group> = { deck: new Group(), dock: new Group() }
    for (const [id, g] of Object.entries(places)) {
      g.name = `place:${id}`
      scene.add(g)
    }
    this.track('scene', () => {
      for (const g of Object.values(places)) g.removeFromParent()
    })

    this.track('canvas', world.attach('interior', container, (w, h) => {
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }))
    const renderer = world.renderer('interior')

    const seconds = this.opts.seconds ?? 6
    const tickMs = this.opts.tickMs ?? 50
    const host = new ExperienceHost<Object3D>({
      clock: world.clock,
      save: new MemoryWorldSave(),
      entries: [observeEntry({ seconds, tickMs }), observeEntry({ seconds, tickMs }, 'observe-dock')],
      triggers: BENCH_TRIGGERS,
      placeRoot: (p) => places[p],
    })
    this._host = host
    this.track('host', () => (this._host = null)) // `onUnmount` has cancelled an open entry by then

    // --- the base layer's panel -----------------------------------------------------------------------------------
    const panel = document.createElement('div')
    panel.dataset.testid = 'experience-bench'
    panel.style.cssText =
      'position:absolute;left:12px;top:56px;max-width:520px;padding:10px 12px;font:12px/1.5 ui-monospace,monospace;color:#e5e7eb;background:rgba(10,12,16,0.8);border-radius:6px;'
    container.appendChild(panel)
    this.track('dom', () => panel.remove())

    const button = (label: string, testid: string, on: () => void) => {
      const b = document.createElement('button')
      b.textContent = label
      b.dataset.testid = testid
      b.style.cssText = 'display:block;margin:3px 0;padding:3px 8px;background:#1f2937;color:#e5e7eb;border:1px solid #374151;border-radius:4px;cursor:pointer;'
      b.onclick = on
      return b
    }

    this.redraw = () => {
      panel.replaceChildren()
      const head = document.createElement('div')
      const v = this.visitor
      head.textContent =
        host.state === 'base'
          ? `Base layer: visitor at ${v.place}${v.talkingTo ? `, talking to the ${v.talkingTo}` : ''}`
          : `In experience "${host.current}" (${host.state}) at ${host.locks.holder('deck') ? 'deck' : 'dock'} · Space marks · Esc cancels`
      panel.appendChild(head)
      if (host.state === 'base') {
        panel.appendChild(button('Walk to the deck window', 'walk-deck', () => this.walk('deck')))
        panel.appendChild(button('Walk to the dock berth', 'walk-dock', () => this.walk('dock')))
        if (v.place === 'deck') panel.appendChild(button('Talk to the guide', 'talk-guide', () => this.talk('guide')))
        this.offers().forEach((o, i) => panel.appendChild(button(`→ ${o.label}`, `offer-${o.trigger}`, () => void this.take(i))))
      }
      const log = document.createElement('pre')
      log.style.cssText = 'margin:6px 0 0;color:#9ca3af;white-space:pre-wrap;'
      const lines = ['observe', 'observe-dock'].flatMap((id) => host.save.results(id).map((r) => `${r.experience}: ${r.reason} ${JSON.stringify(r.outcome ?? {})}`))
      log.textContent = `save: key ${host.save.hasKey('bench-key') ? 'held' : 'not held'}\n${lines.slice(-6).join('\n')}`
      panel.appendChild(log)
    }
    this.track('return', host.onReturn((e) => {
      this.walk(e.place) // back on the base layer at the anchor
    }))

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && host.state !== 'base') void host.exit('cancelled').then(() => this.redraw(), (err) => console.error('[experience bench] exit failed', err))
    }
    window.addEventListener('keydown', onKey)
    this.track('listener', () => window.removeEventListener('keydown', onKey))

    let raf = 0
    let last = performance.now()
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame)
      world.clock.step(Math.min(0.1, (t - last) / 1000))
      last = t
      const look = host.locks.holder('dock') ? 'dock' : 'deck'
      camera.position.set(look === 'dock' ? 20 : 0, 0, 0)
      places.dock.position.set(20, 0, 0)
      camera.lookAt(camera.position.x, 0, -6)
      renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(frame)
    this.track('raf', () => cancelAnimationFrame(raf))

    ;(window as unknown as { __experienceBench?: unknown }).__experienceBench = this
    this.track('debug', () => delete (window as unknown as { __experienceBench?: unknown }).__experienceBench)
    this.redraw()
  }

  /** Leaving the bench mid-entry cancels it: recorded, its scope closed, before the places go. */
  protected async onUnmount(): Promise<void> {
    try {
      await this._host?.exit('cancelled') // also waits out an entry still loading
    } catch (err) {
      console.error('[experience bench] exit on unmount failed', err) // the bench's own handles are released regardless
    }
  }
}
