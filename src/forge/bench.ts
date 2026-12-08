/**
 * Forge F0: the bench (dev route `/forge`). A neutral lit stage, a 1.8 m figure for scale, fixed camera presets, a
 * turntable, and a fleet scene for the gate's frame-rate check. It draws what the bake gives (one mesh per material
 * group per LOD, slots as vertex colour, plus one LineSegments for the LOD's lines) and redraws on every forge edit. No
 * PBR, no env map: toon, unlit and glass. Two lightings: 'stage' (neutral, for props) and 'space' (one hard sun, dark
 * space, a cool rim light: the yacht's light, `docs/forge/yacht-refs.md`).
 */
import {
  Box3,
  Color,
  DirectionalLight,
  DoubleSide,
  GridHelper,
  Group,
  HemisphereLight,
  LOD,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  Matrix4,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Vector2,
  Scene,
  Sphere,
  Vector3,
  WebGLRenderer,
  type DataTexture,
  type Material,
  type Object3D,
} from 'three'
import type { EntityDef } from '@/entities/types'
import { PALETTE, TOON_RAMP_STEPS, createToonRamp } from '@/render/palette'
import { FrameStats } from '@/dev/frameStats'
import { partGeometry } from './bake'
import { GATE, type FleetMeasure } from './gate'
import type { Forge } from './forge'
import type { ForgeAsset, LineSet } from './source'
import { BenchWalk } from './walk'
import { assetFootprint, bakedMeshes, mountAsset, type MountedAsset } from '@/entities/mountAsset'
import { PoseClock } from '@/entities/asset'
import { xrayMaterial } from './xray'
import { pickCue, pickNear, playCue, type CueHit } from './cues'
import { FLOOR_HALF, resolveRule, resolveStage, yardLayout, type ColliderRule, type Stage, type YardLayout } from './yard'
import { rendererPixelRatio } from '@/universe/device'

export const PRESETS = ['front', 'side', 'top', '3/4', 'wide'] as const
export type Preset = (typeof PRESETS)[number]

/** View directions (from the target toward the camera). Front = the def's −z (the entity convention). */
const DIRS: Record<Preset, Vector3> = {
  front: new Vector3(0, 0.12, -1).normalize(),
  side: new Vector3(1, 0.12, 0).normalize(),
  top: new Vector3(0, 1, 0),
  '3/4': new Vector3(0.75, 0.45, -0.75).normalize(),
  wide: new Vector3(0.75, 0.45, -0.75).normalize(),
}

export type Lighting = 'stage' | 'space'

/** The walk camera's near plane, m: the figure and a wall at arm's length stay drawn (L14). */
const WALK_NEAR = 0.05
/** X-ray opacity of toon parts (owner L22: about 0.3 for skin panels) [proposal]. */
const XRAY_OPACITY = 0.3

/** The 1.8 m scale figure: legs, torso, arms, head (`[proposal]` proportions, 8 heads). */
const FIGURE: EntityDef = {
  def: 'forge.figure',
  collider: { mode: 'none' },
  instancing: 'unique',
  parts: [
    { name: 'legL', prim: { kind: 'box' }, at: [-0.1, 0, 0], size: [0.16, 0.86, 0.2], slot: 'forge.figure' },
    { name: 'legR', prim: { kind: 'box' }, at: [0.1, 0, 0], size: [0.16, 0.86, 0.2], slot: 'forge.figure' },
    { name: 'torso', prim: { kind: 'box' }, at: [0, 0.86, 0], size: [0.44, 0.66, 0.24], slot: 'forge.figure' },
    { name: 'armL', prim: { kind: 'box' }, at: [-0.29, 0.84, 0], size: [0.11, 0.66, 0.13], slot: 'forge.figure' },
    { name: 'armR', prim: { kind: 'box' }, at: [0.29, 0.84, 0], size: [0.11, 0.66, 0.13], slot: 'forge.figure' },
    { name: 'head', prim: { kind: 'ico', detail: 1 }, at: [0, 1.56, 0], size: [0.22, 0.24, 0.24], slot: 'forge.figure' },
  ],
}

