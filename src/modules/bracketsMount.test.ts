// @vitest-environment happy-dom
/** Readouts R4's mount on the toy tree: the click locks and lets go, AR off ignores it, the orbit view clears it. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PerspectiveCamera, Sphere, Vector3 } from 'three'
import type { BenchPilot } from '@/forge/pilot'
import type { StationLayer } from '@/station/StationLayer'
import { TOY } from '@/universe/profiles'
import { UniverseFrames } from '@/universe/station'
import { arView } from '@/ui/arView'
import { BRACKETS, STATION_BODY, bracketTargets } from './bracketTargets'
import { mountHelmBrackets } from './bracketsMount'
import { STALE_MS } from './flightMarkersMount'

function rig() {
  const frames = new UniverseFrames(TOY.planets, TOY.station)
  const beforeOutside = new Set<(dt: number, eye: PerspectiveCamera) => void>()
  const station = new Sphere(new Vector3(), 800)
  const layer = { beforeOutside, system: { frames }, spec: { id: TOY.station.id }, simTime: 5000, outside: { station } } as unknown as StationLayer
  const container = document.createElement('div')
  Object.defineProperty(container, 'clientWidth', { value: 1600 })
  Object.defineProperty(container, 'clientHeight', { value: 900 })
  container.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1600, height: 900 }) as DOMRect
  const pilot = { craft: { position: new Vector3(0, -40_000, 0) }, where: { frame: null }, ship: { vel: new Vector3(), frame: null } } as unknown as BenchPilot
  const wall = { t: 0 }
  const dispose = mountHelmBrackets(container, layer, { pilot: () => pilot }, () => wall.t)
  // the eye far below the station, looking at planet b: small, far, alone in the view
  const eye = new PerspectiveCamera(60, 16 / 9, 0.05, 400) // the helm's camera (StationLayer: far 400 m)
  eye.position.copy(pilot.craft.position)
  const target = bracketTargets(frames, TOY.station.id, station, 5000).find((g) => g.id === TOY.planets[1]!.id)!
  eye.lookAt(target.scene)
  eye.updateMatrixWorld()
  const frame = () => {
    wall.t += 16
    for (const f of beforeOutside) f(1 / 60, eye)
  }
  const boxes = () => [...container.querySelectorAll<HTMLElement>('[data-testid=bracket]')].filter((e) => e.style.display !== 'none' && (e.parentElement as HTMLElement).style.display !== 'none')
  const canvas = document.createElement('canvas')
  container.appendChild(canvas)
  const click = (x: number, y: number, on: Element = canvas) => on.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: x, clientY: y, bubbles: true }))
  return { frame, boxes, click, dispose, wall, target, container }
}

describe('the station bracket is its body, not its arrays (on-screen pass)', () => {
  it('toy: the station target is the dock ring (+10 %), well inside the arrays\' 2.3 km sphere; from 11 km it reads small (the real centre sits off the ring: small from ~10.4 km)', () => {
    const frames = new UniverseFrames(TOY.planets, TOY.station)
    const ts = bracketTargets(frames, TOY.station.id, new Sphere(new Vector3(), 2300), 5000)
    const st = ts.find((t) => t.cls === 'Station')!
    const ring = Math.max(...ts.filter((t) => t.cls === 'Dock').map((d) => d.scene.length()))
    expect(st.radius).toBeCloseTo(ring * STATION_BODY, 6)
    const px = (r: number) => 2 * Math.atan(r / 11_000) * 500 // the helm's 65° camera, 638 px high
    expect(px(st.radius)).toBeLessThan(BRACKETS.maxPx)
    expect(px(2300)).toBeGreaterThan(BRACKETS.maxPx) // KNOWN POSITIVE: by the sphere it was "large"
  })
})

describe('R4 brackets at the helm: the lock', () => {
  afterEach(() => (arView.set(true), vi.useRealTimers()))
  it('a click on the bracket locks it (speed and closing time under it); the same click lets go', () => {
    const r = rig()
    r.frame()
    const b = r.boxes().find((e) => e.dataset.id === r.target.id)!
    expect(b.textContent).toMatch(/^Planet b · /)
    r.click(800, 450)
    r.frame()
    expect(r.boxes().find((e) => e.dataset.id === r.target.id)!.textContent).toMatch(/m\/s · /)
    r.click(800, 450)
    r.frame()
    expect(r.boxes().find((e) => e.dataset.id === r.target.id)!.textContent).not.toMatch(/m\/s/)
    r.click(10, 10) // KNOWN POSITIVE: a click beside it locks nothing
    r.frame()
    expect(r.boxes().find((e) => e.dataset.id === r.target.id)!.textContent).not.toMatch(/m\/s/)
    const option = document.createElement('button') // a dialogue option over it: its click is not a lock
    r.container.appendChild(option)
    r.click(800, 450, option)
    r.frame()
    expect(r.boxes().find((e) => e.dataset.id === r.target.id)!.textContent).not.toMatch(/m\/s/)
    r.dispose()
  })

  it('AR off: nothing shows and the click locks nothing', () => {
    const r = rig()
    r.frame()
    arView.set(false)
    r.click(800, 450)
    r.frame()
    expect(r.boxes()).toEqual([])
    arView.set(true)
    r.frame()
    expect(r.boxes().find((e) => e.dataset.id === r.target.id)!.textContent).not.toMatch(/m\/s/)
    r.dispose()
  })

  it('the orbit view (the station scene not drawn): the brackets clear', () => {
    vi.useFakeTimers()
    const r = rig()
    r.frame()
    expect(r.boxes().length).toBeGreaterThan(0)
    r.wall.t += STALE_MS * 2
    vi.advanceTimersByTime(STALE_MS)
    expect(r.boxes()).toEqual([])
    r.dispose()
  })
})
