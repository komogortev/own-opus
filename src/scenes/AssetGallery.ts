/**
 * DEV-ONLY asset gallery (slice toy-assets; technique bench, slice asset-quality): the toy-mode station props on a
 * turntable, one at a time or as a lineup of all four, in front of a dark backdrop with a lighter band at prop height
 * (ART-PROFILE P6) and in the haze of the place each is for (P3). Every colour comes from `render/palette.ts`; the
 * props are built by `EntityWorld` from their Spec B defs, so what shows here is what the station gets.
 * Dev menu → "Asset gallery". Keys: ← / → or 1–4 pick, L lineup, Space pauses the turn, T cycles the look
 * (shipped → recommended).
 *
 * `window.__assetGallery` (browser checks and the technique matrix, `docs/research/asset-quality-techniques.md`):
 * `select(i)`, `setYaw(rad)`, `stats()`, `configure(partial config)`, `config()`, `lineup(on, rows?)` (rows > 1:
 * the lineup repeated further back, a load for the bench),
 * `bench(frames, [w, h])` (GPU / CPU ms, draw calls, triangles of the whole frame at a fixed size) and
 * `snapshot(type?)` (renders one frame and returns the canvas as a Blob).
 */
import {
  AmbientLight,
  BackSide,
  PCFShadowMap,
  BufferAttribute,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Euler,
  Fog,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  type Material,
} from 'three'
import { EntityWorld, createPalette, type EntityDef } from '@/entities'
import { STATION_PROPS, type PropInfo } from '@/entities/defs/stationProps'
import { MED_PROPS } from '@/entities/defs/medical'
import { LODGE_PROPS } from '@/entities/defs/lodging'
import { OFFICE_PROPS } from '@/entities/defs/office'
import { AMENITY_PROPS } from '@/entities/defs/amenity'
import { WASH_PROPS } from '@/entities/defs/washroom'
import { GARDEN_PROPS } from '@/entities/defs/garden'
import { MUSIC_PROPS } from '@/entities/defs/music'
import { TEMPLATE_PROPS } from '@/entities/defs/artTemplate'
import { PALETTE, createToonRamp, paint } from '@/render/palette'
import { PLACE_HAZE } from '@/render/haze'
import { PROP_LOOK, PROP_LOOK_OFF, PROP_LOOK_T2, type PropLook } from '@/render/propLook'
// the pipeline (EffectComposer and its passes, ~100 kB of three's examples) loads on mount: dev-only, kept out of the
// scenes chunk every game load fetches
import type { BenchRow, PostChoice } from './galleryPipeline'
import { SceneModule } from './SceneModule'
import { rendererPixelRatio } from '@/universe/device'

export interface GalleryStats {
  index: number
  info: PropInfo
  parts: number
  /** Draw calls this prop adds (frame with it shown minus the empty gallery). */
  drawCalls: number
  /** Triangles this prop adds. */
  triangles: number
  /** Palette slots its parts use. */
  slots: string[]
  /** Height, width (x), depth (z) of its parts' bounds, m. */
  bounds: [number, number, number]
  yaw: number
}

/** One cell of the technique matrix: what is on. */
export interface GalleryConfig {
  look: PropLook
  /** Micro-detail parts in the defs. */
  detail: boolean
  /** 'neutral' = ambient + white key (toy-assets); 'split' = hemisphere cool sky / warm ground + warm key. */
  lights: 'neutral' | 'split'
  /** The place's linear fog (P3). */
  fog: boolean
  post: PostChoice
  /** Fidelity ladder T2: the key light casts a hard shadow (`PCFShadowMap`) on the floor and the props. */
  shadow: boolean
}

/** No post at all, MSAA on the canvas: what every scene does today (the pipeline renders it straight to the canvas). */
export const POST_DIRECT: PostChoice = { aa: 'msaa', ao: 'none', grade: false }

/** The gallery as toy-assets shipped it: the matrix's "before". */
export const GALLERY_BEFORE: GalleryConfig = { look: PROP_LOOK_OFF, detail: false, lights: 'neutral', fog: true, post: POST_DIRECT, shadow: false }
/** The recommended set (`docs/research/asset-quality-techniques.md`). */
export const GALLERY_RECOMMENDED: GalleryConfig = { look: PROP_LOOK, detail: true, lights: 'split', fog: true, post: POST_DIRECT, shadow: false }
/** Fidelity ladder T2 (`docs/research/fidelity-ladder.md`): T1 plus the key's hard shadow and baked corner AO. */
export const GALLERY_T2: GalleryConfig = { ...GALLERY_RECOMMENDED, look: PROP_LOOK_T2, shadow: true }

