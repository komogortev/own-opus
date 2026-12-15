import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { BRACKETS, lockReadout, selectBrackets, type Target } from './bracketTargets'
import { projectPoint } from './bracketsMount'

const T = (id: string, cls: Target['cls'], at: [number, number, number], radius: number, under?: string): Target => ({
  id, cls, name: id, scene: new Vector3(...at), world: new Vector3(...at), velocity: new Vector3(), radius, under,
})

/** An eye at the origin looking down −z, 1600 × 900. */
function view() {
  const cam = new PerspectiveCamera(60, 16 / 9, 0.05, 400) // the helm's: the interior camera's far plane (review of R4)
  cam.updateMatrixWorld()
  const W = 1600, H = 900
  const project = (p: Vector3) => projectPoint(cam, p, W, H)
  return { eye: cam.position, project, pxPerRad: (cam.projectionMatrix.elements[5]! * H) / 2 }
}

describe('brackets: what gets one (readouts R4)', () => {
  it('at most six, nearest first; KNOWN POSITIVE ten small far things are all candidates', () => {
    const { eye, project, pxPerRad } = view()
    // spread ~0.12 rad apart on screen, so none lies on another (the overlap rule)
    const many = Array.from({ length: 10 }, (_, i) => T(`m${i}`, 'Moon', [(i - 4.5) * 0.12 * (1000 + i * 500), 0, -(1000 + i * 500)], 5))
    const got = selectBrackets(many, eye, project, pxPerRad)
    expect(got.length).toBe(BRACKETS.max)
    expect(got.map((g) => g.t.id)).toEqual(['m0', 'm1', 'm2', 'm3', 'm4', 'm5'])
    expect(selectBrackets(many.slice(0, 4), eye, project, pxPerRad).length).toBe(4)
  })

  it('none on what is large on screen, none too near, none behind the eye or off screen', () => {
    const { eye, project, pxPerRad } = view()
    const big = T('big', 'Planet', [0, 0, -5000], 2000) // ~45° wide
    const near = T('near', 'Moon', [0, 0, -100], 1)
    const behind = T('behind', 'Moon', [0, 0, 5000], 5)
    const off = T('off', 'Moon', [100_000, 0, -1000], 5)
    const small = T('small', 'Moon', [12_000, 0, -20_000], 5) // 31° off the axis: clear of the planet's 21.8° disc
    const got = selectBrackets([big, near, behind, off, small], eye, project, pxPerRad).filter((g) => !g.dot).map((g) => g.t.id) // boxes: a large body keeps a dot (R6 d)
    expect(got).toEqual(['small'])
    const px = selectBrackets([T('b2', 'Planet', [0, 0, -5000], 2000)], eye, project, pxPerRad, 'b2')[0]!.px
    expect(px).toBeGreaterThan(BRACKETS.maxPx) // KNOWN POSITIVE: the big one is large (locked, it is measured and kept)
  })

  it('a body hides what is behind it; KNOWN POSITIVE moved aside, it shows', () => {
    const { eye, project, pxPerRad } = view()
    const planet = T('p', 'Planet', [0, 0, -20_000], 3000)
    const hidden = T('h', 'Moon', [0, 0, -60_000], 20)
    const boxes = (gs: { t: { id: string }; dot?: boolean }[]) => gs.filter((g) => !g.dot).map((g) => g.t.id) // the large planet keeps a dot
    expect(boxes(selectBrackets([planet, hidden], eye, project, pxPerRad))).toEqual([])
    const aside = T('a', 'Moon', [20_000, 0, -60_000], 20)
    expect(boxes(selectBrackets([planet, aside], eye, project, pxPerRad))).toEqual(['a'])
  })

  it('docks only while the station is too large for its own bracket; KNOWN POSITIVE far off, the station alone', () => {
    const { eye, project, pxPerRad } = view()
    const at = (z: number) => [T('station', 'Station', [0, 0, z], 800), T('dock-1', 'Dock', [200, 0, z + 800], 5, 'station'), T('dock-3', 'Dock', [-200, 0, z + 800], 5, 'station')]
    expect(selectBrackets(at(-200_000), eye, project, pxPerRad).map((g) => g.t.id)).toEqual(['station'])
    expect(selectBrackets(at(-3000), eye, project, pxPerRad).map((g) => g.t.id).sort()).toEqual(['dock-1', 'dock-3'])
  })

  it('no two brackets on each other: the nearer kept (on-screen pass: two dock labels at one spot); KNOWN POSITIVE apart, both', () => {
    const { eye, project, pxPerRad } = view()
    const near = T('a', 'Moon', [0, 0, -9800], 5)
    const far = T('b', 'Moon', [60, 0, -10_000], 5) // ~5 px from the first on screen
    expect(selectBrackets([far, near], eye, project, pxPerRad).map((g) => g.t.id)).toEqual(['a'])
    expect(selectBrackets([far, near], eye, project, pxPerRad, 'b').map((g) => g.t.id)).toEqual(['b']) // the lock wins its spot
    const apart = T('b', 'Moon', [1500, 0, -10_000], 5)
    expect(selectBrackets([apart, near], eye, project, pxPerRad).map((g) => g.t.id)).toEqual(['a', 'b'])
  })

  it('a place and its parts do not knock each other out: the Station locked, the dock she heads for keeps its bracket (review of R6); KNOWN POSITIVE an unrelated target there is dropped', () => {
    const { eye, project, pxPerRad } = view()
    const station = T('station', 'Station', [0, 0, -3000], 800) // big on screen: its docks show
    const dock = { ...T('dock-1', 'Dock', [0, 0, -2200], 5, 'station'), facing: new Vector3(0, 0, 1) } // at its centre on screen
    expect(selectBrackets([station, dock], eye, project, pxPerRad, 'station').map((g) => g.t.id)).toEqual(['station', 'dock-1'])
    const stranger = { ...T('other-dock', 'Dock', [0, 0, -2200], 5), facing: new Vector3(0, 0, 1) } // not the station's: no kin (and no body, so no occluder)
    expect(selectBrackets([station, stranger], eye, project, pxPerRad, 'station').map((g) => g.t.id)).toEqual(['station'])
  })

  it('the locked one is kept past the size and distance rules, and comes first', () => {
    const { eye, project, pxPerRad } = view()
    const near = T('near', 'Moon', [0, 0, -100], 1)
    const far = T('far', 'Moon', [600, 0, -5000], 5)
    expect(selectBrackets([near, far], eye, project, pxPerRad, 'near').map((g) => g.t.id)).toEqual(['near', 'far'])
  })
})

