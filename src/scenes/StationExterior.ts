/**
 * DEV scene: the station seen from outside (Q88, settled 2026-12-05, owner: "Exterior + dock first"). Today nothing
 * shows the station from outside (the system view has no station; the interior sector is walked from inside), so the
 * exterior gets its own view here until a layout or flight session places it in the game. The core, the technical
 * ring and the docks come from `entities/defs/stationExterior.ts` through `EntityWorld`, in one set so they batch.
 * The star's key light, a faceted planet-a below, a star field; all colours are palette slots (`tmpl.ext.*`).
 *
 * Dev menu → "Station exterior". Keys: 1 approach (orbits) · 2 the ring · 3 dock 1 from outside · 4 from dock 1's
 * apron toward the core · Space pauses the orbit · S toggles the star's hard shadow (T2).
 * `window.__stationExterior`: `view(name)`, `stats()` (the exterior's own draw calls and triangles: the frame with it
 * shown minus the frame with it hidden), `setShadow(on)`, `snapshot(type?)`.
 */
import {
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshToonMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Scene,
  Vector3,
  WebGLRenderer,
  type Material,
} from 'three'
import { EntityWorld, createPalette } from '@/entities'
import { facet } from '@/entities/kit'
import { EXTERIOR, EXTERIOR_INFO, exteriorDefs, exteriorPlacements } from '@/entities/defs/stationExterior'
import { EXTERIOR_RAMP_STEPS, PALETTE, createToonRamp, paint } from '@/render/palette'
import type { PropLook } from '@/render/propLook'
import { SceneModule } from './SceneModule'

/**
 * The exterior's look: faceted toon with a chamfer scaled to the station (25 cm: the look's 1.8 cm vanishes at 100 m)
 * and the rim light on it; no contact band or corner AO (their probes are sized for furniture). `[proposal]`
 */
export const EXTERIOR_LOOK: PropLook = { chamfer: 0.25, facets: true, contact: null, rim: { slot: 'look.rim', strength: 0.22, width: 0.3 }, ao: null }

export type ExteriorView = 'approach' | 'ring' | 'dock' | 'from-dock'
export const EXTERIOR_VIEWS: readonly ExteriorView[] = ['approach', 'ring', 'dock', 'from-dock']

export interface ExteriorStats {
  view: ExteriorView
  shadow: boolean
  /** Draw calls and triangles the exterior adds (frame with it minus frame without; both passes when shadowed). */
  drawCalls: number
  triangles: number
  /** The whole frame's. */
  frameCalls: number
  frameTriangles: number
  parts: number
  placements: number
}

const ORBIT_RAD_S = 0.04
const RING = EXTERIOR.ring
const DOCK1 = EXTERIOR.docks[0]

/** A point at bearing θ, radius r (outward), height y, offset `t` m along the ring's tangent (toward +θ). */
function around(theta: number, r: number, y: number, t = 0): Vector3 {
  return new Vector3(r * Math.sin(theta) + t * Math.cos(theta), y, r * Math.cos(theta) - t * Math.sin(theta))
}

