/**
 * UNIVERSE-RUNTIME S3: the windows look out on the world's own system layer. The station builds no planet, Moon, star
 * or starfield of its own; each frame the system layer's camera stands at his eye's place on the orbit and the layer
 * ticks on the shared clock; the window pass leaves out chart lines and the station's own hull and puts every
 * borrowed setting back (the orbit view draws the same scene).
 *
 * Known positive first: the pre-S3 backdrop (a planet in metres among the backdrop's children) is what the first
 * check would name.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Group, Mesh, Scene, type WebGLRenderer } from 'three'
import { SystemLayer } from '@/layers/system/SystemLayer'
import { TOY } from '@/universe/profiles'
import { UniverseTime } from '@/universe/time'
import { makePose, worldPose } from '@/universe/frames'
import { StationLayer } from './StationLayer'

/** Meshes in a scene that are bodies of their own (anything but the painted sky). */
const privateBodies = (scene: Scene) => {
  const out: string[] = []
  scene.traverse((o) => o instanceof Mesh && o.name !== 'sky:painted' && out.push(o.name || o.type))
  return out
}

/** A renderer double for the pass order; the grade's LUT pass and the shadow map (real GL) are stood down. */
function passOrderRenderer(onRender: (scene: Scene) => void) {
  Object.assign(layer.grade, { begin() {}, end() {} })
  Object.assign(layer.shadow, { prepare() {}, classify() {} })
  return { info: { autoReset: true, reset() {} }, autoClear: true, shadowMap: { enabled: false }, clear() {}, clearDepth() {}, render: onRender }
}

let time: UniverseTime
let system: SystemLayer
let layer: StationLayer

beforeAll(async () => {
  time = new UniverseTime()
  system = new SystemLayer({ star: TOY.star, planets: TOY.planets, station: TOY.station, clock: time, evict: false })
  layer = await StationLayer.create({ time, spec: TOY.station, star: TOY.star, system })
}, 60_000)
afterAll(() => {
  layer.dispose()
  system.dispose()
})

describe('the window view is the world system (UNIVERSE-RUNTIME S3)', () => {
  it('KNOWN POSITIVE: a planet mesh in the backdrop is named', () => {
    const old = new Scene()
    old.add(new Mesh(), Object.assign(new Mesh(), { name: 'sky:painted' }))
    expect(privateBodies(old)).toHaveLength(1)
  })

  it('builds no planet, Moon, star or starfield of its own', () => {
    expect(privateBodies(layer.backdrop)).toEqual([])
    expect(layer.backdrop.children.filter((c) => c.type === 'Points')).toEqual([])
    expect(layer.system).toBe(system)
  })

  it('stands the system camera at his eye on the orbit and keeps the layer on the shared clock', () => {
    time.t = 120
    layer.frame(1 / 60)
    expect(system.isActive).toBe(false) // a frame alone (the orbit view may be on screen) leaves the layer's camera alone
    layer.render(passOrderRenderer(() => undefined) as unknown as WebGLRenderer)
    expect(system.isActive).toBe(true)
    expect(system.camera.far).toBe(system.reach.windowFarU) // the window pass's far plane is the layer's reach
    const u = system.params.unitsPerMetre
    const station = worldPose(layer.frames.station, time.t, makePose())
    const eye = layer.camera.position.clone().applyQuaternion(station.quaternion).add(station.position)
    expect(system.camera.position.clone().divideScalar(u).distanceTo(eye)).toBeLessThan(0.5)
    const planet = system.scene.getObjectByName(TOY.station.parent.id)!.position.clone().divideScalar(u)
    expect(planet.distanceTo(worldPose(layer.frames.planet, time.t, makePose()).position)).toBeLessThan(1)
  })

  it('draws the system between the sky and the interior, without chart lines or our hull, and puts everything back', () => {
    const hull = new Group()
    hull.userData.insideHidden = true
    system.scene.add(hull)
    const background = system.scene.background
    const stars = system.scene.getObjectByName('starfield') as Mesh & { material: { color: { getHex(): number } } }
    const starHex = stars.material.color.getHex()
    const seen: { scene: unknown; hullVisible?: boolean; lines?: boolean; background?: unknown }[] = []
    const r = passOrderRenderer((scene) => {
        seen.push(
          scene === system.scene
            ? { scene: 'system', hullVisible: hull.visible, lines: scene.children.some((c) => c.name.endsWith('-orbit') && c.visible), background: scene.background }
            : { scene: scene === layer.backdrop ? 'sky' : scene === layer.scene ? 'interior' : 'other' },
        )
    })
    layer.render(r as unknown as WebGLRenderer)
    expect(seen.map((s) => s.scene).filter((s) => s !== 'other')).toEqual(['sky', 'system', 'interior'])
    expect(seen.find((s) => s.scene === 'system')).toMatchObject({ hullVisible: false, lines: false, background: null })
    expect(hull.visible).toBe(true)
    expect(system.scene.background).toBe(background)
    expect(stars.material.color.getHex()).toBe(starHex)
    system.scene.remove(hull)
  })
})
