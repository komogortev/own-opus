/**
 * Playbox: the one playable scene (PLAN §4 L3, started early). Composes every system the spike has:
 *
 *   SystemLayer.tick (bodies move) → Player (camera rig + controller + autopilot; aboard: drives the
 *   Ship, whose own tracker locks it into a planet's SOI) → the camera's ProximityTracker (band
 *   events) → DetailStreamer (worker builds, evict)
 *   + fixed 60 Hz step, log-depth renderer, HUD, menu actions, `window.__universe.playbox`.
 *
 * Every resource goes through `SceneModule.track()`, so the scene-switch leak check counts it.
 * S3 (surface) and S4 (handover) add layers here instead of adding menu scenes.
 */
import { worldPause } from '@/universe/pause'
import { PerspectiveCamera, Vector3, type WebGLRenderer } from 'three'
import type { EngineContext, ShellContext } from '@/vendor/engine-core'
import { SceneModule, resourceLedger, type ResourceLedger } from '@/scenes/SceneModule'
import type { SceneAction, SceneActionProvider } from '@/scenes/actions'
import type { SystemLayer } from '@/layers/system/SystemLayer'
import type { WorkerBuildService } from '@/prefabs/planet/buildService'
import { borrowWorld } from '@/world/session'
import { systemWithService } from '@/world/parts'
import type { WorldRuntime } from '@/world/WorldRuntime'
import { Player } from '@/player/Player'
import { Ship } from '@/vehicles/Ship'
import { circularSpeed } from '@/vehicles/shipPhysics'
import { fitCamera } from '@/render/fovByAspect'

export const FIXED_DT = 1 / 60
const MAX_STEPS_PER_FRAME = 5
const FRAME_WINDOW = 600
const HUD_EVERY_MS = 200
/** The system layer camera's own fov and near (layer units; its far is the layer's `reach`), which the station's views change while they show it. */
const SYSTEM_FOV = 60
const SYSTEM_NEAR = 0.01
const OVERVIEW: { pos: [number, number, number]; look: [number, number, number] } = {
  pos: [0, 350, 1300],
  look: [0, 0, 0],
}
/** Metres → a short HUD string (m below 10 km, km above). */
const fmtM = (m: number) => (!Number.isFinite(m) ? '-' : Math.abs(m) < 10_000 ? `${m.toFixed(0)} m` : `${(m / 1000).toFixed(1)} km`)
const fmtMs = (ms: number) => (Math.abs(ms) < 10_000 ? `${ms.toFixed(ms < 100 ? 1 : 0)} m/s` : `${(ms / 1000).toFixed(1)} km/s`)

export interface FrameStats {
  frames: number
  avgFrameMs: number
  p95FrameMs: number
  maxFrameMs: number
  /** CPU time in step + render per frame. */
  avgWorkMs: number
  /** Worst CPU time per frame over the window: the hitch metric (not throttled by a hidden pane). */
  maxWorkMs: number
  fps: number
}

export interface RenderInfo {
  calls: number
  triangles: number
  geometries: number
  textures: number
}

export interface PlayboxDebugHandle {
  layer: SystemLayer
  player: Player
  ship: Ship
  /** Boards the ship if needed, then flies it to the body and lets the orbit assist capture it. */
  flyShipTo(bodyId: string): void
  board(): void
  leave(): void
  stats(): FrameStats
  /** Clears the frame window (measure one flight from a clean slate). */
  resetStats(): void
  info(): RenderInfo
  flyTo(bodyId: string, seconds?: number): void
  overview(): void
  teleport(pos: [number, number, number], lookAt?: [number, number, number]): void
  timeScale: number
  workerLastMs(): number
}

declare global {
  interface Window {
    __universe?: {
      playbox?: PlayboxDebugHandle
      ledger?: ResourceLedger
    }
  }
}