/** Deterministic star directions (a small LCG, no Math.random: the same sky every mount). */
function starField(n: number, radius: number): BufferGeometry {
  let s = 3107613
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  const pos: number[] = []
  for (let i = 0; i < n; i++) {
    const u = rnd() * 2 - 1
    const a = rnd() * Math.PI * 2
    const r = Math.sqrt(1 - u * u)
    pos.push(radius * r * Math.cos(a), radius * u, radius * r * Math.sin(a))
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  return g
}

export class StationExterior extends SceneModule {
  readonly id = 'station-exterior'

  private view: ExteriorView = 'approach'
  private orbitYaw = 0.9
  private paused = false
  private shadow = false

  protected async onMount(container: HTMLElement): Promise<void> {
    const root = document.createElement('div')
    root.style.cssText = 'position:absolute;inset:0;'
    container.appendChild(root)
    this.track('dom', () => root.remove())

    const renderer = new WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.type = PCFShadowMap
    root.appendChild(renderer.domElement)
    this.track('renderer', () => {
      renderer.dispose()
      renderer.forceContextLoss()
    })

    const scene = new Scene()
    scene.background = new Color(paint('tmpl.ext.space'))
    const camera = new PerspectiveCamera(40, 1, 1, 80000)
    const ramp = createToonRamp()
    this.track('texture', () => ramp.dispose())

    // The star: a warm key from high on one side; a dim hemisphere fill, cold space above, the planet's blue below.
    const key = new DirectionalLight(paint('tmpl.ext.light.key'), 2.4)
    key.position.set(450, 750, 1000)
    key.shadow.mapSize.set(4096, 4096)
    key.shadow.bias = -0.0004
    key.shadow.normalBias = 0.6
    const sc = key.shadow.camera
    sc.left = sc.bottom = -460
    sc.right = sc.top = 460
    sc.near = 200
    sc.far = 2600
    sc.updateProjectionMatrix()
    scene.add(key, key.target)
    scene.add(new HemisphereLight(paint('tmpl.ext.light.sky'), paint('tmpl.ext.light.ground'), 1.1))

    // Planet-a below (faceted toon) and the star field: backdrop, never shadowed.
    // three smooths an icosahedron's normals past detail 0: the kit's `facet` gives it one normal per face (P4)
    const planetGeo = facet(new IcosahedronGeometry(26000, 5))
    const planetMat = new MeshToonMaterial({ color: paint('tmpl.ext.planet'), gradientMap: ramp })
    const planet = new Mesh(planetGeo, planetMat)
    planet.position.set(0, -27600, 4000)
    scene.add(planet)
    const starGeo = starField(1400, 60000)
    const starMat = new PointsMaterial({ color: paint('tmpl.ext.star'), size: 1.6, sizeAttenuation: false, fog: false })
    scene.add(new Points(starGeo, starMat))
    for (const [kind, d] of [['geometry', () => planetGeo.dispose()], ['material', () => planetMat.dispose()], ['geometry', () => starGeo.dispose()], ['material', () => starMat.dispose()]] as const) this.track(kind, d)

    const defs = exteriorDefs()
    const placements = exteriorPlacements('exterior')
    const hullRamp = createToonRamp(EXTERIOR_RAMP_STEPS) // Q123: the station's own (the planet keeps the shared one)
    this.track('texture', () => hullRamp.dispose())
    const world = new EntityWorld({ scene, palette: createPalette({ slots: PALETTE, ramp: hullRamp }), defs, look: EXTERIOR_LOOK })
    world.build(placements)
    this.track('entities', () => world.dispose())
    const parts = placements.reduce((n, p) => n + defs.find((d) => d.def === p.def)!.parts.length, 0)

    const setShadow = (on: boolean) => {
      this.shadow = on
      renderer.shadowMap.enabled = on
      key.castShadow = on
      scene.traverse((o) => {
        if (o.name.startsWith('entities:')) o.castShadow = o.receiveShadow = on
        const m = (o as Mesh).material as Material | Material[] | undefined
        for (const x of Array.isArray(m) ? m : m ? [m] : []) x.needsUpdate = true // programs carry the shadow flag
      })
    }

    const hud = document.createElement('div')
    hud.style.cssText = 'position:absolute;left:12px;bottom:12px;max-width:640px;padding:10px 12px;font:12px/1.45 ui-monospace,monospace;color:rgba(235,240,245,0.95);background:rgba(10,12,16,0.72);border-radius:6px;white-space:pre-wrap;pointer-events:none;'
    root.appendChild(hud)

    const resize = () => {
      const w = root.clientWidth || 1
      const h = root.clientHeight || 1
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(root)
    this.track('observer', () => ro.disconnect())

    /** Places the camera for the current view. Near planes per view keep the depth precise (0.3 m at the dock). */
    const frame = () => {
      const top = new Vector3(0, 30, 0) // the narrow drum: decks 2–3
      const base = RING.y - RING.module[1] / 2
      const outer = RING.r + RING.module[2] / 2
      let near = 2
      switch (this.view) {
        case 'approach': {
          const d = 1500
          camera.position.set(d * Math.sin(this.orbitYaw), 340, d * Math.cos(this.orbitYaw))
          camera.lookAt(0, -110, 0)
          break
        }
        case 'ring':
          camera.position.copy(around(DOCK1 - 0.42, outer + 140, RING.y + 70))
          camera.lookAt(around(DOCK1, outer, RING.y - 10))
          break
        case 'dock':
          near = 0.5
          camera.position.copy(around(DOCK1, outer + 95, base + 26, 34))
          camera.lookAt(around(DOCK1, outer + 14, base + 4))
          break
        case 'from-dock':
          near = 0.3
          // eye height on the dock's gantry (east side of the apron), looking back over the ring at the core: from the
          // apron itself the ring's module and trusses hide the core below its upper drums
          camera.position.copy(around(DOCK1, outer + 31, base + 13.2, -17))
          camera.lookAt(top)
          break
      }
      if (camera.near !== near) {
        camera.near = near
        camera.updateProjectionMatrix()
      }
    }

    const measure = (): ExteriorStats => {
      const r = renderer.info.render
      world.show('exterior', false)
      world.show('exterior:glazing', false)
      renderer.render(scene, camera)
      const base = { calls: r.calls, tris: r.triangles }
      world.show('exterior', true)
      world.show('exterior:glazing', true)
      renderer.render(scene, camera)
      // with the shadow on, three renders the shadow pass first inside the same render(): info counts both
      return { view: this.view, shadow: this.shadow, drawCalls: r.calls - base.calls, triangles: r.triangles - base.tris, frameCalls: r.calls, frameTriangles: r.triangles, parts, placements: placements.length }
    }
    let last: ExteriorStats | null = null
    const drawHud = () => {
      last = measure()
      hud.textContent =
        `${EXTERIOR_INFO.title}\nview ${last.view}   shadow ${last.shadow ? 'on' : 'off'}   placements ${last.placements}   parts ${last.parts}\n` +
        `exterior: draw calls ${last.drawCalls}  triangles ${last.triangles}   frame: ${last.frameCalls} / ${last.frameTriangles}\n` +
        `${EXTERIOR_INFO.why}\n1 approach  2 ring  3 dock  4 from the dock   Space: pause the orbit   S: shadow`
    }
    const setView = (v: ExteriorView) => {
      this.view = v
      frame()
      drawHud()
    }
    frame()
    drawHud()

    const onKey = (e: KeyboardEvent) => {
      if (/^[1-4]$/.test(e.key)) setView(EXTERIOR_VIEWS[Number(e.key) - 1]!)
      else if (e.key === ' ') this.paused = !this.paused
      else if (e.key === 's' || e.key === 'S') {
        setShadow(!this.shadow)
        drawHud()
      }
    }
    window.addEventListener('keydown', onKey)
    this.track('listener', () => window.removeEventListener('keydown', onKey))

    const handle = {
      view: (v: ExteriorView) => (setView(v), last!),
      stats: () => (frame(), measure()),
      setShadow: (on: boolean) => (setShadow(on), drawHud(), last!),
      pause: (on = true) => (this.paused = on),
      snapshot: (type = 'image/jpeg'): Promise<Blob> =>
        new Promise((res, rej) => {
          renderer.render(scene, camera)
          renderer.domElement.toBlob((b) => (b ? res(b) : rej(new Error('no blob'))), type, 0.92)
        }),
    }
    ;(window as unknown as { __stationExterior?: typeof handle }).__stationExterior = handle
    this.track('debug', () => delete (window as unknown as { __stationExterior?: unknown }).__stationExterior)

    let prev = performance.now()
    let raf = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const dt = Math.min(0.1, (now - prev) / 1000)
      prev = now
      if (!this.paused && this.view === 'approach') {
        this.orbitYaw += ORBIT_RAD_S * dt
        frame()
      }
      renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(loop)
    this.track('raf', () => cancelAnimationFrame(raf))
  }

  protected async onUnmount(): Promise<void> {
    // every handle is tracked; SceneModule.unmount releases them
  }
}
