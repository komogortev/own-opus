/**
 * Does the game SHOW float32 error at pseudo-real distances? (P1 precision outlier, `calibration/comboGuards.ts`, 2026-12-08.)
 *
 * The guard reads float32 spacing of ABSOLUTE system-layer coordinates: 250 m at planet-b's 2.49 million km on P1. But
 * the system layer never hands the GPU an absolute coordinate for a body: three.js builds each object's
 * `modelViewMatrix = camera.matrixWorldInverse × object.matrixWorld` in JS doubles on the CPU (WebGLRenderer.renderObject)
 * and uploads only that, in float32; a planet's vertices are planet-local. So the GPU sees camera-relative offsets.
 *
 * This test runs the real layer on PSEUDO_REAL, places the camera near planet-b at its farthest from the star, and
 * pushes a surface vertex through both paths with float32 rounding after every operation:
 *  - three's path (what the game does): float32(modelView) × float32(vertex);
 *  - the absolute path (the planted positive): float32(world vertex) − float32(camera), then the camera rotation
 *    (what a shader would do with `modelMatrix * position` and `cameraPosition`, or a world-space vertex buffer).
 * Figures print for docs/UNIVERSE-TIMINGS.md §12.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadHeightmaps } from '@/universe/heightmaps'
import { Matrix4, Object3D, Vector3 } from 'three'
import { SystemLayer } from './SystemLayer'
import { ManualBuildService } from '../../prefabs/planet/buildService'
import { PSEUDO_REAL, type ScaleProfile } from '@/universe/profiles'
import { comboProfile, combination, playedProfile } from '@/universe/combinations'
import { apoapsis, farthestGapM } from '@/universe/distance'
import { WINDOW_FAR_U } from '@/universe/reach'
import { Points } from 'three'
import { SYSTEM_UNITS_PER_METRE } from '@/universe/scale'
import { MAX_SYSTEM_ULP_M } from '@/universe/reach'

const f = Math.fround
const u = SYSTEM_UNITS_PER_METRE

/** Column-major mat4 × point, float32 rounding after each multiply and add (a vertex shader's arithmetic). */
function gpuMul(m: readonly number[], x: number, y: number, z: number): [number, number, number] {
  const out: [number, number, number] = [0, 0, 0]
  for (let r = 0; r < 3; r++) out[r] = f(f(f(f(m[r] * x) + f(m[4 + r] * y)) + f(m[8 + r] * z)) + m[12 + r])
  return out
}

interface Measure {
  farKm: number
  camAltKm: number
  threeErrM: number
  absoluteErrM: number
}

/** Camera 1 planet radius above planet-b at its farthest from the star, looking at it; a surface vertex facing the camera. */
function measure(p: ScaleProfile): Measure {
  const layer = new SystemLayer({ buildService: new ManualBuildService(), star: p.star, planets: p.planets, station: p.station })
  const b = p.planets[1]
  // planet-b's farthest from the star in a year, sampled from the layer's own frame tree
  let tFar = 0
  let dFar = 0
  for (let i = 0; i < 720; i++) {
    const t = (b.orbit.period * i) / 720
    const d = layer.frames.pose(b.id, t).position.length()
    if (d > dFar) [dFar, tFar] = [d, t]
  }
  const planetU = layer.frames.pose(b.id, tFar).position.clone().multiplyScalar(u)
  const rU = b.radiusM * u
  const out = planetU.clone().normalize()
  const camU = planetU.clone().addScaledVector(out, 2 * rU)
  layer.enter({ simTime: tFar, camera: { position: [camU.x / u, camU.y / u, camU.z / u], quaternion: [0, 0, 0, 1] } })
  layer.tick(1e-9) // places the bodies at the layer's time
  layer.camera.position.copy(camU)
  layer.camera.lookAt(planetU)
  layer.camera.updateMatrixWorld()
  const planet = layer.scene.getObjectByName(b.id) as Object3D
  planet.updateMatrixWorld(true)
  expect(planet.position.distanceTo(planetU)).toBeLessThan(1e-6 * planetU.length()) // the layer put it where the tree says

  // a surface vertex facing the camera, in the planet's local frame (as the mesh stores it: float32)
  const local = planet.worldToLocal(planetU.clone().addScaledVector(out, rU))
  const v = [f(local.x), f(local.y), f(local.z)] as const
  // truth: double-precision view position of that float32 vertex
  const truth = new Vector3(...v).applyMatrix4(planet.matrixWorld).applyMatrix4(layer.camera.matrixWorldInverse)

  // three's path: modelView in doubles, uploaded as float32
  const mv = new Matrix4().multiplyMatrices(layer.camera.matrixWorldInverse, planet.matrixWorld).elements.map(f)
  const three = new Vector3(...gpuMul(mv, ...v))

  // absolute path: world vertex and camera in float32, subtracted on the GPU, then rotated into view
  const world = gpuMul(planet.matrixWorld.elements.map(f), ...v)
  const c = layer.camera.position
  const rel = [f(world[0] - f(c.x)), f(world[1] - f(c.y)), f(world[2] - f(c.z))] as const
  const rot = new Matrix4().extractRotation(layer.camera.matrixWorldInverse).elements.map(f)
  const absolute = new Vector3(...gpuMul(rot, ...rel))

  layer.dispose()
  return {
    farKm: dFar / 1000,
    camAltKm: (rU / u) / 1000,
    threeErrM: three.distanceTo(truth) / u,
    absoluteErrM: absolute.distanceTo(truth) / u,
  }
}