const TURN_RAD_S = 0.35
const LINEUP_GAP = 0.6
const LINEUP_YAW = -0.5

/** Axis-aligned bounds of a def's parts at yaw 0: each part's box corners turned by its `rot` about its base point. */
function extent(def: EntityDef): { min: [number, number, number]; max: [number, number, number] } {
  const min: [number, number, number] = [Infinity, Infinity, Infinity]
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  const v = new Vector3()
  const e = new Euler()
  for (const p of def.parts) {
    e.set(...(p.rot ?? [0, 0, 0]))
    for (const cx of [-0.5, 0.5]) for (const cy of [0, 1]) for (const cz of [-0.5, 0.5]) {
      v.set(cx * p.size[0], cy * p.size[1], cz * p.size[2]).applyEuler(e).add(new Vector3(...p.at))
      const c = [v.x, v.y, v.z]
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], c[k]!)
        max[k] = Math.max(max[k], c[k]!)
      }
    }
  }
  return { min, max }
}

/** The four props with or without micro-detail (each maker takes `detail`; the set's own options kept). */
/** Every gallery entry's info, in `makeDefs` order. */
const GALLERY_INFO: readonly PropInfo[] = [...STATION_PROPS.map((p) => p.info), ...MED_PROPS.map((p) => p.info), ...LODGE_PROPS.map((p) => p.info), ...OFFICE_PROPS.map((p) => p.info), ...AMENITY_PROPS.map((p) => p.info), ...WASH_PROPS.map((p) => p.info), ...GARDEN_PROPS.map((p) => p.info), ...MUSIC_PROPS.map((p) => p.info), ...TEMPLATE_PROPS.map((p) => p.info)]

function makeDefs(detail: boolean): EntityDef[] {
  return [...STATION_PROPS.map((p) => p.make({ detail })), ...MED_PROPS.map((p) => p.make()), ...LODGE_PROPS.map((p) => p.make()), ...OFFICE_PROPS.map((p) => p.make()), ...AMENITY_PROPS.map((p) => p.make()), ...WASH_PROPS.map((p) => p.make()), ...GARDEN_PROPS.map((p) => p.make()), ...MUSIC_PROPS.map((p) => p.make()), ...TEMPLATE_PROPS.map((p) => p.make())]
}

export class AssetGallery extends SceneModule {
  readonly id = 'asset-gallery'

  private index = 0
  private yaw = -0.6
  private paused = false
  private lineupOn = false
  /** Lineup rows (stress for the bench): each row is the four props again, 3.5 m further back. */
  private rows = 1
  private cfg: GalleryConfig = GALLERY_RECOMMENDED