/**
 * Menu sections for this scene's actions (owner 2026-12-03: fold related sections). Kept beside the list, not in it,
 * so actions added later can declare their own `group` (an entry's own group wins over this map).
 */
const PLAYBOX_GROUPS: Record<string, string> = {
  board: 'Ship', 'ship-a': 'Ship', 'ship-b': 'Ship', assist: 'Ship',
  'fly-a': 'View', 'fly-b': 'View', overview: 'View', camera: 'View',
  time: 'Time', pause: 'Time',
}

export class PlayboxModule extends SceneModule implements SceneActionProvider {
  readonly id = 'playbox'

  private renderer?: WebGLRenderer
  private layer?: SystemLayer
  private player?: Player
  private ship?: Ship
  private service?: WorkerBuildService
  private borrowed?: ReturnType<typeof borrowWorld>
  private world?: WorldRuntime
  private hud?: HTMLDivElement
  private timeScale = 1
  private paused = false
  private raf = 0
  private lastTime = 0
  private acc = 0
  private frameMs = new Float32Array(FRAME_WINDOW)
  private workMs = new Float32Array(FRAME_WINDOW)
  private frameCount = 0
  private lastHud = 0

  protected async onMount(container: HTMLElement, _context: ShellContext | EngineContext): Promise<void> {
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative'

    // The session's world (UNIVERSE-RUNTIME S5): the system layer the station's windows and orbit view show, the `space`
    // renderer and the clock. The Playbox flies in that one universe (the station's hull included) and gives it back.
    const world = (this.borrowed ??= borrowWorld()).world
    this.world = world
    this.track('world', () => {
      this.borrowed?.release()
      this.borrowed = undefined
      this.renderer = this.layer = this.player = this.ship = this.service = this.hud = this.world = undefined
    })
    const renderer = world.renderer('space')
    this.renderer = renderer
    const canvas = renderer.domElement
    const { layer, service } = await systemWithService(world)
    this.layer = layer
    this.service = service
    layer.enter({ simTime: world.clock.t, camera: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } })
    this.track('layer', () => void layer.exit())
    const camera = layer.camera
    // The station's window pass and the orbit view set their own lens on this camera: the Playbox's is the layer's.
    camera.userData.baseFov = SYSTEM_FOV // the lens; `fitCamera` widens it in portrait
    camera.near = SYSTEM_NEAR
    camera.far = layer.reach.systemFarU // from the system's size (`universe/reach.ts`)
    // PLAN S4 H4.5 / camera C5: the player drives a gameplay camera, the eye proximity and streaming read; the render
    // camera takes its pose each frame (the base shot; a later shot overrides only the render camera)
    const eye = new PerspectiveCamera(camera.fov, camera.aspect, camera.near, camera.far)
    eye.userData.baseFov = SYSTEM_FOV
    layer.eye = eye
    this.track('eye', () => void (layer.eye = layer.camera))
    this.track('renderer', world.attach('space', container, (w, h) => {
      fitCamera(camera, w, h)
      fitCamera(eye, w, h)
    }))

    const player = new Player(eye, canvas, 1)
    this.player = player
    player.useAltitudeSpeed(() => layer.attractors(), layer.params.unitsPerMetre)
    this.track('player', () => player.dispose())
    player.onTeleport = () => layer.resetMotion()
    player.teleport(OVERVIEW.pos, OVERVIEW.look)

    // The ship starts in a circular orbit round planet-a at 3 radii, with the player aboard.
    const ship = new Ship(() => layer.attractors())
    this.ship = ship
    layer.scene.add(ship.object)
    this.track('ship', () => ship.dispose())
    player.ship = ship
    const home = layer.attractors().find((a) => a.id === 'planet-a')!
    const r0 = home.radius * 3
    ship.place(new Vector3(0, 0, r0).add(home.position), new Vector3(circularSpeed(home.mu, r0), 0, 0))
    eye.position.copy(ship.worldPosition)
    eye.lookAt(home.position)
    player.controller.syncAnglesFromCamera()
    player.board(ship)
    ship.snapOrientation(eye.quaternion)

