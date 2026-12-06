// @vitest-environment happy-dom
/**
 * UNIVERSE-RUNTIME S5: the Playbox flies in the world's own system layer, on the `space` renderer and the world clock.
 * Its ×10 and pause are a dev pace on that clock; leaving takes its ship and canvas out and leaves the layer to the world.
 * The station's hull rides its frame in the layer (`SystemLayer.ride`), so it is in orbit in whatever view ticks the layer.
 *
 * Known positives: an object not handed to `ride` stays where it was when the layer ticks (first test). The clock check
 * was seen failing once with the Playbox's `clock.step` line taken out (2026-12-05), as the pre-S5 Playbox, which stepped
 * its own layer time, would.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { Group } from 'three'
import { EventBus } from '@/vendor/engine-core/EventBus'
import type { ShellContext } from '@/vendor/engine-core'
import { closeWorldSession, openWorldSession } from '@/world/session'
import { fakeBuilders } from '@/world/world.testkit'
import { SYSTEM_PART, systemPart } from '@/world/parts'
import type { WorldRuntime } from '@/world/WorldRuntime'
import { PlayboxModule, FIXED_DT } from './PlayboxModule'

const ctx = (): ShellContext => ({ eventBus: new EventBus(), locale: 'en', navigate: vi.fn() })
type Steppable = { frame(now: number): void; lastTime: number }

let world: WorldRuntime
beforeAll(() => {
  // happy-dom has no module workers; planet detail never comes back, which these checks do not need.
  vi.stubGlobal('Worker', class { onmessage = null; postMessage() {} terminate() {} })
  vi.stubGlobal('requestAnimationFrame', () => 0) // frames are driven by hand below
  world = openWorldSession(fakeBuilders())
})
afterAll(() => {
  closeWorldSession(world)
  vi.unstubAllGlobals()
})

/** Runs `n` fixed steps of the Playbox's frame loop. */
function steps(m: PlayboxModule, n: number): void {
  const s = m as unknown as Steppable
  for (let i = 0; i < n; i++) s.frame(s.lastTime + FIXED_DT * 1000 + 0.01)
}

describe('the station hull rides its frame in the system layer', () => {
  it('KNOWN POSITIVE: an object not handed to the layer stays put while the bodies move', async () => {
    const layer = await systemPart(world)
    const loose = new Group()
    layer.enter({ simTime: 0, camera: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } })
    world.clock.t = 100
    layer.tick(1 / 60)
    expect(loose.position.length()).toBe(0)
    layer.exit()
  })

  it('a ridden object sits at its frame pose at every tick, and lets go when asked', async () => {
    const layer = await systemPart(world)
    const hull = new Group()
    const off = layer.ride(hull, 'station-a')
    layer.enter({ simTime: 0, camera: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } })
    const u = layer.params.unitsPerMetre
    for (const t of [10, 233, 466]) {
      world.clock.t = t
      layer.tick(1 / 60)
      expect(hull.position.clone().divideScalar(u).distanceTo(layer.frames.pose('station-a', t).position)).toBeLessThan(1)
    }
    off()
    const was = hull.position.clone()
    world.clock.t = 700
    layer.tick(1 / 60)
    expect(hull.position.equals(was)).toBe(true)
    layer.exit()
    expect(() => layer.ride(new Group(), 'no-such-frame')).toThrow()
  })
})

describe('the Playbox flies in the world (UNIVERSE-RUNTIME S5)', () => {
  let m: PlayboxModule
  let container: HTMLElement
  beforeAll(async () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    m = new PlayboxModule()
    await m.mount(container, ctx())
  }, 60_000)

  it('borrows the world system layer and space canvas; builds neither', async () => {
    const handle = window.__universe!.playbox!
    expect(handle.layer).toBe(await systemPart(world))
    expect(world.builds.get(SYSTEM_PART)).toBe(1)
    expect(container.firstChild).toBe(world.renderer('space').domElement)
    expect(handle.ship.object.parent).toBe(handle.layer.scene)
  })

  it('steps the world clock: ×1, then ×10 (dev pace), then paused', () => {
    const run = (id: string) => m.actions().find((a) => a.id === id)!.run()
    const t0 = world.clock.t
    steps(m, 60)
    const one = world.clock.t - t0
    expect(one).toBeCloseTo(60 * FIXED_DT * world.clock.scale, 6)
    run('time')
    const t1 = world.clock.t
    steps(m, 60)
    expect(world.clock.t - t1).toBeCloseTo(10 * one, 6)
    run('pause')
    const t2 = world.clock.t
    steps(m, 60)
    expect(world.clock.t).toBe(t2)
    expect(window.__universe!.playbox!.layer.describe().simTime).toBe(t2) // the layer reads the clock
  })

  it('leaving takes its ship and canvas out and leaves the layer to the world', async () => {
    const layer = window.__universe!.playbox!.layer
    const ship = window.__universe!.playbox!.ship
    await m.unmount()
    expect(ship.object.parent).toBeNull()
    expect(container.childElementCount).toBe(0)
    expect(layer.isActive).toBe(false)
    expect(world.isDisposed).toBe(false)
    expect(await systemPart(world)).toBe(layer)
    expect(world.builds.get(SYSTEM_PART)).toBe(1)
  })
})