describe('P1 precision: what the GPU sees', () => {
  let p1: Measure
  let t2: Measure
  beforeAll(async () => {
    await loadHeightmaps()
    p1 = measure(PSEUDO_REAL)
    t2 = measure(comboProfile(combination('T2')))
  })

  it('prints the figures', () => {
    console.log('| profile | planet-b farthest from star | camera altitude | three.js path (game) | absolute path (planted) |\n|---|---|---|---|---|')
    for (const [id, m] of [['P1', p1], ['T2', t2]] as const)
      console.log(`| ${id} | ${Math.round(m.farKm).toLocaleString('en')} km | ${m.camAltKm.toFixed(1)} km | ${(m.threeErrM * 1000).toFixed(3)} mm | ${m.absoluteErrM.toFixed(1)} m |`)
  })

  it('planted positive: the absolute path at P1 shows error past the 0.5 m bound (the measure can see it)', () => {
    expect(p1.absoluteErrM).toBeGreaterThan(MAX_SYSTEM_ULP_M)
  })

  it('negative control: at T2 even the absolute path stays inside the bound', () => {
    expect(t2.absoluteErrM).toBeLessThan(MAX_SYSTEM_ULP_M)
  })

  it('the game\'s path (three.js modelView in doubles) stays under 1 cm at P1', () => {
    expect(p1.threeErrM).toBeLessThan(0.01)
  })
})

/**
 * The system layer's reaches on a profile, read from the real layer (2026-12-08). Before the fix they were toy-tuned
 * constants: the starfield a fixed shell round the star, the window pass and the orbit view clipped at fixed far planes;
 * on P1 that put the camera outside the sky, the Sun past the window far plane, planet-b past the orbit view's. Now the
 * shell rides the camera and the far planes come from the profile (`universe/reach.ts`). Each reach is checked against
 * what it must cover; a miss is a defect the player sees (stars bunched round the sun, no sun in the windows, planet-b clipped).
 */
interface Reach {
  check: string
  needU: number
  haveU: number
}
function reaches(p: ScaleProfile): Reach[] {
  const layer = new SystemLayer({ buildService: new ManualBuildService(), star: p.star, planets: p.planets, station: p.station })
  const [a, b] = p.planets
  // the camera at planet-a (the station's eye, to a few km), then what a draw does to the starfield
  layer.camera.position.copy(layer.frames.pose(a.id, 0).position).multiplyScalar(u)
  layer.camera.updateMatrixWorld()
  const stars = layer.scene.getObjectByName('starfield') as Points
  stars.onBeforeRender(undefined as never, layer.scene, layer.camera, stars.geometry, stars.material as never, null as never)
  stars.geometry.computeBoundingSphere()
  const shellU = stars.geometry.boundingSphere!.radius
  const centre = stars.geometry.boundingSphere!.center.clone().applyMatrix4(stars.matrixWorld)
  const farU = layer.camera.far
  const windowFarU = layer.reach.windowFarU
  layer.dispose()
  const moon = a.moon!
  return [
    { check: 'starfield shell holds the camera at planet-a', needU: centre.distanceTo(layer.camera.position), haveU: shellU },
    { check: 'starfield shell inside the window far plane', needU: shellU, haveU: windowFarU },
    { check: 'window far plane reaches the star', needU: (apoapsis(a) + p.star.radiusM) * u, haveU: windowFarU },
    { check: 'window far plane reaches the Moon', needU: moon.orbit.semiMajorAxis * (1 + moon.orbit.eccentricity) * u, haveU: windowFarU },
    { check: 'orbit-view far plane reaches planet-b at its farthest', needU: farthestGapM(a, b) * u, haveU: farU },
    { check: 'orbit-view far plane reaches the star', needU: apoapsis(a) * u, haveU: farU },
  ]
}
const misses = (rs: Reach[]) => rs.filter((r) => r.needU > r.haveU).map((r) => r.check)

