// @vitest-environment happy-dom
/**
 * PLAN S4 H4.5 / camera C5 (`docs/specs/camera-control.md` §10): the Playbox's gameplay camera split from its render
 * camera, so a shot can move what is drawn without moving the eye that proximity and streaming are measured from. Its
 * exit check: the Playbox's proximity numbers unchanged.
 *
 * `MAIN_FINGERPRINT` was recorded on `main` `9b610bd` (one camera: the player drove the render camera), before the
 * split. The fingerprint is every frame's proximity report for every planet (distance, closing speed, angular size,
 * band) and the drawn camera's pose, hashed (FNV-1a over their JSON): one digit off anywhere changes it. A scripted
 * session: the overview, a spectator flight to planet-a, boarding, the ship's autopilot to planet-b, leaving, a jump.
 * KNOWN POSITIVE: the same session with the eye nudged 1e-9 units at the start gives another fingerprint.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { EventBus } from '@/vendor/engine-core/EventBus'
import type { ShellContext } from '@/vendor/engine-core'
import { closeWorldSession, openWorldSession } from '@/world/session'
import { fakeBuilders } from '@/world/world.testkit'
import type { WorldRuntime } from '@/world/WorldRuntime'
import { PerspectiveCamera } from 'three'
import { FreeFlyCamera } from '@/layers/system/FreeFlyCamera'
import { PlayboxModule, FIXED_DT } from './PlayboxModule'

/** Recorded on `main` `9b610bd`, before the gameplay / render camera split. */
const MAIN_FINGERPRINT = '86d0617f'

const ctx = (): ShellContext => ({ eventBus: new EventBus(), locale: 'en', navigate: vi.fn() })
type Steppable = { frame(now: number): void; lastTime: number }

let world: WorldRuntime
beforeAll(() => {
  vi.stubGlobal('Worker', class { onmessage = null; postMessage() {} terminate() {} })
  vi.stubGlobal('requestAnimationFrame', () => 0)
  world = openWorldSession(fakeBuilders())
})
afterAll(() => {
  closeWorldSession(world)
  vi.unstubAllGlobals()
})

async function session(nudge = 0): Promise<{ hash: string; frames: number; bands: string[]; moving: number }> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const m = new PlayboxModule()
  await m.mount(container, ctx())
  world.clock.t = 0
  const s = m as unknown as Steppable
  const pb = window.__universe!.playbox!
  const run = (id: string) => m.actions().find((a) => a.id === id)!.run()
  let h = 0x811c9dc5
  let frames = 0
  const bands = new Set<string>()
  let moving = 0
  const frame = () => {
    s.frame(s.lastTime + FIXED_DT * 1000 + 0.01)
    const c = pb.layer.camera
    const rec = { d: pb.layer.planetDetail().map((p) => p.proximity), c: [c.position.toArray(), c.quaternion.toArray()] }
    for (const p of rec.d) if (p) for (const b of p.bands) bands.add(`${p.id}:${b}`)
    if (rec.d.some((p) => p && p.closingSpeed !== 0)) moving++
    const json = JSON.stringify(rec)
    for (let i = 0; i < json.length; i++) h = Math.imul(h ^ json.charCodeAt(i), 0x01000193) >>> 0
    frames++
  }
  pb.overview()
  if (nudge) pb.player.camera.position.x += nudge
  for (let i = 0; i < 60; i++) frame()
  run('fly-a')
  for (let i = 0; i < 400; i++) frame()
  run('ship-b')
  for (let i = 0; i < 400; i++) frame()
  run('board') // aboard → leave
  for (let i = 0; i < 120; i++) frame()
  pb.teleport([0, 50, 200], [0, 0, 0])
  for (let i = 0; i < 60; i++) frame()
  await m.unmount()
  container.remove()
  return { hash: h.toString(16).padStart(8, '0'), frames, bands: [...bands], moving }
}

describe('C5: the Playbox eye split from its render camera, proximity unchanged against main', () => {
  it('the scripted session’s proximity fingerprint equals main’s', async () => {
    const r = await session()
    console.info(`[C5 playbox fingerprint] ${r.hash} over ${r.frames} frames (${r.moving} with a closing speed); bands entered ${r.bands.join(', ')} (main ${MAIN_FINGERPRINT})`)
    expect(r.frames).toBe(1040)
    expect(r.bands.length).toBeGreaterThan(0) // the session reaches the detail bands: the numbers are exercised
    expect(r.moving).toBeGreaterThan(500)
    expect(r.hash).toBe(MAIN_FINGERPRINT)
  }, 120_000)

  it('KNOWN POSITIVE: the eye 1e-9 units off at the start gives another fingerprint', async () => {
    const r = await session(1e-9)
    expect(r.hash).not.toBe(MAIN_FINGERPRINT)
  }, 120_000)

  it('a shot moving the render camera leaves the eye proximity reads; KNOWN POSITIVE: with one camera it moves it', async () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const m = new PlayboxModule()
    await m.mount(container, ctx())
    const s = m as unknown as Steppable
    const pb = window.__universe!.playbox!
    for (let i = 0; i < 10; i++) s.frame(s.lastTime + FIXED_DT * 1000 + 0.01)
    const dist = () => pb.layer.planetDetail().find((p) => p.id === 'planet-a')!.proximity!.distance
    const before = dist()
    const away = pb.layer.camera.position.clone().addScalar(5_000) // a shot elsewhere
    pb.layer.camera.position.copy(away)
    pb.layer.tick(FIXED_DT)
    const split = Math.abs(dist() - before)
    pb.layer.eye = pb.layer.camera // the known positive: one camera, as before the split
    pb.layer.camera.position.copy(away)
    pb.layer.tick(FIXED_DT)
    const joined = Math.abs(dist() - before)
    await m.unmount()
    container.remove()
    console.info(`[C5 playbox eye] a shot 8,660 units away moves planet-a's proximity distance by ${split.toExponential(2)} (split) vs ${joined.toFixed(0)} (one camera)`)
    expect(split).toBeLessThan(1)
    expect(joined).toBeGreaterThan(1_000)
  }, 120_000)

  it('the free-fly input gate: off, W moves nothing; KNOWN POSITIVE: on, it moves the camera', () => {
    const moved = (enabled: boolean) => {
      const dom = document.createElement('div')
      const cam = new PerspectiveCamera()
      const c = new FreeFlyCamera(cam, dom, 10)
      c.inputEnabled = enabled
      dom.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
      for (let i = 0; i < 10; i++) c.update(1 / 60)
      c.dispose()
      return cam.position.length()
    }
    expect(moved(false)).toBe(0)
    expect(moved(true)).toBeGreaterThan(0.1)
  })
})
