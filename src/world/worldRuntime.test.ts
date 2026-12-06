// @vitest-environment happy-dom
/**
 * The universe runtime's own contract (docs/architecture/UNIVERSE-RUNTIME.md): a part is built once and shared, a new
 * stamp rebuilds it, the renderers are made once per kind, the clock follows the Settings pace, and closing the session
 * disposes everything newest first and returns the ledger to where it was.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { WorldRuntime } from './WorldRuntime'
import { fakeBuilders } from './world.testkit'
import { resourceLedger } from './ledger'
import { borrowWorld, closeWorldSession, currentWorld, openWorldSession } from './session'
import { timeSettings } from '@/universe/timeSettings'

afterEach(() => {
  const w = currentWorld()
  if (w) closeWorldSession(w)
  timeSettings.reset()
})

describe('WorldRuntime', () => {
  it('builds a part once and hands every asker the same instance', async () => {
    const w = new WorldRuntime(fakeBuilders())
    let n = 0
    const build = () => ({ id: ++n })
    const a = await w.part('system', build, () => undefined)
    const b = await w.part('system', build, () => undefined)
    expect(b).toBe(a)
    expect(n).toBe(1)
    expect(w.builds.get('system')).toBe(1)
    w.dispose()
  })

  it('rebuilds a part asked under another stamp (a new profile grade), disposing the old one', async () => {
    const w = new WorldRuntime(fakeBuilders())
    const gone: number[] = []
    let n = 0
    const a = await w.part('system', () => ++n, (v) => gone.push(v), 'toy')
    const b = await w.part('system', () => ++n, (v) => gone.push(v), 'pseudo-real')
    await Promise.resolve()
    expect([a, b]).toEqual([1, 2])
    expect(gone).toEqual([1])
    expect(w.builds.get('system')).toBe(2)
    w.dispose()
  })

  it('disposes parts newest first, then the renderers, and the ledger returns to its baseline', async () => {
    const live = resourceLedger.live
    const builders = fakeBuilders()
    const w = new WorldRuntime(builders)
    const order: string[] = []
    await w.part('system', () => 's', () => order.push('system'))
    await w.part('orbit-hull', () => 'h', () => order.push('orbit-hull'))
    expect(w.renderer('space')).toBe(w.renderer('space'))
    w.renderer('interior')
    expect(builders.made).toHaveLength(2)
    expect(resourceLedger.liveKinds()).toMatchObject({ 'world:system': 1, 'world:orbit-hull': 1, 'world:renderer:space': 1 })
    expect(resourceLedger.live - live).toBe(4)
    w.dispose()
    await Promise.resolve()
    await Promise.resolve()
    expect(order).toEqual(['orbit-hull', 'system'])
    expect(builders.disposed).toBe(2)
    expect(resourceLedger.live).toBe(live)
    expect(() => w.part('system', () => 1, () => undefined)).toThrow(/after the session closed/)
  })

  it('lends the canvas to a container and takes it back without disposing the renderer', () => {
    const builders = fakeBuilders()
    const w = new WorldRuntime(builders)
    const a = document.createElement('div')
    const b = document.createElement('div')
    const sizes: number[] = []
    const off = w.attach('space', a, (wd) => sizes.push(wd))
    const canvas = w.renderer('space').domElement
    expect(canvas.parentElement).toBe(a)
    expect(sizes).toHaveLength(1) // told its size at once
    off()
    expect(canvas.parentElement).toBeNull()
    w.attach('space', b, () => undefined)
    expect(w.renderer('space').domElement).toBe(canvas)
    expect(canvas.parentElement).toBe(b)
    expect(builders.disposed).toBe(0)
    w.dispose()
  })

  it('keeps one clock at the Settings pace', () => {
    const w = new WorldRuntime(fakeBuilders())
    expect(w.clock.scale).toBe(timeSettings.get().timeScale)
    timeSettings.set({ timeScale: 2 })
    expect(w.clock.scale).toBe(2)
    w.clock.step(1)
    expect(w.clock.t).toBe(2)
    w.dispose()
    timeSettings.set({ timeScale: 4 })
    expect(w.clock.scale).toBe(2) // a closed world no longer listens
  })
})

describe('world session', () => {
  it('lends the open session to every borrower, and a private world when none is open', () => {
    const s = openWorldSession(fakeBuilders())
    const a = borrowWorld()
    const b = borrowWorld()
    expect(a.world).toBe(s)
    expect(b.world).toBe(s)
    a.release()
    expect(s.isDisposed).toBe(false) // a borrower never closes the session
    closeWorldSession(s)
    expect(currentWorld()).toBeNull()
    const own = borrowWorld()
    expect(own.world).not.toBe(s)
    own.release()
    expect(own.world.isDisposed).toBe(true)
  })
})
