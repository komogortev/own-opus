/**
 * Surface (S3b): the surface layer as a standalone scene. Walk a small generator planet on geomorphed
 * tiles, drop balls under point gravity. Every resource goes through `SceneModule.track()`, so the
 * scene-switch leak check counts it.
 *
 * Keys: WASD walk · Shift run · Space jump · B drop ball · M toggle geomorph (debug) · drag orbit
 * camera (yaw turns the body) · Esc menu. No wheel zoom (owner 2026-12-05: zoom only by dialogue or cinematic direction).
 * Debug handle: `window.__universe.surface`.
 */
import { worldPause } from '@/universe/pause'
import type { WebGLRenderer } from 'three'
import { FEEL } from '@/universe/feel'
import type { EngineContext, ShellContext } from '@/vendor/engine-core'
import { SceneModule, resourceLedger } from '@/scenes/SceneModule'
import type { SceneAction, SceneActionProvider } from '@/scenes/actions'
import { borrowWorld } from '@/world/session'
import { surfacePart } from '@/world/surfacePart'
import type { WorldRuntime } from '@/world/WorldRuntime'
// Type-only here: the layer (and Rapier's ~2 MB inlined wasm) is loaded on first mount, not with the shell.
import type { SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import type { WorkerTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { fitCamera } from '@/render/fovByAspect'

const FIXED_DT = 1 / 60
const MAX_STEPS_PER_FRAME = 5
const FRAME_WINDOW = 600
const HUD_EVERY_MS = 200

export interface SurfaceFrameStats {
  frames: number
  avgFrameMs: number
  p95FrameMs: number
  maxFrameMs: number
  /** CPU per frame: fixed steps + terrain update + render submit. */
  avgWorkMs: number
  maxWorkMs: number
  avgStepMs: number
  avgTerrainMs: number
  avgRenderMs: number
  maxTerrainMs: number
  fps: number
}

export interface SurfaceRenderInfo {
  calls: number
  triangles: number
  geometries: number
  textures: number
}

export interface SurfaceDebugHandle {
  layer: SurfaceLayer
  stats(): SurfaceFrameStats
  resetStats(): void
  info(): SurfaceRenderInfo
  /** Scripted walk: forward input on/off (boost = run multiplier). */
  autoWalk(on: boolean, boost?: number): void
  dropBall(): number
  workerMs(): { last: number; max: number; built: number }
}

type UniverseDebug = NonNullable<Window['__universe']> & {
  surface?: SurfaceDebugHandle
}
const universe = (): UniverseDebug => (window.__universe = window.__universe ?? {}) as UniverseDebug

export class SurfaceModule extends SceneModule implements SceneActionProvider {
  readonly id = 'surface'

  private renderer?: WebGLRenderer
  private borrowed?: ReturnType<typeof borrowWorld>
  private world?: WorldRuntime
  private layer?: SurfaceLayer
  private service?: WorkerTileBuildService
  private hud?: HTMLDivElement
  private raf = 0
  private lastTime = 0
  private acc = 0
  private keys = new Set<string>()
  private auto: { on: boolean; boost: number } = { on: false, boost: 1 }
  /** Shift multiplier on the jog speed (calibration: sprint 7.5 m/s). */
  runBoost: number = FEEL.runBoost
  /** Drag → turn and pitch, rad per pixel (same as in flight). */
  lookPerPx: number = FEEL.lookRadPerPx
  private frameMs = new Float32Array(FRAME_WINDOW)
  private workMs = new Float32Array(FRAME_WINDOW)
  private stepMs = new Float32Array(FRAME_WINDOW)
  private terrainMs = new Float32Array(FRAME_WINDOW)
  private renderMs = new Float32Array(FRAME_WINDOW)
  private frameCount = 0
  private lastHud = 0
  /** Body speed over the ground, m/s (from position deltas between HUD draws). */
  private lastPos?: { x: number; y: number; z: number; t: number }
  private speed = 0

  protected async onMount(container: HTMLElement, _context: ShellContext | EngineContext): Promise<void> {
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative'

    // The session's world (UNIVERSE-RUNTIME S4): its `interior` renderer, its clock and the surface part outlive this
    // scene; leaving keeps the ground, the balls and where he stood for the next visit.
    const world = (this.borrowed ??= borrowWorld()).world
    this.world = world
    this.track('world', () => {
      this.borrowed?.release()
      this.borrowed = undefined
    })
    const renderer = world.renderer('interior')
    this.renderer = renderer
    const canvas = renderer.domElement
    canvas.tabIndex = 0

    const { subjectFigure } = await import('@/characters/figure')
    const part = await surfacePart(world, subjectFigure)
    const { layer, service } = part
    this.layer = layer
    this.service = service
    const resize = (w: number, h: number) => {
      fitCamera(layer.camera, w, h)
    }
    this.track('renderer', world.attach('interior', container, resize))
    this.track('layer', () => {
      part.resume = layer.exit() // he is where he was next time; the world disposes the layer when the session closes
      this.renderer = this.layer = this.service = this.hud = this.world = undefined
    })
    if (part.resume) layer.enter(part.resume)
    else {
      const { landSpawn } = await import('@/layers/surface/testPlanet')
      const spawn = landSpawn(layer.desc)
      layer.enter({ simTime: world.clock.t, camera: { position: [spawn.x, spawn.y, spawn.z], quaternion: [0, 0, 0, 1] } })
    }

    const hud = document.createElement('div')
    hud.style.cssText =
      'position:absolute;right:16px;bottom:16px;padding:8px 12px;border-radius:8px;font:11px/1.45 ui-monospace,monospace;' +
      'color:#e4e4e7;background:rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.1);pointer-events:none;white-space:pre'
    hud.dataset.testid = 'surface-hud'
    container.appendChild(hud)
    this.hud = hud
    this.track('dom', () => hud.remove())

    // Calibration panel (dev builds only; tree-shaken from production).
    if (import.meta.env.DEV) {
      const [{ mountTuningPanel }, { applyFoot }] = await Promise.all([import('@/calibration/mountPanel'), import('@/calibration/apply')])
      this.track('dom', mountTuningPanel(container, (t) => applyFoot(t, { walker: layer.walker, input: this, rig: layer, camera: layer.camera })))
    }

    this.bindInput(canvas)

    const u = universe()
    u.ledger = resourceLedger
    u.surface = {
      layer,
      stats: () => this.stats(),
      resetStats: () => {
        this.frameCount = 0
        layer.terrain.resetMaxUpdate()
      },
      info: () => this.info(),
      autoWalk: (on, boost = 1) => (this.auto = { on, boost }),
      dropBall: () => layer.dropBall(),
      workerMs: () => ({ last: service.lastWorkerMs, max: service.maxWorkerMs, built: service.built }),
    }
    this.track('debug-handle', () => {
      delete universe().surface
    })

    this.lastTime = performance.now()
    this.raf = requestAnimationFrame(this.frame)
    this.track('raf', () => cancelAnimationFrame(this.raf))
    this.emit('surface:ready')
  }

  protected async onUnmount(): Promise<void> {
    // SceneModule.unmount releases every tracked handle in reverse order.
  }

  private bindInput(canvas: HTMLCanvasElement): void {
    const down = (e: KeyboardEvent) => {
      // Keys typed into the shell's UI (menu buttons, inputs) are not game input.
      const t = e.target as HTMLElement | null
      if (t && t !== document.body && t !== canvas && t.closest('button, input, textarea, select, [contenteditable]')) return
      const k = e.key.toLowerCase()
      this.keys.add(k)
      const layer = this.layer
      if (!layer) return
      if (k === ' ') layer.input.jump = true
      if (k === 'b' && !e.repeat) layer.dropBall()
      if (k === 'm' && !e.repeat) layer.terrain.morphEnabled = !layer.terrain.morphEnabled
    }
    const up = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase())
    const blur = () => this.keys.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    this.track('listener', () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    })

    let dragging = false
    let lastX = 0
    let lastY = 0
    const pd = (e: PointerEvent) => {
      dragging = true
      lastX = e.clientX
      lastY = e.clientY
      canvas.setPointerCapture(e.pointerId)
      canvas.focus()
    }
    const pm = (e: PointerEvent) => {
      if (!dragging || !this.layer) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      this.layer.walker.turn(-dx * this.lookPerPx)
      this.layer.cameraPitch = Math.max(-0.2, Math.min(1.4, this.layer.cameraPitch + dy * this.lookPerPx))
    }
    const pu = () => (dragging = false)
    canvas.addEventListener('pointerdown', pd)
    canvas.addEventListener('pointermove', pm)
    canvas.addEventListener('pointerup', pu)
    canvas.addEventListener('pointercancel', pu)
    canvas.addEventListener('lostpointercapture', pu)
    this.track('listener', () => {
      canvas.removeEventListener('pointerdown', pd)
      canvas.removeEventListener('pointermove', pm)
      canvas.removeEventListener('pointerup', pu)
      canvas.removeEventListener('pointercancel', pu)
      canvas.removeEventListener('lostpointercapture', pu)
    })
  }

  actions(): SceneAction[] {
    const layer = this.layer
    return [
      { id: 'drop', group: 'Play', label: 'Drop ball (B)', run: () => layer?.dropBall() },
      {
        id: 'walk',
        group: 'Play',
        label: this.auto.on ? 'Stop scripted walk' : 'Scripted walk (run)',
        run: () => (this.auto = { on: !this.auto.on, boost: 2 }),
      },
      {
        id: 'morph',
        group: 'View',
        label: `Geomorph: ${layer?.terrain.morphEnabled === false ? 'off → on' : 'on → off'} (M)`,
        run: () => layer && (layer.terrain.morphEnabled = !layer.terrain.morphEnabled),
      },
    ]
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    const renderer = this.renderer
    const layer = this.layer
    if (!renderer || !layer) return
    const dtFrame = Math.min(0.25, (now - this.lastTime) / 1000)
    this.lastTime = now

    const k = this.keys
    const fwd = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0)
    const side = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)
    layer.input.forward = this.auto.on ? 1 : fwd
    layer.input.right = this.auto.on ? 0 : side
    layer.input.boost = this.auto.on ? this.auto.boost : k.has('shift') ? this.runBoost : 1

    const paused = worldPause.paused // pause world: no clock, no steps, no backlog; look and zoom go on
    if (!paused) this.world?.clock.step(dtFrame) // the view on screen steps the world's clock
    const t0 = performance.now()
    this.acc = paused ? 0 : this.acc + dtFrame
    let steps = 0
    while (this.acc >= FIXED_DT && steps < MAX_STEPS_PER_FRAME) {
      layer.tick(FIXED_DT)
      this.acc -= FIXED_DT
      steps++
    }
    if (steps === MAX_STEPS_PER_FRAME) this.acc = 0
    const t1 = performance.now()
    layer.frame(dtFrame)
    const t2 = performance.now()
    renderer.autoClear = true // the station's pass leaves the shared renderer at false and counting by hand
    renderer.info.autoReset = true
    renderer.render(layer.scene, layer.camera)
    const t3 = performance.now()

    const i = this.frameCount % FRAME_WINDOW
    this.frameMs[i] = dtFrame * 1000
    this.workMs[i] = t3 - t0
    this.stepMs[i] = t1 - t0
    this.terrainMs[i] = t2 - t1
    this.renderMs[i] = t3 - t2
    this.frameCount++

    if (now - this.lastHud >= HUD_EVERY_MS) {
      this.lastHud = now
      this.drawHud()
    }
  }

  private drawHud(): void {
    const layer = this.layer!
    const s = this.stats()
    const r = this.info()
    const t = layer.terrain.stats()
    const w = layer.walker
    const p = w.position
    const lat = (Math.asin(p.y / p.length()) * 180) / Math.PI
    const lon = (Math.atan2(p.z, p.x) * 180) / Math.PI
    const now = performance.now()
    if (this.lastPos) {
      const dt = (now - this.lastPos.t) / 1000
      if (dt > 0) this.speed = Math.hypot(p.x - this.lastPos.x, p.y - this.lastPos.y, p.z - this.lastPos.z) / dt
    }
    this.lastPos = { x: p.x, y: p.y, z: p.z, t: now }
    const hz = layer.haze
    const lines = [
      `Surface (S3c)  ${layer.spec?.id ?? 'fixture'}  R ${layer.desc.radius.toFixed(0)} m  g ${layer.desc.surfaceGravity.toFixed(2)} m/s²  relief ${layer.desc.maxHeight.toFixed(0)} m  seed ${layer.desc.seed}  (1 unit = 1 m)`,
      `body lat ${lat.toFixed(2)}° lon ${lon.toFixed(2)}°  altitude ${(p.length() - layer.desc.radius).toFixed(1)} m above sea (${w.altitude().toFixed(2)} m above ground)  speed ${this.speed.toFixed(1)} m/s  ${w.grounded ? 'grounded' : 'airborne'}`,
      `walked ${w.distanceWalked.toFixed(0)} m  fell-through ${w.fallThroughSteps}  held ${layer.heldSteps}${this.auto.on ? '  [scripted walk]' : ''}   haze ${hz.near.toFixed(0)}–${hz.far.toFixed(0)} m (camera horizon ${hz.horizon.toFixed(0)} m at ${hz.cameraHeight.toFixed(1)} m)`,
      '',
      `tiles by level  ${t.leavesByLevel.map((n, L) => `L${L}:${n}`).join(' ')}   total ${t.leaves}  (${(t.triangles / 1000).toFixed(0)}k tris)`,
      `tiles cached ${t.cached}  pending ${t.pending}  built ${t.built}  evicted ${t.evicted}  worker last ${this.service?.lastWorkerMs.toFixed(1) ?? 0} ms`,
      `colliders  tiles ${t.colliders}  world total ${layer.physics.colliderCount}  balls ${layer.physics.ballCount}  geomorph ${layer.terrain.morphEnabled ? 'on' : 'OFF'}`,
      '',
      `CPU/frame avg ${s.avgWorkMs.toFixed(2)} ms (step ${s.avgStepMs.toFixed(2)} · terrain ${s.avgTerrainMs.toFixed(2)} · render ${s.avgRenderMs.toFixed(2)})  max ${s.maxWorkMs.toFixed(1)} ms`,
      `fps ${s.fps.toFixed(0)}  frame p95 ${s.p95FrameMs.toFixed(1)} ms   draw calls ${r.calls}  gpu tris ${r.triangles}  geos ${r.geometries}`,
      'WASD walk · Shift run · Space jump · B ball · M morph · drag look · Esc menu',
    ]
    this.hud!.textContent = lines.join('\n')
  }

  private stats(): SurfaceFrameStats {
    const n = Math.min(this.frameCount, FRAME_WINDOW)
    const zero = { frames: 0, avgFrameMs: 0, p95FrameMs: 0, maxFrameMs: 0, avgWorkMs: 0, maxWorkMs: 0, avgStepMs: 0, avgTerrainMs: 0, avgRenderMs: 0, maxTerrainMs: 0, fps: 0 }
    if (n === 0) return zero
    const avg = (a: Float32Array) => a.subarray(0, n).reduce((x, y) => x + y, 0) / n
    const f = Array.from(this.frameMs.subarray(0, n)).sort((a, b) => a - b)
    const frameAvg = avg(this.frameMs)
    return {
      frames: this.frameCount,
      avgFrameMs: frameAvg,
      p95FrameMs: f[Math.min(n - 1, Math.floor(n * 0.95))],
      maxFrameMs: f[n - 1],
      avgWorkMs: avg(this.workMs),
      maxWorkMs: Math.max(...this.workMs.subarray(0, n)),
      avgStepMs: avg(this.stepMs),
      avgTerrainMs: avg(this.terrainMs),
      avgRenderMs: avg(this.renderMs),
      maxTerrainMs: Math.max(...this.terrainMs.subarray(0, n)),
      fps: 1000 / frameAvg,
    }
  }

  private info(): SurfaceRenderInfo {
    const i = this.renderer?.info
    if (!i) return { calls: 0, triangles: 0, geometries: 0, textures: 0 }
    return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures }
  }
}