export class Bench {
  readonly renderer: WebGLRenderer
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(35, 1, 0.1, 1e6)
  /**
   * The bench as one mountable group (owner steer L1, 2026-12-06): lights (with the key's target), stage, scale figure
   * and the asset, all relative to its own origin. Presets frame in its frame (`place` turns the view directions by
   * its world rotation). Today it sits at the scene origin; a later slice mounts it in an orbit frame.
   */
  readonly root = new Group()
  private readonly stage = new Group()
  /** The flat stage (floor disc + grid): hidden when the asset has a yard. */
  private readonly ground = new Group()
  /** The yard's dock ring and rails (owner L11), drawn from the walk's own layout. */
  private readonly dock = new Group()
  /**
   * The single view, mounted live through the L66 adapter (`mountAsset`): door leaves (+1 draw each) and posed parts
   * in their own groups, the rest baked. The fleet's LOD levels are the same adapter's static mounts (`lodMounts`).
   */
  private singleView: MountedAsset | null = null
  private readonly figure = new Group()
  private yacht = new Group()
  private readonly fleetRoot = new Group()
  private fleetLods: LOD[] = []
  private ramp: DataTexture | null = null
  private readonly mats = new Map<string, Material>()
  private lodMounts: MountedAsset[] = []
  private preset: Preset = '3/4'
  private spin = 0
  private raf = 0
  private last = 0
  private mode: 'single' | 'fleet' = 'single'
  /** Single view: which LOD to show; 'edit' = the one being edited. */
  show: number | 'edit' = 'edit'
  readonly stats = new FrameStats()
  private onFrame: ((ms: number, renderMs: number) => void) | null = null
  private readonly off: () => void
  /** Walk / inspect (owner L6); null until Rapier is up. */
  walk: BenchWalk | null = null
  /** A preset or a shot holds the camera until the next key or click hands it back to the walk. */
  private manualCam = false
  private readonly hintEl: HTMLDivElement
  private disposed = false

  private readonly key = new DirectionalLight(PALETTE['forge.light.key'], 2.6)
  private readonly rim = new DirectionalLight(PALETTE['forge.light.rim'], 0)
  private readonly fill = new HemisphereLight(PALETTE['forge.light.sky'], PALETTE['forge.light.ground'], 1.1)
  lighting: Lighting = 'stage'
  /** Which parts the walk world builds (owner L19): 'auto' = the def's flags if it declares per-part colliders, else all. */
  colliderRule: ColliderRule = 'auto'
  /** The stage under the asset (L36): 'auto' follows the doors' `dock`; 'flat' or 'yard' overrides. View only. */
  stageKind: Stage = 'auto'
  /** View only (owner L22): toon parts drawn see-through; unlit parts unchanged; the asset is untouched. */
  xray = false

  constructor(private readonly host: HTMLElement, private readonly forge: Forge) {
    this.renderer = new WebGLRenderer({ antialias: true })
    this.renderer.setPixelRatio(rendererPixelRatio())
    host.appendChild(this.renderer.domElement)
    this.key.position.set(-0.55, 0.7, -0.45)
    this.rim.position.set(0.45, 0.25, 0.85)
    this.root.name = 'forge.bench'
    this.root.add(this.key, this.key.target, this.rim, this.rim.target, this.fill)
    this.light('stage')
    const floor: EntityDef = { def: 'forge.floor', collider: { mode: 'none' }, instancing: 'unique', parts: [{ name: 'floor', prim: { kind: 'cylinder', segments: 20 }, at: [0, -0.05, 0], size: [60, 0.05, 60], slot: 'forge.floor' }] }
    const grid = new GridHelper(60, 30, PALETTE['forge.grid'], PALETTE['forge.grid'])
    grid.position.y = 0.002
    this.ground.add(...this.meshes(floor), grid)
    this.stage.add(this.ground, this.dock)
    this.figure.add(...this.meshes(FIGURE))
    this.root.add(this.stage, this.figure, this.yacht)
    this.scene.add(this.root, this.fleetRoot)
    this.hintEl = document.createElement('div')
    this.hintEl.dataset.testid = 'forge-hint'
    this.hintEl.style.cssText = 'position:absolute;left:50%;bottom:14px;transform:translateX(-50%);font:12px ui-monospace,monospace;color:#cbd5e1;background:rgba(0,0,0,.45);padding:3px 8px;border-radius:4px;pointer-events:none;'
    host.appendChild(this.hintEl)
    this.off = forge.onChange(() => this.rebuild())
    new ResizeObserver(() => this.resize()).observe(host)
    this.resize()
    this.rebuild()
    window.addEventListener('keydown', this.takeBack)
    window.addEventListener('keydown', this.onKey)
    this.renderer.domElement.addEventListener('pointerdown', this.takeBack)
    this.renderer.domElement.addEventListener('pointerdown', this.clickDown)
    this.renderer.domElement.addEventListener('pointerup', this.clickUp)
    this.loop(performance.now())
  }

