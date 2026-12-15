/** Readouts R5's mount: the line rides the body's group in the star frame's axes, AR and the ground hide it, the orbit view's stale frame clears it. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three'
import type { BenchPilot } from '@/forge/pilot'
import type { StationLayer } from '@/station/StationLayer'
import { arView } from '@/ui/arView'
import { circularSpeed } from '@/vehicles/shipPhysics'
import { STALE_MS } from './flightMarkersMount'
import { PATH_EVERY_MS, mountHelmOrbitLine } from './orbitLineMount'

const U = 1 / 250

function rig() {
  const scene = new Scene()
  const planet = new Group()
  planet.name = 'planet-a'
  planet.position.set(4e6, 1e3, -2e6) // layer units
  planet.rotation.y = 0.7 // the planet's spin
  scene.add(planet)
  const beforeOutside = new Set<(dt: number, eye: PerspectiveCamera) => void>()
  // a frame tree with the station far away from her (its reach never catches her) and the planet at the origin
  const frames = { pose: (id: string, _t: number, out: { position: Vector3 }) => (out.position.set(id === 'station' ? 1e9 : 0, 0, 0), out) }
  const layer = { beforeOutside, system: { scene, frames, params: { unitsPerMetre: U } }, spec: { id: 'station' }, simTime: 0 } as unknown as StationLayer
  const mu = 3.986e8
  const rel = new Vector3(70_000, 0, 0)
  const ship = { frame: { id: 'planet-a', mu, radius: 64_000, surfaceRadius: 64_500, soiRadius: 4e6 }, rel, vel: new Vector3(0, 0, -circularSpeed(mu, 70_000)), orbitRadius: NaN, settled: false, accel: 25_000, reference: null }
  const pilot = { ship, steeredBy: 'none', craft: { position: new Vector3() } } as unknown as BenchPilot & { steeredBy: string }
  const wall = { t: 0 }
  const dispose = mountHelmOrbitLine(layer, { pilot: () => pilot }, arView, () => wall.t)
  const eye = new PerspectiveCamera()
  const frame = () => {
    wall.t += 16
    for (const f of beforeOutside) f(1 / 60, eye)
    scene.updateMatrixWorld()
  }
  const holder = () => planet.children.find((c) => c.name === 'her-orbit')
  return { frame, holder, planet, pilot, rel, dispose, wall, scene }
}

describe('R5 her orbit line at the helm', () => {
  afterEach(() => (arView.set(true), vi.useRealTimers()))

  it('hangs on her body, in the star frame: its first point is her place (KP: the planet turn not undone puts it elsewhere)', () => {
    const r = rig()
    r.frame()
    const h = r.holder()!
    expect(h.visible).toBe(true)
    const line = h.children[0] as unknown as { geometry: { getAttribute(n: string): { getX(i: number): number; getY(i: number): number; getZ(i: number): number; count: number } } } & Group
    const pos = line.geometry.getAttribute('position')
    const first = line.localToWorld(new Vector3(pos.getX(0), pos.getY(0), pos.getZ(0)))
    const want = r.planet.position.clone().addScaledVector(r.rel, U)
    expect(first.distanceTo(want)).toBeLessThan(1e-3)
    // known positive: without undoing the turn the same point lands off by her radius × the angle
    const turned = r.planet.localToWorld(r.rel.clone().multiplyScalar(U))
    expect(turned.distanceTo(want)).toBeGreaterThan(100)
    // the alpha fades ahead
    const col = line.geometry.getAttribute('color') as unknown as { getW(i: number): number }
    expect(col.getW(0)).toBeGreaterThan(col.getW(200))
    r.dispose()
    expect(r.holder()).toBeUndefined()
  })

  it('AR off hides it at once and keeps it hidden (KP: on, it shows)', () => {
    const r = rig()
    r.frame()
    expect(r.holder()!.visible).toBe(true)
    arView.set(false)
    expect(r.holder()!.visible).toBe(false)
    r.frame()
    expect(r.holder()!.visible).toBe(false)
    arView.set(true)
    r.frame()
    expect(r.holder()!.visible).toBe(true)
    r.dispose()
  })

  it('predicted again at most every PATH_EVERY_MS, at once when her hold changes; between, only its start follows her every frame (the flicker: it lagged her up to 11 px)', () => {
    const r = rig()
    r.frame()
    const line = r.holder()!.children[0] as unknown as { geometry: { getAttribute(n: string): { getX(i: number): number; needsUpdate: boolean; version: number } } }
    const pos = () => line.geometry.getAttribute('position')
    const x0 = pos().getX(0)
    const x1 = pos().getX(1)
    r.rel.x += 500
    const v = pos().version
    r.frame() // 16 ms on: the path stands, its start is on her
    expect(pos().getX(0)).toBe(x0 + 500)
    expect(pos().getX(1)).toBe(x1) // not predicted again
    expect(pos().version).toBeGreaterThan(v) // uploaded
    r.wall.t += PATH_EVERY_MS
    r.rel.x += 300
    r.frame()
    expect(pos().getX(0)).toBe(x0 + 800)
    expect(pos().getX(1)).not.toBe(x1) // predicted again from her new place
    r.pilot.steeredBy = 'ground' // a hold change: at once
    r.frame()
    expect(r.holder()!.visible).toBe(false)
    r.dispose()
  })

  it('the ground holding her (hovering) and no body: no line', () => {
    const r = rig()
    r.frame()
    r.pilot.steeredBy = 'ground'
    r.frame()
    expect(r.holder()!.visible).toBe(false)
    r.pilot.steeredBy = 'none'
    ;(r.pilot.ship as { frame: unknown }).frame = null
    r.frame()
    expect(r.holder()!.visible).toBe(false)
    r.dispose()
  })

  it('the orbit view (no helm frame drawn) clears it after the stale time', () => {
    vi.useFakeTimers()
    const r = rig()
    r.frame()
    expect(r.holder()!.visible).toBe(true)
    r.wall.t += STALE_MS + 50
    vi.advanceTimersByTime(STALE_MS)
    expect(r.holder()!.visible).toBe(false)
    r.dispose()
  })
})
