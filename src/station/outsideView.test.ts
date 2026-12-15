/**
 * The outside pass (owner 2026-12-07: "draw the exterior so the bays see the wings"). The wings must sit inside this
 * pass's depth range from a bay's window, and they did not in either pass that existed (known positives): the system
 * pass hides the hull from inside and clips at 20 m, the interior's far plane is 400 m.
 */
import { describe, expect, it } from 'vitest'
import { Box3, PerspectiveCamera, Sphere, Vector3, type WebGLRenderer } from 'three'
import { SOLAR, WING_LEN } from '@/entities/defs/stationExterior'
import { RING } from '@/universe/stationShape'
import { BAY_SEGMENTS, PASSAGE, passagePoint, segmentBearing } from './passages'
import { OUTSIDE_FAR, OUTSIDE_NEAR, OutsideView, PORT3_SET, outsideDefs, outsidePlacements, outsideVisibleAt } from './outsideView'
import { exteriorDefs } from '@/entities/defs/stationExterior'

/** Nearest and farthest wing point from an eye 1.6 m over the floor, 0.6 m inside bay k's window, m. */
function wingRange(k: number): [number, number] {
  const th = segmentBearing(k)
  const eye = new Vector3(...passagePoint(th, PASSAGE.bayEnd - 0.6)).setY(PASSAGE.floorY + 1.6)
  const root = RING.r + RING.module[2] / 2 + SOLAR.root // where the blankets start (`ringSolar` z0)
  const n = [Math.sin(th), Math.cos(th)]
  const at = (r: number) => new Vector3(r * n[0]!, RING.y, r * n[1]!)
  return [eye.distanceTo(at(root)), eye.distanceTo(at(root + WING_LEN))]
}

describe('outside pass: the bays see the wings', () => {
  it('draws the whole exterior (X-ray, owner 2026-12-07) but the deck strips’ glass: the 4 solar mounts on the bays’ segments among it', () => {
    const ps = outsidePlacements()
    const ids = ps.map((p) => p.id)
    expect(ids.filter((id) => id.startsWith('ext-solar#')).sort()).toEqual(BAY_SEGMENTS.map((k) => `ext-solar#${k}`).sort())
    for (const want of ['ext-tower', 'ext-ring#0', 'ext-spoke#0', 'ext-dock#3']) expect(ids).toContain(want)
    expect(ids).not.toContain('ext-glazing')
  })

  it('KNOWN POSITIVE: the interior camera (near 0.05, far 400) loses the wings’ far part from every bay', () => {
    for (const k of BAY_SEGMENTS) expect(wingRange(k)[1]).toBeGreaterThan(400)
  })

  it('every wing, root to tip, lies inside this pass’s depth range from its bay’s window', () => {
    for (const k of BAY_SEGMENTS) {
      const [near, far] = wingRange(k)
      expect(near).toBeGreaterThan(OUTSIDE_NEAR)
      expect(far).toBeLessThan(OUTSIDE_FAR)
    }
  })

  it('draws out in the passages only: in a bay yes, on deck 1 and in the spawn room no', () => {
    const [bx, , bz] = passagePoint(segmentBearing(BAY_SEGMENTS[0]!), PASSAGE.bayEnd - 0.6)
    expect(outsideVisibleAt(bx, bz)).toBe(true)
    expect(outsideVisibleAt(0, 30)).toBe(false)
    expect(outsideVisibleAt(6.5, -60)).toBe(false)
  })

  it('the ring module loses only its window slot and mullions here (they would blank the rooms’ glass from inside)', () => {
    const names = (ds: ReturnType<typeof exteriorDefs>) => ds.find((d) => d.def === 'ext.ring.segment')!.parts.map((p) => p.name)
    const all = names(exteriorDefs())
    const here = names(outsideDefs())
    expect(all.filter((n) => /^(slot|mullion)/.test(n)).length).toBe(2 + 2 * 7) // a slot and 7 mullions (the quilt's seams) a face // known positive: the full def has them
    expect(all.filter((n) => !here.includes(n)).sort()).toEqual(all.filter((n) => /^(slot|mullion)/.test(n)).sort())
  })
})