  /** L67: every cue played, newest last (the bench's own record, for checks). */
  readonly cuePlays: { cue: string; part: string; mode: string; at: number }[] = []
  private down: { x: number; y: number } | null = null

  private clickDown = (e: PointerEvent) => void (this.down = { x: e.clientX, y: e.clientY })

  /** A click (not an orbit drag): pick it against the asset's cues. With the pointer locked the ray is the screen centre. */
  private clickUp = (e: PointerEvent) => {
    const d = this.down
    this.down = null
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return
    const canvas = this.renderer.domElement
    const locked = document.pointerLockElement === canvas
    const r = canvas.getBoundingClientRect()
    const ndc = locked ? new Vector2(0, 0) : new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.clickCue(ndc)
  }

  /** Fire the cue a click at `ndc` (normalised device coordinates) hits, if any. Returns the cue's name, or null. */
  clickCue(ndc: Vector2): string | null {
    const asset = this.forge.get()
    const def = asset.lods[0]
    if (this.mode !== 'single' || !def || !asset.cues?.length) return null
    const ray = new Raycaster()
    ray.setFromCamera(ndc, this.camera)
    this.yacht.updateMatrixWorld(true)
    const toDef = new Matrix4().copy(this.yacht.matrixWorld).invert()
    const local = ray.ray.clone().applyMatrix4(toDef)
    const walking = this.walk?.mode === 'walk'
    const eye = walking ? this.walk!.feetPos().clone().add(new Vector3(0, 1.6, 0)).applyMatrix4(toDef) : undefined
    const hit = pickCue(def, asset.cues, local, eye, this.xray)
    return hit ? this.fire(hit, walking ? 'walk' : 'inspect') : null
  }

  /** E on foot (owner L70): the nearest 'use' cue part in reach, in front of him. Returns the cue's name, or null. */
  use(): string | null {
    const asset = this.forge.get()
    const def = asset.lods[0]
    if (this.mode !== 'single' || !def || !asset.cues?.length || this.walk?.mode !== 'walk') return null
    const eye = this.walk.feetPos().clone().add(new Vector3(0, 1.6, 0))
    const hit = pickNear(def, asset.cues, eye, this.walk.walker.heading)
    return hit ? this.fire(hit, 'use') : null
  }

  /** A cue fires: its sound, its pose toggle, and the record. */
  private fire(hit: CueHit, how: string): string {
    playCue(hit.cue)
    if (hit.cue.toggle) this.togglePose(hit.cue.toggle)
    this.cuePlays.push({ cue: hit.cue.name, part: hit.part, mode: how, at: performance.now() })
    return hit.cue.name
  }

  // ─── poses (L69b/L72): parts that move together between named poses, out of the static bake ──────────────────

  /** Where every pose set stands (L69b/L72): the shared clock (`src/entities/asset.ts`), kept across edits. */
  private readonly poseClock = new PoseClock()

