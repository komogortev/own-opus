// @vitest-environment happy-dom
/**
 * Readouts R3 under pause world (launch-path session, 2026-12-14: "R3's markers and distance must freeze while
 * paused"): paused, her direction and the aim figure are held; KNOWN POSITIVE unpaused they follow.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3 } from 'three'
import type { BenchPilot } from '@/forge/pilot'
import type { StationLayer } from '@/station/StationLayer'
import { AIM_EVERY_MS, STALE_MS, mountHelmMarkers } from './flightMarkersMount'

function rig() {
  const scene = new Scene()
  const wall = new Mesh(new BoxGeometry(100, 100, 2), new MeshBasicMaterial())
  wall.position.set(0, 0, -300)
  scene.add(wall)
  scene.updateMatrixWorld(true)
  const beforeOutside = new Set<(dt: number, eye: PerspectiveCamera) => void>()
  const layer = { beforeOutside, outside: { scene, tern: { loaded: undefined } } } as unknown as StationLayer
  const container = document.createElement('div')
  Object.defineProperty(container, 'clientWidth', { value: 800 })
  Object.defineProperty(container, 'clientHeight', { value: 400 })
  const v = new Vector3(0, 0, -50)
  const pilot = { motionInCraft: (o: Vector3) => o.copy(v), gaugeFill: () => 0.5 } as unknown as BenchPilot
  const clock = { paused: false, t: 0, now() { return this.t } }
  const wall0 = { t: 0 }
  const dispose = mountHelmMarkers(container, layer, { pilot: () => pilot, views: () => undefined }, clock, () => wall0.t)
  const eye = new PerspectiveCamera(60, 2, 0.1, 1e5)
  eye.lookAt(0, 0, -1)
  const frame = (ms: number) => {
    wall0.t += ms
    if (!clock.paused) clock.t += ms
    for (const f of beforeOutside) f(clock.paused ? 0 : ms / 1000, eye)
  }
  const pro = () => (container.querySelector('[data-testid=marker-prograde]') as SVGElement).style.transform
  const aim = () => container.querySelector('[data-testid=aim-distance]')!.textContent
  const shown = () => [...container.querySelectorAll<HTMLElement>('[data-testid]')].filter((e) => e.style.display !== 'none').map((e) => e.dataset.testid)
  return { v, wall, clock, frame, pro, aim, eye, dispose, wall0, shown }
}

describe('R3 markers and aim distance under pause world', () => {
  it('paused: the markers and the figure hold while her motion and the aim change; resumed, they follow', () => {
    const r = rig()
    r.frame(16)
    const pro0 = r.pro()
    expect(pro0).toBe('translate(400.0px,200.0px)')
    expect(r.aim()).toBe('299 m')
    r.clock.paused = true
    r.v.set(50, 0, -50) // her motion turns, the wall moves: neither may show while paused
    r.wall.position.z = -600
    r.wall.updateMatrixWorld()
    for (let i = 0; i < 30; i++) r.frame(16)
    expect(r.pro()).toBe(pro0)
    expect(r.aim()).toBe('299 m')
    r.clock.paused = false // KNOWN POSITIVE: the same frames unpaused show both changes
    r.frame(AIM_EVERY_MS)
    expect(r.pro()).not.toBe(pro0)
    expect(r.aim()).toBe('599 m')
    r.dispose()
  })

  it('paused, he may look round: the held direction stays on her motion, not on the screen', () => {
    const r = rig()
    r.frame(16)
    r.clock.paused = true
    r.eye.lookAt(0.3, 0, -1)
    r.eye.updateMatrixWorld()
    r.frame(16)
    expect(r.pro()).not.toBe('translate(400.0px,200.0px)')
    r.dispose()
  })

  afterEach(() => vi.useRealTimers())
  it('the orbit view (the station scene not drawn): after a moment none of them stands; KNOWN POSITIVE drawn, they show', () => {
    vi.useFakeTimers()
    const r = rig()
    r.frame(16)
    vi.advanceTimersByTime(STALE_MS * 3) // frames keep coming: no hiding
    expect(r.shown()).toContain('marker-prograde')
    r.wall0.t += STALE_MS * 2 // the station scene stops drawing
    vi.advanceTimersByTime(STALE_MS)
    expect(r.shown()).toEqual(['flight-markers'])
    r.frame(16) // back inside
    expect(r.shown()).toContain('aim-distance')
    r.dispose()
  })
})