describe('dock 3’s port plate opens with its hatch (owner 2026-12-08: "can see doors open but that black panel doesnt let me in")', () => {
  it('APort leaves dock 3 for its own set, placed where dock 3 is; the other docks keep theirs', () => {
    const defs = outsideDefs()
    expect(defs.find((d) => d.def === 'ext.dock.3')!.parts.some((p) => p.name === 'APort')).toBe(false)
    expect(defs.find((d) => d.def === 'ext.dock.3.port')!.parts.map((p) => p.name)).toEqual(['APort'])
    expect(defs.find((d) => d.def === 'ext.dock.1')!.parts.some((p) => p.name === 'APort')).toBe(true) // known negative
    const port = outsidePlacements().find((p) => p.set === PORT3_SET)!
    const dock3 = outsidePlacements().find((p) => p.def === 'ext.dock.3')!
    expect([port.at, port.yaw]).toEqual([dock3.at, dock3.yaw])
  })

  it('setPort3Open hides it; shutting shows it again', () => {
    const view = new OutsideView()
    const meshes = () => {
      const out: boolean[] = []
      view.scene.traverse((o) => void (o.name.includes('outside:port-3') && out.push(o.visible)))
      return out
    }
    expect(meshes().length).toBeGreaterThan(0)
    expect(meshes().every(Boolean)).toBe(true) // known positive: drawn while shut
    view.setPort3Open(true)
    expect(meshes().some(Boolean)).toBe(false)
    view.setPort3Open(false)
    expect(meshes().every(Boolean)).toBe(true)
    view.dispose()
  })
})


describe('from the Tern’s helm, far out, the station stays drawn (owner 2026-12-12 at 7382db1: "station got consumed by earth when i left the dock")', () => {
  /** The station's parts (the Tern left out: she is near the camera) as one bounding sphere, station metres. */
  const stationSphere = (view: OutsideView) => {
    const box = new Box3()
    for (const c of view.scene.children) if (c.name !== 'tern-berth' && !(c as { isLight?: boolean }).isLight) box.expandByObject(c)
    return box.getBoundingSphere(new Sphere())
  }
  const renderer = { clearDepth() {}, render() {} } as unknown as WebGLRenderer
  /** The chase eye `d` m out along the dock's side, looking back at the station's centre. */
  const eyeAt = (d: number) => {
    const eye = new PerspectiveCamera(65, 16 / 9, 0.05, 400)
    eye.position.set(d, 30, -350) // dock 3 sits at z ≈ −348 (the berth); she flew out along +x
    eye.lookAt(0, 0, 0)
    eye.updateMatrixWorld()
    return eye
  }
  const DISTANCES = [500, 3_000, 12_000, 34_000]
  /** Is all of the station inside the pass's depth range from this eye, and the near plane short of her (chase ≥ 131 m)? */
  const drawn = (view: OutsideView, eye: PerspectiveCamera, s: Sphere) => {
    const c = view.camera
    const far = eye.position.distanceTo(s.center) + s.radius
    return { far, camFar: c.far, camNear: c.near, ok: far < c.far && c.near < 0.25 * 131 && c.far / c.near <= OUTSIDE_FAR / OUTSIDE_NEAR + 1e-9 }
  }

  it('KNOWN POSITIVE: a fixed 2.5 km far plane loses the station from 3 km out', () => {
    const view = new OutsideView()
    const s = stationSphere(view)
    expect(s.radius).toBeGreaterThan(100)
    expect(eyeAt(3_000).position.distanceTo(s.center) + s.radius).toBeGreaterThan(OUTSIDE_FAR)
    view.dispose()
  })

  it('from 0.5 to 34 km out the whole station lies inside the depth range; precision (far / near) kept; near short of her', () => {
    const view = new OutsideView()
    const s = stationSphere(view)
    const rows = DISTANCES.map((d) => {
      const eye = eyeAt(d)
      expect(view.render(renderer, eye, new Vector3(0, 1, 0))).toBe(true)
      return { d, ...drawn(view, eye, s) }
    })
    console.info(`[helm far] station radius ${s.radius.toFixed(0)} m; ` + rows.map((r) => `${r.d} m: station to ${r.far.toFixed(0)} m, pass ${r.camNear.toFixed(2)}–${r.camFar.toFixed(0)} m`).join('; '))
    for (const r of rows) expect(r.ok, `${r.d} m`).toBe(true)
    view.dispose()
  })

  it('walking the station (eye within 1.25 km of its centre) keeps today’s range: near 1 m, far 2.5 km', () => {
    const view = new OutsideView()
    const eye = eyeAt(500)
    view.render(renderer, eye, new Vector3(0, 1, 0))
    expect([view.camera.near, view.camera.far]).toEqual([OUTSIDE_NEAR, OUTSIDE_FAR])
    view.dispose()
  })
})