  /** Step a pose set to its next pose (reversing a change in progress where it stands). Returns the target pose. */
  togglePose(name: string): string | null {
    const set = this.forge.get().poses?.find((s) => s.name === name)
    return set ? this.poseClock.toggle(set, performance.now()) : null
  }

  /** Where each pose set stands: its pose, or the change in progress and how far along it is (0..1). */
  poseState(): Record<string, { pose: string } | { from: string; to: string; t: number }> {
    const now = performance.now()
    return Object.fromEntries((this.forge.get().poses ?? []).map((set) => [set.name, this.poseClock.state(set, now)]))
  }

  /** Each frame: every posed part where its set's change has got to (the mount places them). */
  private applyPoses(): void {
    this.singleView?.applyPoses(this.poseClock, performance.now())
  }

  /** A key or a click after a preset: the walk (or the orbit) has the camera again. */
  private takeBack = (e: Event) => {
    const t = e.target as HTMLElement | null
    if (t && (t.tagName === 'SELECT' || t.tagName === 'INPUT')) return
    if (this.manualCam) {
      this.manualCam = false
      this.walkPlanes()
    }
  }

  private walkPlanes(): void {
    if (this.walk?.mode !== 'walk') return
    this.stage.visible = true
    this.camera.near = WALK_NEAR
    this.camera.far = 5000
    this.camera.updateProjectionMatrix()
  }

  /** Def-space bounds of the parts that stand on the stage (all below 8 m, none over 40 m): what the figure walks round. */
  private footprintOf(def: EntityDef | undefined): Box3 {
    return assetFootprint(def)
  }

  /** 'stage': neutral key + hemisphere fill on grey. 'space': one hard sun, a cool rim light from behind, near-black. */
  light(mode: Lighting): void {
    this.lighting = mode
    const space = mode === 'space'
    this.scene.background = new Color(space ? PALETTE['forge.space'] : PALETTE['forge.bg'])
    this.key.color.setHex(space ? PALETTE['forge.light.sun'] : PALETTE['forge.light.key'])
    this.key.intensity = space ? 3.2 : 2.6
    this.rim.intensity = space ? 1.4 : 0
    this.fill.intensity = space ? 0.12 : 1.1
  }

  /** The walk's world is LOD0's (colliders do not change with the LOD shown); the dock is drawn from the same layout. */
  private async syncWalk(asset: ForgeAsset, shownDef: EntityDef | undefined): Promise<void> {
    this.yacht.updateMatrixWorld(true)
    const whole = new Box3().setFromObject(this.yacht)
    const foot = this.footprintOf(shownDef)
    const doors = asset.doors ?? []
    const layout = yardLayout(asset.lods[0]!, doors, this.footprintOf(asset.lods[0]), this.colliderRule, this.stageKind)
    this.drawDock(layout)
    if (this.walk) {
      await this.walk.setAsset(layout, doors, foot, whole)
      return this.walk.setSeats(asset.seats ?? [])
    }
    const w = await BenchWalk.create(this.camera, this.renderer.domElement, this.figure, this.hintEl, layout, doors, foot, whole)
    if (this.disposed) return w.dispose()
    this.walk = w
    w.setSeats(asset.seats ?? [])
    w.hintExtra = () => this.hintExtra()
    w.onMode = () => this.walkPlanes()
    w.onUse = () => this.use() !== null
    this.walkPlanes()
  }

  /** The yard's dock and rails as one toon draw (floor slot); the flat stage shows only without a yard. */
  private drawDock(layout: YardLayout): void {
    this.disposeGroup(this.dock)
    this.dock.clear()
    this.ground.visible = layout.kind === 'flat'
    // the floor disc and grid are drawn at FLOOR_HALF; a long hull's floor grows, so the drawing scales with it
    const g = layout.floorHalf / FLOOR_HALF
    this.ground.scale.set(g, 1, g)
    if (layout.kind === 'flat') return
    const parts = layout.boxes
      .filter((b) => layout.dock.includes(b) || b.kind === 'rail')
      .map((b, i) => ({
        name: `${b.kind}${i}`,
        prim: { kind: 'box' as const },
        at: [b.center[0], b.center[1] - b.half[1], b.center[2]] as [number, number, number],
        size: [b.half[0] * 2, b.half[1] * 2, b.half[2] * 2] as [number, number, number],
        slot: b.kind === 'rail' ? 'forge.grid' : 'forge.floor',
      }))
    this.dock.add(...this.meshes({ def: 'forge.dock', collider: { mode: 'none' }, instancing: 'unique', parts }))
  }

