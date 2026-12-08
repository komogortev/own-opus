import {
  AmbientLight,
  DirectionalLight,
  PerspectiveCamera,
  Scene,
  Color,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { BaseModule } from '@/vendor/engine-core'
import type { ShellContext } from '@/vendor/engine-core'
import { buildMesh, generatePlanet } from '@/prefabs'
import type { PlanetDescriptor, PlanetMesh } from '@/prefabs'
import { rendererPixelRatio } from '@/universe/device'

type Detail = 'low' | 'mid' | 'high'

/** Snapshot exposed for browser checks (`window.__planetPreview`). */
export interface PlanetPreviewStats {
  detail: Detail
  seeds: number[]
  triangles: number
  calls: number
  geometries: number
  textures: number
  descriptors: Array<Pick<PlanetDescriptor, 'seed' | 'paletteName' | 'radius' | 'mass' | 'surfaceGravity' | 'soiRadius' | 'maxHeight'>>
}

/**
 * DEV-ONLY S2 preview: two seeds side by side with an orbit camera and a low/mid/high switch.
 * Reach it at `/game?preview=planet[&seeds=a,b][&detail=low|mid|high]`.
 * Everything created here is disposed on unmount (S0 runs a leak check).
 */
export class PlanetPreviewModule extends BaseModule {
  readonly id = 'planet-preview'

  private renderer?: WebGLRenderer
  private scene?: Scene
  private camera?: PerspectiveCamera
  private controls?: OrbitControls
  private planets: PlanetMesh[] = []
  private descriptors: PlanetDescriptor[] = []
  private raf = 0
  private resizeObserver?: ResizeObserver
  private root?: HTMLDivElement
  private hud?: HTMLDivElement
  private detail: Detail = 'mid'
  // Defaults chosen to show two different palette presets (1 = alien, 4 = temperate).
  private seeds: number[] = [1, 4]

  protected async onMount(container: HTMLElement, _context: ShellContext): Promise<void> {
    const q = new URLSearchParams(window.location.search)
    const seedArg = q.get('seeds')?.split(',').map(Number).filter(Number.isFinite)
    if (seedArg && seedArg.length >= 2) this.seeds = seedArg.slice(0, 2)
    const d = q.get('detail')
    if (d === 'low' || d === 'mid' || d === 'high') this.detail = d

    const root = document.createElement('div')
    root.style.cssText = 'position:absolute;inset:0;'
    container.appendChild(root)
    this.root = root

    const renderer = new WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(rendererPixelRatio())
    renderer.setSize(root.clientWidth || 1, root.clientHeight || 1)
    root.appendChild(renderer.domElement)
    this.renderer = renderer

    const scene = new Scene()
    scene.background = new Color(0x05060a)
    scene.add(new AmbientLight(0xffffff, 0.35))
    const sun = new DirectionalLight(0xffffff, 2.2)
    sun.position.set(400, 250, 300)
    scene.add(sun)
    this.scene = scene

    const camera = new PerspectiveCamera(45, (root.clientWidth || 1) / (root.clientHeight || 1), 1, 5000)
    camera.position.set(0, 90, 620)
    this.camera = camera

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.minDistance = 120
    controls.maxDistance = 1500
    this.controls = controls

    this.descriptors = this.seeds.map((s) => generatePlanet(s, { radius: 100, surfaceGravity: 9.81 }))
    this.rebuild()

    this.hud = this.createHud(root)

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(root)

    const loop = () => {
      this.raf = requestAnimationFrame(loop)
      for (const p of this.planets) p.mesh.rotation.y += 0.002
      controls.update()
      renderer.render(scene, camera)
      this.updateHud()
    }
    loop()
    ;(window as unknown as { __planetPreview?: () => PlanetPreviewStats }).__planetPreview = () => this.stats()
    this.emit('planet-preview:ready')
  }

  protected async onUnmount(): Promise<void> {
    cancelAnimationFrame(this.raf)
    this.resizeObserver?.disconnect()
    this.controls?.dispose()
    for (const p of this.planets) p.dispose()
    this.planets = []
    this.renderer?.dispose()
    this.renderer?.forceContextLoss()
    this.root?.remove()
    delete (window as unknown as { __planetPreview?: unknown }).__planetPreview
    this.renderer = undefined
    this.scene = undefined
    this.camera = undefined
    this.controls = undefined
    this.hud = undefined
    this.root = undefined
  }

  /** Swap every planet mesh to the current detail; old meshes are disposed first. */
  private rebuild(): void {
    for (const p of this.planets) p.dispose()
    this.planets = this.descriptors.map((desc, i) => {
      const pm = buildMesh(desc, this.detail)
      pm.mesh.position.x = (i - (this.descriptors.length - 1) / 2) * 260
      this.scene!.add(pm.mesh)
      return pm
    })
  }

  private stats(): PlanetPreviewStats {
    const info = this.renderer!.info
    return {
      detail: this.detail,
      seeds: this.seeds,
      triangles: info.render.triangles,
      calls: info.render.calls,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      descriptors: this.descriptors.map((d) => ({
        seed: d.seed,
        paletteName: d.paletteName,
        radius: d.radius,
        mass: d.mass,
        surfaceGravity: d.surfaceGravity,
        soiRadius: d.soiRadius,
        maxHeight: d.maxHeight,
      })),
    }
  }

  private createHud(root: HTMLElement): HTMLDivElement {
    const hud = document.createElement('div')
    hud.style.cssText =
      'position:absolute;top:16px;right:16px;padding:8px 10px;font:12px/1.5 monospace;color:#e5e7eb;' +
      'background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.12);border-radius:8px;min-width:220px;'
    const buttons = document.createElement('div')
    buttons.style.cssText = 'display:flex;gap:6px;margin-bottom:6px;'
    for (const level of ['low', 'mid', 'high'] as const) {
      const b = document.createElement('button')
      b.textContent = level
      b.dataset.detail = level
      b.style.cssText = 'padding:2px 8px;border:1px solid #555;border-radius:4px;background:#111;color:#e5e7eb;cursor:pointer;'
      b.addEventListener('click', () => {
        this.detail = level
        this.rebuild()
      })
      buttons.appendChild(b)
    }
    hud.appendChild(buttons)
    const text = document.createElement('pre')
    text.style.cssText = 'margin:0;white-space:pre;'
    hud.appendChild(text)
    root.appendChild(hud)
    return hud
  }

  private updateHud(): void {
    if (!this.hud) return
    const s = this.stats()
    const lines = [
      `detail ${s.detail}  tris ${s.triangles}  calls ${s.calls}`,
      `geometries ${s.geometries}  textures ${s.textures}`,
      ...s.descriptors.map(
        (d) => `seed ${d.seed} ${d.paletteName}  g ${d.surfaceGravity.toFixed(2)}  soi ${d.soiRadius.toFixed(0)}`,
      ),
    ]
    const pre = this.hud.querySelector('pre')!
    const next = lines.join('\n')
    if (pre.textContent !== next) pre.textContent = next
    for (const b of this.hud.querySelectorAll<HTMLButtonElement>('button')) {
      b.style.background = b.dataset.detail === s.detail ? '#4338ca' : '#111'
    }
  }

  private resize(): void {
    if (!this.root || !this.renderer || !this.camera) return
    const w = this.root.clientWidth || 1
    const h = this.root.clientHeight || 1
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }
}