describe('reach: the system layer shells and far planes on P1, PS and toy', () => {
  let p1: Reach[]
  let ps: Reach[]
  let t2: Reach[]
  beforeAll(async () => {
    await loadHeightmaps()
    p1 = reaches(PSEUDO_REAL)
    ps = reaches(comboProfile(combination('PS')))
    t2 = reaches(playedProfile(combination('T2'), 'dedicated'))
  })

  it('prints the figures', () => {
    const n = (x: number) => Math.round(x).toLocaleString('en')
    const cell = (r: Reach) => `${n(r.needU)} / ${n(r.haveU)}${r.needU > r.haveU ? ' **miss**' : ''}`
    console.log('| reach (system units, 1 u = 250 m): needs / has | T2 (10 min tier) | P1 | PS |\n|---|---|---|---|')
    for (let i = 0; i < p1.length; i++) console.log(`| ${p1[i].check} | ${cell(t2[i])} | ${cell(p1[i])} | ${cell(ps[i])} |`)
  })

  it('T2 at its farthest Moon tier misses nothing, and keeps the toy far planes', () => {
    expect(misses(t2)).toEqual([])
    expect(t2.find((r) => r.check.startsWith('window far plane reaches the star'))!.haveU).toBe(WINDOW_FAR_U)
  })

  it('P1 and PS miss nothing', () => {
    expect(misses(p1)).toEqual([])
    expect(misses(ps)).toEqual([])
  })
})

/**
 * The window pass has no log depth (near 20 m, `StationLayer`): a 24-bit depth step at distance d is
 * d² (f − n) / (f n 2²⁴). Pushing its far plane from the toy 600,000 u to the Sun on pseudo-real changes the step by
 * (f − n)/f, a few parts in a million: the near plane sets the precision, the far plane does not.
 */
describe('reach: the window pass depth step with its far plane pushed to the Sun', () => {
  const step = (dU: number, nU: number, fU: number) => (dU * dU * (fU - nU)) / (fU * nU * 2 ** 24)
  it('prints and bounds the figures', () => {
    const p = comboProfile(combination('PS'))
    const layer = new SystemLayer({ buildService: new ManualBuildService(), star: p.star, planets: p.planets, station: p.station })
    const fNew = layer.reach.windowFarU
    layer.dispose()
    const n = 20 * u
    const home = p.station.parent
    const rows = [
      { what: 'planet-a limb from the station', dU: Math.sqrt((home.radiusM + 4e3) ** 2 - home.radiusM ** 2) * u + home.radiusM * u, sizeU: home.radiusM * u },
      { what: 'the Moon', dU: home.moon!.orbit.semiMajorAxis * u, sizeU: home.moon!.radiusM * u },
    ]
    console.log('| window pass depth step (24-bit, near 20 m) | at | far 600,000 u | far ' + Math.round(fNew).toLocaleString('en') + ' u | body radius |\n|---|---|---|---|---|')
    for (const r of rows) {
      const a = step(r.dU, n, WINDOW_FAR_U) / u
      const b = step(r.dU, n, fNew) / u
      console.log(`| ${r.what} | ${Math.round(r.dU / u / 1000)} km | ${a.toFixed(1)} m | ${b.toFixed(1)} m | ${Math.round(r.sizeU / u / 1000)} km |`)
      expect(b / a).toBeLessThan(1.0001)
    }
  })
})