  /** The bench's own hint: x-ray state and the collider rule in force. */
  private hintExtra(): string {
    const def = this.forge.get().lods[0]
    const rule = def ? resolveRule(def, this.colliderRule) : 'all'
    const stage = resolveStage(this.forge.get().doors ?? [], this.stageKind)
    return ` · X x-ray ${this.xray ? 'on' : 'off'} · colliders: ${this.colliderRule === 'auto' ? `auto (${rule})` : rule} · stage: ${this.stageKind === 'auto' ? `auto (${stage})` : stage}`
  }

  /** L36: the stage under the asset ('auto' | 'flat' | 'yard'); rebuilds the walk world and the drawn dock. */
  setStage(stage: Stage): void {
    this.stageKind = stage
    void this.syncWalk(this.forge.get(), this.forge.get().lods[this.show === 'edit' ? this.forge.lod() : this.show])
  }

  /** L19: rebuild the walk world under another collider rule. */
  setColliderRule(rule: ColliderRule): void {
    this.colliderRule = rule
    void this.syncWalk(this.forge.get(), this.forge.get().lods[this.show === 'edit' ? this.forge.lod() : this.show])
  }

  /** L22: toggle the see-through view. Swaps the toon meshes' material only; geometry, describe() and save() are untouched. */
  setXray(on: boolean): void {
    this.xray = on
    this.applyXray(this.yacht)
  }

  private applyXray(root: Object3D): void {
    root.traverse((o) => {
      const m = o as Mesh
      if (!m.isMesh) return
      const key = xrayMaterial(m.userData.forgeShader as string | undefined, !!m.userData.forgeLeaf, this.xray)
      if (!key) return
      m.material = this.material(key)
      m.renderOrder = this.xray ? 1 : 0
    })
  }