    const hud = document.createElement('div')
    hud.style.cssText =
      'position:absolute;right:16px;bottom:16px;padding:8px 12px;border-radius:8px;font:11px/1.45 ui-monospace,monospace;' +
      'color:#d4d4d8;background:rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.1);pointer-events:none;white-space:pre'
    hud.dataset.testid = 'playbox-hud'
    container.appendChild(hud)
    this.hud = hud
    this.track('dom', () => hud.remove())

    // Calibration panel (dev builds only; tree-shaken from production).
    if (import.meta.env.DEV) {
      const [{ mountTuningPanel }, { applyFlight }] = await Promise.all([import('@/calibration/mountPanel'), import('@/calibration/apply')])
      const u = layer.params.unitsPerMetre
      this.track('dom', mountTuningPanel(container, (t) => applyFlight(t, { ship, player, unitsPerMetre: u })))
    }

    window.__universe = window.__universe ?? {}
    window.__universe.ledger = resourceLedger
    const self = this
    window.__universe.playbox = {
      layer,
      player,
      ship,
      flyShipTo: (id) => this.flyShipTo(id),
      board: () => player.board(ship),
      leave: () => player.leave(),
      stats: () => this.stats(),
      resetStats: () => {
        this.frameCount = 0
      },
      info: () => this.info(),
      flyTo: (id, seconds) => this.flyTo(id, seconds),
      overview: () => player.teleport(OVERVIEW.pos, OVERVIEW.look),
      teleport: (pos, look) => player.teleport(pos, look),
      get timeScale() {
        return self.timeScale
      },
      set timeScale(v: number) {
        self.timeScale = v
      },
      workerLastMs: () => service.lastWorkerMs,
    }
    this.track('debug-handle', () => {
      if (window.__universe) delete window.__universe.playbox
    })