  protected async onMount(container: HTMLElement): Promise<void> {
    const root = document.createElement('div')
    root.style.cssText = 'position:absolute;inset:0;'
    container.appendChild(root)
    this.track('dom', () => root.remove())

    const renderer = new WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(rendererPixelRatio())
    root.appendChild(renderer.domElement)
    this.track('renderer', () => {
      renderer.dispose()
      renderer.forceContextLoss()
    })

    const scene = new Scene()
    const camera = new PerspectiveCamera(38, 1, 0.05, 200)
    const ramp = createToonRamp()
    this.track('texture', () => ramp.dispose())
    const { GalleryPipeline } = await import('./galleryPipeline')
    const pipeline = new GalleryPipeline(renderer, scene, camera, POST_DIRECT)
    this.track('pipeline', () => pipeline.dispose())

    // Lights. Neutral (toy-assets): white ambient fill and a white key from front-left above. Split: a cool sky over a
    // warm-dark ground (hemisphere) and a warm key, the same key direction (palette slots `gallery.light.*`).
    const neutral = [new AmbientLight(undefined, 0.55), new DirectionalLight(undefined, 2.1)] as const
    const split = [
      new HemisphereLight(paint('gallery.light.sky'), paint('gallery.light.ground'), 1.25),
      new DirectionalLight(paint('gallery.light.key'), 2.0),
    ] as const
    for (const key of [neutral[1], split[1]]) {
      key.position.set(-4, 7, -5)
      key.shadow.mapSize.set(2048, 2048)
      key.shadow.bias = -0.0005
      key.shadow.normalBias = 0.04
      const sc = key.shadow.camera
      sc.left = sc.bottom = -8
      sc.right = sc.top = 8
      sc.near = 1
      sc.far = 30
      sc.updateProjectionMatrix()
    }
    renderer.shadowMap.type = PCFShadowMap
    for (const l of [...neutral, ...split]) scene.add(l)
    const setLights = (which: GalleryConfig['lights'], shadow: boolean) => {
      for (const l of neutral) l.visible = which === 'neutral'
      for (const l of split) l.visible = which === 'split'
      if (renderer.shadowMap.enabled !== shadow) {
        renderer.shadowMap.enabled = shadow
        // programs carry the shadow flag: recompile every material once
        scene.traverse((o) => {
          const m = (o as Mesh).material as Material | Material[] | undefined
          for (const x of Array.isArray(m) ? m : m ? [m] : []) x.needsUpdate = true
        })
      }
      neutral[1].castShadow = split[1].castShadow = shadow
      scene.traverse((o) => {
        if (o === floor || o === plinth) o.receiveShadow = shadow
        else if (o.name.startsWith('entities:')) o.castShadow = o.receiveShadow = shadow
      })
    }

    // Backdrop: a large inward cylinder, dark sky and floor with a lighter band at prop height (P6). No fog on it.
    const backGeo = new CylinderGeometry(40, 40, 60, 48, 24, true)
    const sky = new Color(paint('gallery.sky'))
    const band = new Color(paint('gallery.band'))
    const pos = backGeo.getAttribute('position')
    const cols = new Float32Array(pos.count * 3)
    const c = new Color()
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) // −30 … 30, the floor sits at 0
      const w = Math.exp(-(((y - 1.5) / 4.5) ** 2))
      c.copy(sky).lerp(band, w)
      c.toArray(cols, i * 3)
    }
    backGeo.setAttribute('color', new BufferAttribute(cols, 3))
    const backMat = new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false })
    scene.add(new Mesh(backGeo, backMat))
    this.track('geometry', () => backGeo.dispose())
    this.track('material', () => backMat.dispose())

    // Floor and turntable plinth (faceted, toon, P4).
    const floorGeo = new CylinderGeometry(30, 30, 0.02, 12)
    const floorMat = new MeshToonMaterial({ color: paint('gallery.floor'), gradientMap: ramp })
    const floor = new Mesh(floorGeo, floorMat)
    floor.position.y = -0.11
    scene.add(floor)
    const plinthGeo = new CylinderGeometry(1, 1, 0.1, 12)
    const plinthMat = new MeshToonMaterial({ color: paint('gallery.plinth'), gradientMap: ramp })
    const plinth = new Mesh(plinthGeo, plinthMat)
    plinth.position.y = -0.05
    scene.add(plinth)
    for (const [kind, d] of [['geometry', () => floorGeo.dispose()], ['material', () => floorMat.dispose()], ['geometry', () => plinthGeo.dispose()], ['material', () => plinthMat.dispose()]] as const) this.track(kind, d)

    // The props: rebuilt when the look or the detail changes (a look is baked into the batch materials).
    let defs: EntityDef[] = []
    let world: EntityWorld | null = null
    let built = ''
    const lineupX: number[] = []
    const buildWorld = () => {
      const key = `${JSON.stringify(this.cfg.look)}|${this.cfg.detail}|${this.lineupOn}|${this.rows}`
      if (key === built && world) return
      world?.dispose()
      built = key
      defs = makeDefs(this.cfg.detail)
      world = new EntityWorld({ scene, palette: createPalette({ slots: PALETTE, ramp }), defs, look: this.cfg.look })
      lineupX.length = 0
      if (this.lineupOn) {
        // side by side along x, each turned to show its front three-quarter
        const widths = defs.map((d) => {
          const { min, max } = extent(d)
          return Math.max(max[0] - min[0], max[2] - min[2])
        })
        let x = -(widths.reduce((a, b) => a + b, 0) + LINEUP_GAP * (widths.length - 1)) / 2
        widths.forEach((w, i) => {
          // the def's origin is not its middle (the barrier arm reaches out one side): centre its turned bounds
          const { min, max } = extent(defs[i]!)
          const [cx, cz] = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2]
          lineupX.push(x + w / 2 - (cx * Math.cos(LINEUP_YAW) + cz * Math.sin(LINEUP_YAW)))
          x += w + LINEUP_GAP
        })
      }
      world.build(defs.map((d, i) => ({ id: `gallery-${i}`, def: d.def, set: `prop-${i}`, at: [this.lineupOn ? lineupX[i]! : 0, 0, 0], yaw: this.lineupOn ? LINEUP_YAW : this.yaw })))
      if (this.lineupOn) for (let row = 1; row < this.rows; row++) world.build(defs.map((d, i) => ({ id: `gallery-${i}-r${row}`, def: d.def, set: `prop-${i}`, at: [lineupX[i]!, 0, row * 3.5], yaw: LINEUP_YAW })))
      plinth.visible = !this.lineupOn
    }
    this.track('entities', () => world?.dispose())

    // HUD (rgba colours: the hex-literal guard covers TS sources).
    const hud = document.createElement('div')
    hud.style.cssText = 'position:absolute;left:12px;bottom:12px;max-width:620px;padding:10px 12px;font:12px/1.45 ui-monospace,monospace;color:rgba(235,240,245,0.95);background:rgba(10,12,16,0.72);border-radius:6px;white-space:pre-wrap;pointer-events:none;'
    root.appendChild(hud)

    const resize = () => {
      const w = root.clientWidth || 1
      const h = root.clientHeight || 1
      pipeline.setSize(w, h)
      renderer.domElement.style.width = `${w}px`
      renderer.domElement.style.height = `${h}px`
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(root)
    this.track('observer', () => ro.disconnect())

    const frame = () => {
      if (this.lineupOn) {
        const span = lineupX.length ? lineupX[lineupX.length - 1]! - lineupX[0]! + 2.6 : 8
        const dist = span / (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + 1.0
        camera.position.set(0, 1.9, -dist)
        camera.lookAt(0, 1.0, 0)
        return
      }
      const { min, max } = extent(defs[this.index]!)
      const r = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2
      const cy = (min[1] + max[1]) / 2
      const dist = r * 2.7 + 0.9
      camera.position.set(dist * 0.35, cy + r * 0.55 + 0.4, -dist)
      camera.lookAt(0, cy, 0)
    }
    const measured = new Map<number, { calls: number; tris: number }>()
    const measure = () => {
      // the prop's own draw calls and triangles: the frame with it shown minus the frame with no prop
      const r = renderer.info.render
      defs.forEach((_, k) => world!.show(`prop-${k}`, false))
      renderer.render(scene, camera)
      const base = { calls: r.calls, tris: r.triangles }
      world!.show(`prop-${this.index}`, true)
      renderer.render(scene, camera)
      measured.set(this.index, { calls: r.calls - base.calls, tris: r.triangles - base.tris })
      defs.forEach((_, k) => world!.show(`prop-${k}`, this.lineupOn || k === this.index))
    }
    const apply = () => {
      buildWorld()
      setLights(this.cfg.lights, this.cfg.shadow)
      if (pipeline.choice !== this.cfg.post) pipeline.configure(this.cfg.post)
      const place = this.lineupOn ? 'gate' : GALLERY_INFO[this.index]!.place
      const haze = PLACE_HAZE[place]
      scene.fog = this.cfg.fog ? new Fog(paint(haze.slot), haze.near * (this.lineupOn ? 1.6 : 1), haze.far * (this.lineupOn ? 1.6 : 1)) : null
      frame()
      measure()
    }
    const select = (i: number) => {
      this.index = ((i % defs.length) + defs.length) % defs.length
      apply()
    }
    const stats = (): GalleryStats => {
      const def = defs[this.index]!
      const { min, max } = extent(def)
      const m = measured.get(this.index)!
      return {
        index: this.index,
        info: GALLERY_INFO[this.index]!,
        parts: def.parts.length,
        drawCalls: m.calls,
        triangles: m.tris,
        slots: [...new Set(def.parts.map((p) => p.slot))].sort(),
        bounds: [+(max[1] - min[1]).toFixed(2), +(max[0] - min[0]).toFixed(2), +(max[2] - min[2]).toFixed(2)],
        yaw: this.yaw,
      }
    }
    const lookName = () =>
      this.cfg.look === PROP_LOOK ? 'recommended' : this.cfg.look === PROP_LOOK_T2 ? 'T2' : this.cfg.look === PROP_LOOK_OFF ? 'shipped' : 'custom'
    const drawHud = () => {
      const s = stats()
      const haze = PLACE_HAZE[s.info.place]
      const p = this.cfg.post
      hud.textContent =
        `${s.index + 1}/${defs.length}  ${s.info.title}  (${s.info.def})${this.lineupOn ? '  [lineup]' : ''}\n` +
        `place: ${s.info.place}  haze ${haze.mood} ${haze.near}–${haze.far} m\n` +
        `parts ${s.parts}  draw calls ${s.drawCalls}  triangles ${s.triangles}  size h×w×d ${s.bounds.join(' × ')} m\n` +
        `look ${lookName()}  detail ${this.cfg.detail ? 'on' : 'off'}  lights ${this.cfg.lights}  shadow ${this.cfg.shadow ? 'on' : 'off'}  aa ${p.aa}  ao ${p.ao}  grade ${p.grade ? 'on' : 'off'}\n` +
        `slots: ${s.slots.join(', ')}\n${s.info.why}\n← / → or 1–${defs.length}: pick   L: lineup   T: look   Space: pause the turn`
    }
    buildWorld()
    select(0)
    drawHud()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') select(this.index + 1)
      else if (e.key === 'ArrowLeft') select(this.index - 1)
      else if (/^[1-9]$/.test(e.key) && Number(e.key) <= defs.length) select(Number(e.key) - 1)
      else if (e.key === ' ') this.paused = !this.paused
      else if (e.key === 'l' || e.key === 'L') {
        this.lineupOn = !this.lineupOn
        apply()
      } else if (e.key === 't' || e.key === 'T') {
        // shipped → recommended (T1) → T2 → shipped
        this.cfg = this.cfg.look === PROP_LOOK_OFF ? GALLERY_RECOMMENDED : this.cfg.look === PROP_LOOK ? GALLERY_T2 : GALLERY_BEFORE
        apply()
      } else return
      drawHud()
    }
    window.addEventListener('keydown', onKey)
    this.track('listener', () => window.removeEventListener('keydown', onKey))

    const handle = {
      select: (i: number) => (select(i), drawHud(), stats()),
      setYaw: (rad: number) => {
        this.yaw = rad
        this.paused = true
        if (!this.lineupOn) world!.setPose(`gallery-${this.index}`, { position: [0, 0, 0], yaw: rad })
        return stats()
      },
      stats,
      config: (): GalleryConfig => this.cfg,
      configure: (c: Partial<GalleryConfig>) => {
        this.cfg = { ...this.cfg, ...c }
        apply()
        drawHud()
        return this.cfg
      },
      lineup: (on: boolean, rows = 1) => {
        this.lineupOn = on
        this.rows = Math.max(1, Math.floor(rows))
        apply()
        drawHud()
      },
      /** Times `frames` frames of the current config at a fixed drawing-buffer size (pixel ratio 1). */
      bench: async (frames = 60, size: [number, number] = [1600, 900]): Promise<BenchRow> => {
        const was = this.paused
        this.paused = true
        const pr = renderer.getPixelRatio()
        renderer.setPixelRatio(1)
        pipeline.setSize(size[0], size[1])
        camera.aspect = size[0] / size[1]
        camera.updateProjectionMatrix()
        frame()
        try {
          return await pipeline.bench(frames)
        } finally {
          renderer.setPixelRatio(pr)
          resize()
          frame()
          this.paused = was
        }
      },
      /** One frame of the current config, then the canvas as an image (the HUD is DOM, not in it). */
      snapshot: (type = 'image/jpeg'): Promise<Blob> =>
        new Promise((res, rej) => {
          pipeline.render()
          renderer.domElement.toBlob((b) => (b ? res(b) : rej(new Error('no blob'))), type, 0.92)
        }),
    }
    ;(window as unknown as { __assetGallery?: typeof handle }).__assetGallery = handle
    this.track('debug', () => delete (window as unknown as { __assetGallery?: unknown }).__assetGallery)

    let last = performance.now()
    let raf = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (!this.paused && !this.lineupOn) {
        this.yaw += TURN_RAD_S * dt
        world!.setPose(`gallery-${this.index}`, { position: [0, 0, 0], yaw: this.yaw })
      }
      pipeline.render()
    }
    raf = requestAnimationFrame(loop)
    this.track('raf', () => cancelAnimationFrame(raf))
  }

  protected async onUnmount(): Promise<void> {
    // every handle is tracked; SceneModule.unmount releases them
  }
}