  private onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return
    if (e.code === 'KeyX' && !e.repeat) this.setXray(!this.xray)
  }

  /** Each frame: every door leaf to its door's open fraction (slide or iris), through the mount. */
  private slideLeaves(): void {
    const runs = this.walk?.doorRuns
    if (!runs || !this.singleView) return
    this.singleView.setDoors((name) => runs.find((r) => r.door.name === name)?.open ?? 0)
  }

  // ─── materials and meshes ──────────────────────────────────────────────────────────────────────────────────────

  /** One material per shader (+ opacity); the colour is the vertex colour (the slot), white × vertex. */
  private material(shader: string, opacity?: number): Material {
    const k = `${shader}|${opacity ?? ''}`
    let m = this.mats.get(k)
    if (!m) {
      m =
        shader === 'lines'
          ? new LineBasicMaterial({ vertexColors: true })
          : shader === 'unlit'
            ? new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
            : shader === 'xrayUnlit'
              ? new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, transparent: true, opacity: XRAY_OPACITY, depthWrite: false })
            : shader === 'xray'
              ? new MeshToonMaterial({ vertexColors: true, gradientMap: (this.ramp ??= createToonRamp(TOON_RAMP_STEPS)), side: DoubleSide, transparent: true, opacity: XRAY_OPACITY, depthWrite: false })
              : shader === 'glass'
              ? new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, depthWrite: false, side: DoubleSide })
              : new MeshToonMaterial({ vertexColors: true, gradientMap: (this.ramp ??= createToonRamp(TOON_RAMP_STEPS)), side: DoubleSide })
      this.mats.set(k, m)
    }
    return m
  }

  /** A def's draw (the stage's own furniture): the adapter's bake, one mesh per bake group, plus its lines. */
  private meshes(def: EntityDef, lines?: readonly LineSet[]): Object3D[] {
    return bakedMeshes(def, this.materialFor, lines)
  }

  private readonly materialFor = (shader: string, opacity?: number) => this.material(shader, opacity)

  private disposeGroup(g: Object3D): void {
    g.traverse((o) => (o as Mesh).geometry?.dispose())
  }

  private rebuild(): void {
    const asset = this.forge.get()
    for (const m of this.lodMounts) m.dispose()
    this.lodMounts = asset.lods.map((_, i) => mountAsset(asset, { lod: i, live: false, material: this.materialFor }))
    this.yacht.clear()
    this.singleView?.dispose()
    this.singleView = null
    const shown = this.show === 'edit' ? this.forge.lod() : Math.min(this.show, this.lodMounts.length - 1)
    this.poseClock.keepOnly(new Set((asset.poses ?? []).map((s) => s.name)))
    if (asset.lods[shown]) {
      // the doors slide and the posed parts turn: the live mount lifts them out of the static bake (the fleet and the gate keep the full bake)
      this.singleView = mountAsset(asset, { lod: shown, material: this.materialFor })
      this.yacht.add(this.singleView.group)
    }
    this.applyXray(this.yacht)
    if (!this.walk) {
      const hull = this.nearBox(asset.lods[shown])
      this.figure.position.set(hull.isEmpty() ? 2 : hull.max.x + 2, 0, hull.isEmpty() ? 0 : (hull.min.z + hull.max.z) / 2)
    }
    if (this.mode === 'fleet') this.buildFleet(this.fleetLods.length || GATE.fleet)
    else if (this.manualCam || !this.walk) this.place(this.preset)
    else this.walkPlanes() // the walk has the camera: an edit must not leave a preset's near plane on it
    void this.syncWalk(asset, asset.lods[shown])
  }

  // ─── camera ───────────────────────────────────────────────────────────────────────────────────────────────────

  /** The hull zone in def space: what the figure walks round (`footprintOf`); the whole LOD when nothing stands low. */
  private nearBox(def: EntityDef | undefined): Box3 {
    const foot = this.footprintOf(def)
    if (!foot.isEmpty() || !def) return foot
    for (const p of def.parts) {
      const g = partGeometry(p)
      g.computeBoundingBox()
      foot.union(g.boundingBox!)
      g.dispose()
    }
    return foot
  }

  private fit(box: Box3, dir: Vector3, up = new Vector3(0, 1, 0)): void {
    const s = box.getBoundingSphere(new Sphere())
    const vf = (this.camera.fov * Math.PI) / 360
    const hf = Math.atan(Math.tan(vf) * this.camera.aspect)
    const d = (s.radius / Math.sin(Math.min(vf, hf))) * 1.04
    this.camera.position.copy(s.center).addScaledVector(dir, d)
    this.camera.up.copy(up)
    this.camera.near = Math.max(0.05, (d - s.radius) * 0.5)
    this.camera.far = d + s.radius * 4
    this.camera.updateProjectionMatrix()
    this.camera.lookAt(s.center)
  }

  /** Point the camera at a preset and hold it there until the next key or click (then the walk has it again). */
  frame(p: Preset): void {
    this.manualCam = true
    this.figure.visible = true // the box figure for scale in presets and shots; his walk body steps out
    this.walk?.hideBody()
    this.place(p)
  }

  /** Near presets frame the hull zone and the figure; wide frames the whole asset. */
  private place(p: Preset): void {
    if (!PRESETS.includes(p)) throw new Error(`forge: preset '${p}' (known: ${PRESETS.join(', ')})`)
    this.preset = p
    this.root.updateMatrixWorld(true)
    const box = new Box3()
    if (p === 'wide') box.setFromObject(this.yacht)
    else {
      const asset = this.forge.get()
      const shown = this.show === 'edit' ? this.forge.lod() : this.show
      box.copy(this.nearBox(asset.lods[shown])).applyMatrix4(this.yacht.matrixWorld)
    }
    box.union(new Box3().setFromObject(this.figure))
    this.stage.visible = p !== 'wide'
    const q = this.root.getWorldQuaternion(new Quaternion())
    this.fit(box, DIRS[p].clone().applyQuaternion(q), (p === 'top' ? new Vector3(0, 0, -1) : new Vector3(0, 1, 0)).applyQuaternion(q))
  }

  // ─── fleet ─────────────────────────────────────────────────────────────────────────────────────────────────────

  /** `n` yachts with live LOD switching on a grid `spacing` m apart, each turned and lifted a little differently. */
  buildFleet(n: number = GATE.fleet, spacing = 1400, view: 'fit' | 'near' = 'fit'): void {
    this.mode = 'fleet'
    this.fleetRoot.clear()
    this.fleetLods = []
    const asset: ForgeAsset = this.forge.get()
    const cols = Math.ceil(Math.sqrt(n * 1.4))
    for (let i = 0; i < n; i++) {
      const lod = new LOD()
      this.lodMounts.forEach((m, k) => lod.addLevel(m.group.clone(), k === 0 ? 0 : asset.lodDistances[k - 1] ?? 1e9 * k))
      const c = i % cols
      const r = Math.floor(i / cols)
      lod.position.set((c - (cols - 1) / 2) * spacing, ((i * 37) % 11) * 40 - 200, r * spacing * 1.1)
      lod.rotation.set(0.25 * Math.sin(i * 1.7), i * 0.9, 0.2 * Math.cos(i * 2.3))
      this.fleetLods.push(lod)
      this.fleetRoot.add(lod)
    }
    this.yacht.visible = false
    this.stage.visible = false
    this.figure.visible = false
    this.fleetRoot.visible = true
    this.fleetRoot.updateMatrixWorld(true)
    if (view === 'fit') this.fit(new Box3().setFromObject(this.fleetRoot), new Vector3(0.6, 0.38, -1).normalize())
    else {
      // in among them: the front row ~1.6 km off (LOD0), the rows behind past the first hand-over
      this.camera.position.set(0, 250, -1600)
      this.camera.up.set(0, 1, 0)
      this.camera.near = 5
      this.camera.far = 1e5
      this.camera.updateProjectionMatrix()
      this.camera.lookAt(0, 250, spacing * 1.1)
    }
  }

  single(): void {
    this.mode = 'single'
    this.fleetRoot.clear()
    this.fleetLods = []
    this.yacht.visible = true
    this.figure.visible = true
    this.frame(this.preset)
  }

  /** Force every fleet yacht to one LOD (true = LOD0) or back to distance switching. */
  forceLod0(on: boolean): void {
    for (const l of this.fleetLods) l.autoUpdate = !on
    if (on) for (const l of this.fleetLods) l.levels.forEach((lv, k) => (lv.object.visible = k === 0))
  }

  /**
   * Measure the fleet: `frames` frames after a warm-up, wall time per frame from rAF (FrameStats), GPU time per frame
   * from EXT_disjoint_timer_query_webgl2 (as `dev/gpuBench.ts`), draw calls and triangles from the renderer.
   */
  async measure(frames = 300, warmMs = 1500, forcedLod0 = false): Promise<FleetMeasure> {
    if (this.mode !== 'fleet') this.buildFleet()
    this.forceLod0(forcedLod0)
    await new Promise((r) => setTimeout(r, warmMs))
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number } | null
    const queries: WebGLQuery[] = []
    this.stats.reset()
    let calls = 0
    let tris = 0
    await new Promise<void>((done) => {
      let k = 0
      this.onFrame = (ms, renderMs) => {
        if (k > 0) this.stats.record(ms, renderMs, 0, renderMs) // the first interval spans the hand-over
        calls = this.renderer.info.render.calls
        tris = this.renderer.info.render.triangles
        if (++k > frames) {
          this.onFrame = null
          done()
        }
      }
      this.beforeRender = ext
        ? () => {
            const q = gl.createQuery()!
            gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
            queries.push(q)
          }
        : null
      this.afterRender = ext ? () => gl.endQuery(ext.TIME_ELAPSED_EXT) : null
    })
    this.beforeRender = this.afterRender = null
    let gpuMs: FleetMeasure['gpuMs'] = null
    if (ext) {
      const until = performance.now() + 5000
      while (queries.some((q) => !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) && performance.now() < until) await new Promise((r) => setTimeout(r, 30))
      const ms = queries
        .filter((q) => gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))
        .map((q) => (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6)
        .sort((a, b) => a - b)
      queries.forEach((q) => gl.deleteQuery(q))
      if (ms.length) gpuMs = { med: +ms[ms.length >> 1]!.toFixed(3), p90: +ms[Math.floor(ms.length * 0.9)]!.toFixed(3) }
    }
    const s = this.stats.stats()
    const hist = this.lodMounts.map(() => 0)
    for (const l of this.fleetLods) {
      const k = l.autoUpdate ? l.getCurrentLevel() : 0
      hist[k] = (hist[k] ?? 0) + 1
    }
    this.forceLod0(false)
    return {
      yachts: this.fleetLods.length,
      frames: s.frames,
      fps: +s.fps.toFixed(2),
      avgFrameMs: +s.avgFrameMs.toFixed(3),
      p95FrameMs: +s.p95FrameMs.toFixed(3),
      gpuMs,
      drawCalls: calls,
      triangles: tris,
      canvas: [this.renderer.domElement.width, this.renderer.domElement.height],
      lodHistogram: hist,
      forcedLod0,
    }
  }

  // ─── loop ──────────────────────────────────────────────────────────────────────────────────────────────────────

  private beforeRender: (() => void) | null = null
  private afterRender: (() => void) | null = null

  turntable(radPerS: number): void {
    this.spin = radPerS
  }

  private resize(): void {
    const w = this.host.clientWidth || 1
    const h = this.host.clientHeight || 1
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    if (this.mode === 'single' && this.manualCam) this.place(this.preset)
    else this.camera.updateProjectionMatrix()
  }

  /** Draw one frame now. */
  render(): void {
    this.beforeRender?.()
    this.renderer.render(this.scene, this.camera)
    this.afterRender?.()
  }

  private loop = (t: number): void => {
    this.raf = requestAnimationFrame(this.loop)
    const ms = this.last ? t - this.last : 16.7
    this.last = t
    if (this.spin) this.yacht.rotation.y += (this.spin * ms) / 1000
    if (this.mode === 'single' && this.walk && !this.manualCam) this.walk.update(Math.min(ms, 100) / 1000)
    if (this.mode === 'single') this.slideLeaves()
    if (this.mode === 'single') this.applyPoses()
    // L14: whatever framed last (preset, shot, fleet), the walk camera keeps its own near plane
    if (this.mode === 'single' && !this.manualCam && this.walk?.mode === 'walk' && this.camera.near !== WALK_NEAR) this.walkPlanes()
    const t0 = performance.now()
    this.render()
    this.onFrame?.(ms, performance.now() - t0)
  }

  /** A PNG of the current view (rendered now, read before the buffer is cleared). */
  png(): string {
    this.render()
    return this.renderer.domElement.toDataURL('image/png')
  }

  dispose(): void {
    this.disposed = true
    window.removeEventListener('keydown', this.takeBack)
    this.renderer.domElement.removeEventListener('pointerdown', this.clickDown)
    this.renderer.domElement.removeEventListener('pointerup', this.clickUp)
    window.removeEventListener('keydown', this.onKey)
    this.walk?.dispose()
    this.hintEl.remove()
    cancelAnimationFrame(this.raf)
    this.off()
    for (const m of this.lodMounts) m.dispose()
    this.singleView?.dispose()
    this.disposeGroup(this.figure)
    this.disposeGroup(this.stage)
    for (const m of this.mats.values()) m.dispose()
    this.ramp?.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