describe('distance from her, not the chase eye (on-screen pass)', () => {
  it('the dock she sits in, 320 m in front of the eye, gets no bracket; KNOWN POSITIVE measured from the eye it does', () => {
    const { eye, project, pxPerRad } = view()
    const her = new Vector3(0, 0, -320)
    const dock = { ...T('dock-3', 'Dock', [0, 0, -322], 5, 'station'), facing: new Vector3(0, 0, 1) }
    const station = T('station', 'Station', [0, -2000, -3000], 800) // big on screen: the docks stand for it
    expect(selectBrackets([station, dock], eye, project, pxPerRad, null, her).map((g) => g.t.id)).toEqual([])
    expect(selectBrackets([station, dock], eye, project, pxPerRad).map((g) => g.t.id)).toEqual(['dock-3'])
  })
})

describe('docks seen from behind', () => {
  it('a dock facing away is hidden by the hull; KNOWN POSITIVE facing the eye it shows', () => {
    const { eye, project, pxPerRad } = view()
    const station = T('station', 'Station', [0, 0, -3000], 800)
    const away = { ...T('dock-2', 'Dock', [0, 0, -3800], 5, 'station'), facing: new Vector3(0, 0, -1) }
    const toward = { ...T('dock-4', 'Dock', [100, 0, -2200], 5, 'station'), facing: new Vector3(0, 0, 1) }
    expect(selectBrackets([station, away, toward], eye, project, pxPerRad).map((g) => g.t.id)).toEqual(['dock-4'])
  })
  it('KNOWN POSITIVE for the far plane: a far point projected with the depth test is lost, with ours kept', () => {
    const cam = new PerspectiveCamera(60, 16 / 9, 0.05, 400)
    cam.updateMatrixWorld()
    const far = new Vector3(0, 0, -40_000)
    expect(far.clone().project(cam).z).toBeGreaterThan(1)
    expect(projectPoint(cam, far, 1600, 900)).toEqual({ x: 800, y: 450 })
  })
})

describe('the lock readout', () => {
  it('closing speed and time against the distance changing over a second; opening reads none', () => {
    const rel = new Vector3(3000, 400, -1000)
    const relV = new Vector3(-120, 10, 40)
    const r = lockReadout(rel, relV, 100)
    const d0 = rel.length() - 100
    const d1 = rel.clone().addScaledVector(relV, 1e-3).length() - 100
    expect(r.closing).toBeCloseTo((d0 - d1) / 1e-3, 3) // independent: the distance's own change
    expect(r.time!).toBeCloseTo(d0 / r.closing, 9)
    expect(r.speed).toBeCloseTo(relV.length(), 9)
    expect(lockReadout(rel, relV.clone().negate(), 100).time).toBeNull()
  })
})
