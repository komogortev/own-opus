// @vitest-environment happy-dom
/**
 * The station scene's two views (Q105 option A): a switch swaps the world's canvases in the container and what the
 * frame draws; the interior canvas comes back unchanged, the orbit view is made per trip out and disposed on the way in.
 */
import { describe, expect, it, vi } from 'vitest'
import { WorldRuntime } from '@/world/WorldRuntime'
import { fakeBuilders } from '@/world/world.testkit'
import type { OrbitView, OrbitViewFactory } from '@/world/views'
import { StationViews } from './stationViews'

function rig(orbit?: OrbitViewFactory) {
  const world = new WorldRuntime(fakeBuilders())
  const container = document.createElement('div')
  const changes: string[] = []
  const views = new StationViews({ world, container, orbit, feet: () => [1, 2, 3], onSize: () => undefined, onChange: (v) => changes.push(v) })
  const interior = world.renderer('interior').domElement
  return { world, container, views, interior, changes }
}

/** An orbit view that lends the space canvas like the real one and counts its frames. */
function orbitFactory() {
  const made: { focus?: readonly number[]; focusNow?: () => readonly number[]; frames: number; disposed: boolean }[] = []
  const factory: OrbitViewFactory = async (world, container, focusM, focusNow) => {
    const off = world.attach('space', container, () => undefined)
    const v = { focus: focusM, focusNow, frames: 0, disposed: false }
    made.push(v)
    return { frame: () => void v.frames++, dispose: () => ((v.disposed = true), off()) } satisfies OrbitView
  }
  return { factory, made }
}

describe('StationViews', () => {
  it('starts inside with the interior canvas in the container', () => {
    const { container, interior, views } = rig()
    expect(views.view).toBe('inside')
    expect(container.firstChild).toBe(interior)
  })

  it('Tab out: the space canvas replaces the interior one, centred on his feet; Tab in: the same interior canvas is back', async () => {
    const o = orbitFactory()
    const { world, container, interior, views, changes } = rig(o.factory)
    await views.set('orbit')
    expect(container.contains(interior)).toBe(false)
    expect(container.firstChild).toBe(world.renderer('space').domElement)
    expect(o.made[0]!.focus).toEqual([1, 2, 3])
    expect(o.made[0]!.focusNow?.()).toEqual([1, 2, 3]) // what he drives, read live each frame (owner 2026-12-13)
    const inside = vi.fn()
    views.frame(0.016, inside)
    expect(inside).not.toHaveBeenCalled()
    expect(o.made[0]!.frames).toBe(1)

    await views.set('inside')
    expect(o.made[0]!.disposed).toBe(true)
    expect(container.firstChild).toBe(interior)
    expect(container.childElementCount).toBe(1)
    views.frame(0.016, inside)
    expect(inside).toHaveBeenCalledOnce()
    expect(changes).toEqual(['orbit', 'inside'])
    expect(world.builds.get('renderer:interior')).toBe(1) // borrowed again, never rebuilt
  })

  it('an orbit view still being made when he comes back in is disposed, not shown', async () => {
    const o = orbitFactory()
    const { container, interior, views } = rig(o.factory)
    const out = views.set('orbit')
    await views.set('inside')
    await out
    expect(o.made[0]!.disposed).toBe(true)
    expect(views.view).toBe('inside')
    expect(container.firstChild).toBe(interior)
  })

  it('without an orbit factory, or when it fails, he stays inside', async () => {
    const plain = rig()
    await plain.views.set('orbit')
    expect(plain.views.view).toBe('inside')

    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const broken = rig(async () => Promise.reject(new Error('no GL')))
    await broken.views.set('orbit')
    expect(broken.views.view).toBe('inside')
    expect(broken.container.firstChild).toBe(broken.interior)
    expect(err).toHaveBeenCalled()
    err.mockRestore()
  })

  it('dispose takes its canvas out and leaves the renderers to the world', async () => {
    const o = orbitFactory()
    const { world, container, views } = rig(o.factory)
    await views.set('orbit')
    views.dispose()
    expect(container.childElementCount).toBe(0)
    expect(o.made[0]!.disposed).toBe(true)
    expect(world.isDisposed).toBe(false)
  })
})
