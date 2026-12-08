/**
 * The toy experience that proves the contract (H1 step 2): "Observe" — a timed minigame at a place. The visitor watches
 * a body rise over the window for `seconds` of the experience's own clock and marks sightings (Space). It ends itself
 * (`done`, outcome: marks and the time watched) or is cancelled from outside (Esc in the bench, the host's `exit`).
 *
 * It owns what a real experience owns, all through its scope: a geometry and a material on the anchor's root, a
 * keyboard listener, a fixed-step interval that advances its local clock window. `leak` plants one defect for the
 * exit test's known positives: an extra geometry outside the scope, or a window listener outside it.
 */
import { Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry, type Object3D } from 'three'
import { paint } from '@/render/palette'
import type { Experience, ExperienceResult, ExperienceWorld, ExitReason, Anchor } from '../contract'

export interface ObserveOptions {
  /** Experience-clock seconds to watch before it ends itself (done). */
  seconds: number
  /** Real milliseconds per tick (the interval); each tick steps the local clock by `tickMs / 1000`. */
  tickMs?: number
  /** Known-positive defects (tests only). */
  leak?: 'geometry' | 'listener'
}

export function createObserve(opts: ObserveOptions, id = 'observe'): Experience<Object3D> {
  const tickMs = opts.tickMs ?? 50
  let world: ExperienceWorld | null = null
  let body: Mesh | null = null
  let marks = 0

  return {
    id,
    clock: { mode: 'window', start: 0, scale: 1 },

    enter(w: ExperienceWorld, anchor: Anchor<Object3D>): void {
      world = w
      marks = 0
      const { scope } = w

      const geo = new SphereGeometry(0.6, 16, 12)
      const mat = new MeshBasicMaterial({ color: paint('tmpl.glass') }) // a pale body against the dark; a palette slot (E1)
      body = new Mesh(geo, mat)
      body.name = 'observe:body'
      body.position.set(0, -1, -6)
      anchor.root.add(body)
      const mesh = body
      scope.track('geometry', () => geo.dispose())
      scope.track('material', () => mat.dispose())
      scope.track('node', () => mesh.removeFromParent())

      scope.listen(window, 'keydown', (e) => {
        if ((e as KeyboardEvent).code === 'Space') marks++
      })

      scope.interval(() => {
        if (!scope.open) return
        w.clock.step(tickMs / 1000)
        const k = Math.min(1, w.clock.t / opts.seconds)
        mesh.position.y = -1 + 3 * k // it rises over the window
        if (w.clock.t >= opts.seconds) w.requestExit('done')
      }, tickMs)

      if (opts.leak === 'geometry') {
        // the planted defect: a halo made and hung on the place, never disposed nor taken down
        const halo = new Mesh(new RingGeometry(0.8, 0.9, 24), mat)
        halo.name = 'observe:leaked-halo'
        anchor.root.add(halo)
      }
      if (opts.leak === 'listener') {
        // the planted defect: a listener added behind the scope's back
        window.addEventListener('resize', () => undefined)
      }
    },

    exit(reason: ExitReason): ExperienceResult['outcome'] {
      const seconds = world ? Math.round(world.clock.t * 1000) / 1000 : 0
      world = null
      body = null
      return reason === 'done' ? { marks, seconds, seen: true } : { marks, seconds, seen: false }
    },
  }
}