    this.lastTime = performance.now()
    this.raf = requestAnimationFrame(this.frame)
    this.track('raf', () => cancelAnimationFrame(this.raf))
    this.emit('playbox:ready')
  }

  protected async onUnmount(): Promise<void> {
    // Nothing here: SceneModule.unmount then releases every tracked handle in reverse order
    // (raf, debug handle, observer, HUD, player, layer, worker, renderer).
  }

  actions(): SceneAction[] {
    return this.listActions().map((a) => ({ ...a, group: a.group ?? PLAYBOX_GROUPS[a.id] }))
  }

  private listActions(): SceneAction[] {
    const p = this.player
    const ship = this.ship
    return [
      {
        id: 'board',
        label: p?.aboard ? 'Leave ship: spectator camera (B)' : 'Board ship (B)',
        run: () => (p?.aboard ? p.leave() : ship && p?.board(ship)),
      },
      { id: 'ship-a', label: 'Fly ship to planet-a (orbit)', run: () => this.flyShipTo('planet-a') },
      { id: 'ship-b', label: 'Fly ship to planet-b (orbit)', run: () => this.flyShipTo('planet-b') },
      {
        id: 'assist',
        label: `Orbit assist: ${ship?.assist === false ? 'off → turn on' : 'on → turn off'}`,
        run: () => ship && (ship.assist = !ship.assist),
      },
      { id: 'fly-a', label: 'Spectator: fly camera to planet-a', run: () => this.flyTo('planet-a') },
      { id: 'fly-b', label: 'Spectator: fly camera to planet-b', run: () => this.flyTo('planet-b') },
      { id: 'overview', label: 'Jump to overview', run: () => p?.teleport(OVERVIEW.pos, OVERVIEW.look) },
      {
        id: 'time',
        label: `World clock ×${this.timeScale === 1 ? 10 : 1} here (now ×${this.timeScale})`,
        run: () => (this.timeScale = this.timeScale === 1 ? 10 : 1),
      },
      { id: 'pause', label: this.paused ? 'Resume the world clock' : 'Pause the world clock (orbits, station time)', run: () => (this.paused = !this.paused) },
      {
        id: 'camera',
        label: `Camera: ${p?.controller.profile === 'level' ? 'switch to free' : 'switch to level'}`,
        run: () => p?.controller.setProfile(p.controller.profile === 'level' ? 'free' : 'level'),
      },
    ]
  }

  private flyShipTo(id: string): void {
    const layer = this.layer
    const player = this.player
    const ship = this.ship
    if (!layer || !player || !ship) return
    const target = layer.attractors().find((a) => a.id === id)
    if (!target) throw new Error(`no body "${id}"`)
    if (!player.aboard) player.board(ship)
    player.flyShipTo(target)
  }

  private flyTo(id: string, seconds = 4): void {
    const layer = this.layer
    const player = this.player
    if (!layer || !player) return
    player.leave()
    const body = layer.describe().bodies.find((b) => b.id === id)
    if (!body) throw new Error(`no body "${id}"`)
    const u = layer.params.unitsPerMetre
    const v = new Vector3()
    player.flyTo(
      {
        position: () => {
          const b = layer.describe().bodies.find((x) => x.id === id)!
          return v.set(b.positionM[0] * u, b.positionM[1] * u, b.positionM[2] * u)
        },
        standoff: body.radiusM * u * 3,
      },
      seconds,
    )
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    const renderer = this.renderer
    const layer = this.layer
    const player = this.player
    if (!renderer || !layer || !player) return
    const dtFrame = Math.min(0.25, (now - this.lastTime) / 1000)
    this.lastTime = now

    const t0 = performance.now()
    this.acc += dtFrame
    let steps = 0
    while (this.acc >= FIXED_DT && steps < MAX_STEPS_PER_FRAME) {
      // Bodies first, so a ship locked to a planet (and the camera riding it) uses this step's
      // planet position; the camera's detail tracker then reads last step's eye (one-step lag).
      // The Playbox's ×10 and pause are a dev pace on the world's clock, on top of Settings → Time (S5).
      if (!this.paused && !worldPause.paused) this.world?.clock.step(FIXED_DT * this.timeScale) // P (pause world) stops its clock too
      layer.tick(FIXED_DT)
      player.update(FIXED_DT)
      if (!player.aboard) this.ship?.update(FIXED_DT)
      this.acc -= FIXED_DT
      steps++
    }
    if (steps === MAX_STEPS_PER_FRAME) this.acc = 0
    // the base shot: the render camera where the gameplay eye is (C5)
    layer.camera.position.copy(player.camera.position)
    layer.camera.quaternion.copy(player.camera.quaternion)
    layer.camera.updateMatrixWorld()
    renderer.render(layer.scene, layer.camera)
    const work = performance.now() - t0

    const i = this.frameCount % FRAME_WINDOW
    this.frameMs[i] = dtFrame * 1000
    this.workMs[i] = work
    this.frameCount++

    if (now - this.lastHud >= HUD_EVERY_MS) {
      this.lastHud = now
      this.drawHud()
    }
  }

  private drawHud(): void {
    const layer = this.layer!
    const player = this.player!
    const s = this.stats()
    const r = this.info()
    const st = layer.streamerStats()
    const ship = this.ship!
    // Layer units → metres (S3c: 1 unit = 250 m); the HUD always speaks metres.
    const perUnit = 1 / layer.params.unitsPerMetre
    const m = (units: number) => fmtM(units * perUnit)
    const ms = (units: number) => fmtMs(units * perUnit)
    const pilot = player.shipPilotTarget
    const lines = [
      `Camera: ${player.controller.profile} (V)  ${player.aboard ? 'aboard ship (B leaves)' : 'spectator (B boards)'}  ${player.autopiloting ? 'autopilot' : ''}`,
      `scale 1 unit = ${perUnit} m   camera speed ${ms(player.speed)}   time ×${this.timeScale} here × ${this.world?.clock.scale ?? 1} Settings${this.paused ? ' paused' : ''}  t ${(this.world?.clock.t ?? 0).toFixed(0)} s`,
      `ship ${ship.mode}${pilot ? ` · autopilot → ${pilot.id}` : ''}   locked: ${ship.frame?.id ?? 'none (system frame)'}   assist ${ship.assist ? 'on' : 'OFF'}`,
      `ship speed ${ms(ship.speed)}  cap ${ms(ship.cap)}   altitude ${m(ship.altitude)} (${ship.nearest?.id ?? '-'}${ship.nearest ? ` r ${m(ship.nearest.radius)}` : ''})`,
      ship.frame
        ? `orbit r ${m(ship.rel.length())}  held ${Number.isFinite(ship.orbitRadius) ? m(ship.orbitRadius) : '-'}  circular ${ms(circularSpeed(ship.frame.mu, ship.rel.length()))}  g at r ${(ship.frame.mu / ship.rel.lengthSq() * perUnit).toFixed(2)} m/s²`
        : '',
      '',
      'body        dist       size  ahead  shown/target  ready      pending',
    ]
    for (const d of layer.planetDetail()) {
      const p = d.proximity
      const dist = p ? m(p.distance) : '—'
      const f = p ? p.fraction.toFixed(3) : '—'
      const a = p ? (Number.isFinite(p.aheadFraction) ? p.aheadFraction.toFixed(3) : 'inf') : '—'
      lines.push(
        `${d.id.padEnd(10)}  ${dist.padStart(8)}  ${f.padStart(5)}  ${a.padStart(5)}  ${`${d.shown}/${d.target}`.padEnd(12)}  ${d.ready.join(',').padEnd(10)} ${d.pending.join(',')}`,
      )
    }
    lines.push(
      '',
      `fps ${s.fps.toFixed(0)}  work avg ${s.avgWorkMs.toFixed(1)} max ${s.maxWorkMs.toFixed(1)} ms`,
      `tris ${r.triangles}  geos ${r.geometries}  meshes live ${st.live} pending ${st.pending} dropped ${st.dropped}`,
      `worker last ${this.service?.lastWorkerMs.toFixed(0) ?? 0} ms  assemble max ${st.assembleMs.max.toFixed(1)} ms`,
      player.aboard
        ? 'WASD thrust · Q/E down/up · Shift cap ×3 · drag look · B leave · Esc menu'
        : 'WASD fly · Q/E down/up · Shift ×10 · wheel speed · drag look · B board · Esc menu',
    )
    this.hud!.textContent = lines.join('\n')
  }

  private stats(): FrameStats {
    const n = Math.min(this.frameCount, FRAME_WINDOW)
    if (n === 0) return { frames: 0, avgFrameMs: 0, p95FrameMs: 0, maxFrameMs: 0, avgWorkMs: 0, maxWorkMs: 0, fps: 0 }
    const f = Array.from(this.frameMs.subarray(0, n)).sort((a, b) => a - b)
    const w = Array.from(this.workMs.subarray(0, n))
    const sum = f.reduce((a, b) => a + b, 0)
    return {
      frames: this.frameCount,
      avgFrameMs: sum / n,
      p95FrameMs: f[Math.min(n - 1, Math.floor(n * 0.95))],
      maxFrameMs: f[n - 1],
      avgWorkMs: w.reduce((a, b) => a + b, 0) / n,
      maxWorkMs: Math.max(...w),
      fps: 1000 / (sum / n),
    }
  }

  private info(): RenderInfo {
    const i = this.renderer?.info
    if (!i) return { calls: 0, triangles: 0, geometries: 0, textures: 0 }
    return {
      calls: i.render.calls,
      triangles: i.render.triangles,
      geometries: i.memory.geometries,
      textures: i.memory.textures,
    }
  }
}
