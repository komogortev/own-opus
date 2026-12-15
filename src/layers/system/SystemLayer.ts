/**
 * S1 system layer: star + planets on analytic orbits, toon shading, one scene in layer units.
 * Renderer-agnostic: the host owns the WebGLRenderer (with logarithmicDepthBuffer) and calls
 * `renderer.render(layer.scene, layer.camera)`.
 *
 * Planet detail is streamed: each tick feeds the camera (the player's eye) to a `ProximityTracker`,
 * whose band events drive a `DetailStreamer`. The tick path never builds a mesh above `low`; builds
 * go through the injected `PlanetBuildService` (a worker in the browser).
 */
import {
  AmbientLight,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineLoop,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PointLight,
  Points,
  PointsMaterial,
  Scene,
  SphereGeometry,
  type Material,
  type Object3D,
  Vector3,
} from 'three'
import type { PlanetDescriptor } from '../../prefabs'
import { SYSTEM_UNITS_PER_METRE, planetDescriptor, planetParams } from '@/universe/scale'
import { systemReach, type SystemReach } from '@/universe/reach'
import { UniverseFrames, planetSpinAngle, type StationSpec } from '@/universe/station'
import { STATION_SOFTENING_M, stationMu } from '@/universe/stationGravity'
import { stationDockingContract } from '@/universe/dockingContract'
import { makePose } from '@/universe/frames'
import type { UniverseTime } from '@/universe/time'
import { InlineBuildService, type PlanetBuildService } from '../../prefabs/planet/buildService'
import type { LodLevel } from './planetLod'
import { ProximityTracker, type BandEvent, type BodyProximity, type ProximityBody } from '../proximity'
import { DetailStreamer, PLANET_DETAIL_BANDS, type BodyDetail, type StreamerStats } from '../DetailStreamer'
import type { Layer, LayerDescription, LayerParams, LayerState, BodyDescription } from '../contract'
import { orbitPosition } from './orbit'
import { PLANETS, STAR, type PlanetStub, type StarStub } from './bodies'

export const SYSTEM_LAYER_PARAMS: LayerParams = {
  id: 'system',
  unitsPerMetre: SYSTEM_UNITS_PER_METRE, // 1 unit = 250 m (S3c)
  detailBudget: { sphereSegments: 32, maxInstances: 4000, shadowMapSize: 0 },
  retained: ['*'],
  impostors: 'none',
  enterAt: Infinity,
  exitAt: Infinity,
}

interface PlanetEntry {
  stub: PlanetStub
  /** L2 descriptor in layer units, from the same metre spec the surface layer builds (S3c). */
  desc: PlanetDescriptor
  /** Holds the active detail mesh; position and spin live here so a detail swap keeps them. */
  group: Group
  pos: [number, number, number]
  velocity: Vector3
  /** Proximity input for this planet; `position` aliases the group position. */
  body: ProximityBody
  /** A moon's planet (Q100): it orbits that entry, not the star, and is no attractor yet. */
  parent?: PlanetEntry
}

export interface SystemLayerOptions {
  star?: StarStub
  planets?: readonly PlanetStub[]
  params?: LayerParams
  aspect?: number
  /** Where mid/high meshes are built. Default: `InlineBuildService` (owned and disposed by the layer). */
  buildService?: PlanetBuildService
  /** Passed to the streamer; false = never evict (test control). */
  evict?: boolean
  /**
   * The universe clock (the session's world, `world/WorldRuntime.ts`): when given, the layer READS its time from it and
   * never advances it (the view on screen steps the clock); `timeScale` is then unused.
   */
  clock?: UniverseTime
  /** The station orbiting one of the planets: its frame joins the layer's tree (`frames`), so views place it from it. */
  station?: StationSpec
}

/**
 * A body a vessel can fly near: live position (aliases the scene object, updated every tick), size,
 * sphere of influence and gravitational parameter μ = G·M, all in layer units.
 */
export interface Attractor {
  id: string
  /** 'station': its own mass (`universe/stationGravity.ts`), kept out of `attractors()` (see `stationAttractor()`). */
  kind: 'star' | 'planet' | 'station'
  position: Vector3
  radius: number
  /** Surface clearance a vessel must keep (radius + tallest terrain). */
  surfaceRadius: number
  /** Undefined = no frame lock (the star, in this slice). */
  soiRadius?: number
  /** G·M; 0 = this body does not pull (the star, in this slice). */
  mu: number
  /** Velocity in layer units per REAL second (orbit motion × timeScale); zero for the star. */
  velocity: Vector3
}

/** One planet's proximity + detail state, for the HUD and debug handle. JSON-safe. */
export interface PlanetDetailReport extends BodyDetail {
  id: string
  proximity?: BodyProximity
}

export class SystemLayer implements Layer {
  readonly params: LayerParams
  readonly scene = new Scene()
  /** The render camera: what the layer is drawn from. */
  readonly camera: PerspectiveCamera
  /**
   * The gameplay eye proximity and streaming are measured from (PLAN S4 H4.5 / camera C5): the render camera unless a
   * host splits them (the Playbox: its player's camera), so a shot that moves the render camera does not move the eye.
   */
  eye: PerspectiveCamera
  /** The render reaches for this system (`universe/reach.ts`): the window pass's and the camera's far planes, the starfield shell. */
  readonly reach: SystemReach

  private active = false
  private simTime = 0
  /** The star (its radius keeps the Tern out, `STAR_KEEP_K`). */
  readonly star: StarStub
  private readonly planets: PlanetEntry[]
  private lastState: LayerState
  readonly tracker = new ProximityTracker(PLANET_DETAIL_BANDS)
  readonly streamer: DetailStreamer
  private readonly service: PlanetBuildService
  private readonly ownsService: boolean
  private bandListeners = new Set<(e: BandEvent) => void>()
  private readonly attractorList: Attractor[]
  private readonly clock?: UniverseTime
  /** The one frame tree (`universe/station.ts`): every body's pose at the layer's time comes from it. */
  readonly frames: UniverseFrames
  private readonly pose = makePose()
  /** Objects placed from the frame tree with the bodies (`ride`): the station's hull. */
  private readonly riders = new Map<Object3D, string>()
  /** The station's own pull (owner 2026-12-07), placed from the frame tree with the bodies; null without a station. */
  private readonly stationAtt: (Attractor & { softeningM: number }) | null = null

  constructor(opts: SystemLayerOptions = {}) {
    this.clock = opts.clock
    this.frames = new UniverseFrames(opts.planets ?? PLANETS, opts.station)
    this.ownsService = !opts.buildService
    this.service = opts.buildService ?? new InlineBuildService()
    this.streamer = new DetailStreamer(this.service, { evict: opts.evict })
    this.params = opts.params ?? SYSTEM_LAYER_PARAMS
    this.star = opts.star ?? STAR
    const u = this.params.unitsPerMetre
    const seg = this.params.detailBudget.sphereSegments

    // near/far span 9 orders of magnitude; only works with logarithmicDepthBuffer on the renderer.
    // from the station's planet: the window pass reaches the Sun, the orbit view the farthest planet (toy keeps its numbers)
    this.reach = systemReach(this.star, opts.planets ?? PLANETS, opts.station?.parent, u)
    this.camera = new PerspectiveCamera(60, opts.aspect ?? 16 / 9, 0.01, this.reach.systemFarU)
    this.eye = this.camera

    this.scene.background = new Color(0x05060a)
    this.scene.add(new AmbientLight(0xffffff, 0.08))
    const sun = new PointLight(0xfff2d8, 3, 0, 0) // decay 0: game scale, light reaches every orbit
    sun.name = 'sun-light'
    this.scene.add(sun)

    const starMesh = new Mesh(
      new SphereGeometry(this.star.radiusM * u, seg, seg / 2),
      new MeshBasicMaterial({ color: this.star.colour }),
    )
    starMesh.name = this.star.id
    this.scene.add(starMesh)

    const entry = (stub: PlanetStub, parent?: PlanetEntry): PlanetEntry => {
      // Same metre definition as the surface layer, converted to layer units (lengths and g × u).
      const params = planetParams(stub, u)
      const desc = planetDescriptor(stub, u)
      const group = new Group()
      group.name = stub.id
      this.scene.add(group)
      if (!parent) this.scene.add(this.makeOrbitLine(stub)) // a moon's path rides its planet: no line round the star
      this.streamer.add(stub.id, desc, stub.seed, params, group)
      const body: ProximityBody = { id: stub.id, position: group.position, radius: desc.radius, soiRadius: desc.soiRadius }
      return { stub, desc, group, pos: [0, 0, 0], velocity: new Vector3(), body, parent }
    }
    // Planets first, then their moons (placed after their planet every step).
    const planets = (opts.planets ?? PLANETS).map((stub) => entry(stub))
    this.planets = [...planets, ...planets.flatMap((p) => (p.stub.moon ? [entry(p.stub.moon, p)] : []))]
    this.tracker.on((e) => {
      this.streamer.handle(e)
      for (const fn of this.bandListeners) fn(e)
    })

    this.attractorList = [
      {
        id: this.star.id,
        kind: 'star',
        position: starMesh.position,
        radius: this.star.radiusM * u,
        surfaceRadius: this.star.radiusM * u,
        mu: 0,
        velocity: new Vector3(),
      },
      ...this.planets.filter((p) => !p.parent).map(
        (p): Attractor => ({
          id: p.stub.id,
          kind: 'planet',
          position: p.group.position,
          radius: p.desc.radius,
          surfaceRadius: p.desc.radius + p.desc.maxHeight,
          soiRadius: p.desc.soiRadius,
          mu: p.desc.G * p.desc.mass,
          velocity: p.velocity,
        }),
      ),
    ]

    if (opts.station) {
      // Owner 2026-12-07: "(a) Station pulls ships", "1 % of planet-a". No SOI: the planet keeps the frame lock.
      const reach = Math.hypot(...stationDockingContract(opts.station.id).ports[0]!.marker.position.filter((_, i) => i !== 1))
      this.stationAtt = {
        id: opts.station.id,
        kind: 'station',
        position: new Vector3(),
        radius: reach * u,
        surfaceRadius: reach * u,
        mu: stationMu(opts.station) * u * u * u,
        velocity: new Vector3(),
        softeningM: STATION_SOFTENING_M * u,
      }
    }

    this.scene.add(this.makeStarfield(Math.min(3000, this.params.detailBudget.maxInstances)))

    this.lastState = { simTime: 0, camera: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } }
    this.placeBodies()
  }

  enter(state: LayerState): void {
    const u = this.params.unitsPerMetre
    this.simTime = this.clock?.t ?? state.simTime
    const [x, y, z] = state.camera.position
    this.camera.position.set(x * u, y * u, z * u)
    this.camera.quaternion.fromArray(state.camera.quaternion)
    this.camera.updateMatrixWorld()
    this.placeBodies()
    this.tracker.resetMotion()
    this.updateDetail(0)
    this.active = true
  }

  /**
   * Orbit speed multiplier (0 = paused). Scales simTime only: the proximity signal still sees the
   * real `dt`, so closing speeds stay in units per real second.
   */
  timeScale = 1

  tick(dt: number): void {
    if (!this.active || !(dt > 0)) return
    this.simTime = this.clock ? this.clock.t : this.simTime + dt * this.timeScale
    for (const p of this.planets) p.velocity.copy(p.group.position)
    this.stationAtt?.velocity.copy(this.stationAtt.position)
    this.placeBodies()
    for (const p of this.planets) p.velocity.subVectors(p.group.position, p.velocity).divideScalar(dt)
    this.stationAtt?.velocity.subVectors(this.stationAtt.position, this.stationAtt.velocity).divideScalar(dt)
    this.updateDetail(dt)
  }

  /** Entered and not exited: ticks move the bodies. */
  get isActive(): boolean {
    return this.active
  }

  /** Star + planets with live positions (vessels read this every step). */
  attractors(): readonly Attractor[] {
    return this.attractorList
  }

  /**
   * The station as an attractor (owner 2026-12-07: "(a) Station pulls ships", mass 1 % of planet-a), live like the
   * bodies, or null without a station. Deliberately NOT in `attractors()`: every reader of that list (the ship's speed
   * cap and frame bands, the spectator's altitude speed, the calibration rigs) would change at once. Its pull is a
   * perturbation a vessel adds on top of its frame body's gravity, softened by `softeningM`: wiring it into a vessel
   * waits on Forge L77 (`docs/plans/station-docking-contract.md` §Waits on L77).
   */
  stationAttractor(): (Attractor & { softeningM: number }) | null {
    return this.stationAtt
  }

  /** A planet's L2 descriptor, in layer units (the S3c identity check reads it). */
  descriptor(id: string): PlanetDescriptor | undefined {
    return this.planets.find((p) => p.stub.id === id)?.desc
  }

  /** Drawn detail level per planet id (debug and tests). */
  planetLevels(): Record<string, LodLevel> {
    return Object.fromEntries(this.planets.map((p) => [p.stub.id, this.streamer.levelOf(p.stub.id)!]))
  }

  /** Proximity + detail per planet (HUD, debug handle). */
  planetDetail(): PlanetDetailReport[] {
    return this.planets.map((p) => ({
      id: p.stub.id,
      ...this.streamer.detail(p.stub.id)!,
      proximity: this.tracker.get(p.stub.id),
    }))
  }

  streamerStats(): StreamerStats {
    return this.streamer.stats()
  }

  /** Subscribe to proximity band changes (HUD, later S3/S4 consumers). */
  onBand(fn: (e: BandEvent) => void): () => void {
    this.bandListeners.add(fn)
    return () => this.bandListeners.delete(fn)
  }

  /** Call after moving the camera discontinuously, so the jump is not read as closing speed. */
  resetMotion(): void {
    this.tracker.resetMotion()
  }

  exit(): LayerState {
    if (this.active) {
      this.lastState = this.captureState()
      this.active = false
    }
    return this.lastState
  }

  describe(): LayerDescription {
    const u = this.params.unitsPerMetre
    const bodies: BodyDescription[] = [
      { id: this.star.id, kind: 'star', radiusM: this.star.radiusM, positionM: [0, 0, 0] },
      ...this.planets.map(
        (p): BodyDescription => ({
          id: p.stub.id,
          kind: 'planet',
          radiusM: p.stub.radiusM,
          positionM: [p.pos[0] / u, p.pos[1] / u, p.pos[2] / u],
        }),
      ),
    ]
    return { id: this.params.id, params: this.params, active: this.active, simTime: this.simTime, bodies }
  }

  dispose(): void {
    this.active = false
    this.bandListeners.clear()
    this.streamer.dispose()
    if (this.ownsService) this.service.dispose()
    this.scene.traverse((obj: Object3D) => {
      const o = obj as Partial<Mesh>
      o.geometry?.dispose()
      const m = o.material as Material | Material[] | undefined
      if (Array.isArray(m)) m.forEach((x) => x.dispose())
      else m?.dispose()
    })
    this.scene.clear()
  }

  /** Feeds the proximity signal; its band events drive the streamer (listener set in the constructor). */
  private updateDetail(dt: number): void {
    this.tracker.update(
      { position: this.eye.position, fovDeg: this.eye.fov },
      this.planets.map((p) => p.body),
      dt,
    )
  }

  private captureState(): LayerState {
    const u = this.params.unitsPerMetre
    const p = this.camera.position
    const q = this.camera.quaternion
    return {
      simTime: this.simTime,
      camera: { position: [p.x / u, p.y / u, p.z / u], quaternion: [q.x, q.y, q.z, q.w] },
    }
  }

  /**
   * Hands an object to the layer's frame tree (UNIVERSE-RUNTIME S5): every time the bodies are placed, it is placed at
   * the frame's pose (position and attitude), so each view that ticks the layer sees it where the tree puts it. The
   * returned function lets go of it.
   */
  ride(object: Object3D, frameId: string): () => void {
    if (!this.frames.frame(frameId)) throw new Error(`no frame "${frameId}"`)
    this.riders.set(object, frameId)
    this.placeRider(object, frameId)
    return () => void this.riders.delete(object)
  }

  private placeRider(o: Object3D, id: string): void {
    const pose = this.frames.pose(id, this.simTime, this.pose)
    o.position.copy(pose.position).multiplyScalar(this.params.unitsPerMetre)
    o.quaternion.copy(pose.quaternion)
  }

  private placeBodies(): void {
    const u = this.params.unitsPerMetre
    for (const [o, id] of this.riders) this.placeRider(o, id)
    if (this.stationAtt) this.stationAtt.position.copy(this.frames.pose(this.stationAtt.id, this.simTime, this.pose).position).multiplyScalar(u)
    for (const p of this.planets) {
      const at = this.frames.pose(p.stub.id, this.simTime, this.pose).position.multiplyScalar(u) // a moon via its planet
      p.pos[0] = at.x
      p.pos[1] = at.y
      p.pos[2] = at.z
      p.group.position.copy(at)
      p.group.rotation.y = planetSpinAngle(p.stub, this.simTime) // prograde (Q102)
    }
  }

  private makeOrbitLine(stub: PlanetStub): LineLoop {
    const u = this.params.unitsPerMetre
    const n = 256
    const pts = new Float32Array(n * 3)
    const p: [number, number, number] = [0, 0, 0]
    for (let i = 0; i < n; i++) {
      orbitPosition(stub.orbit, (stub.orbit.period * i) / n, p)
      pts.set([p[0] * u, p[1] * u, p[2] * u], i * 3)
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(pts, 3))
    const line = new LineLoop(geo, new LineBasicMaterial({ color: stub.colour, transparent: true, opacity: 0.35 }))
    line.name = `${stub.id}-orbit`
    line.userData.insideHidden = true // a chart line: drawn in space, not through the station's windows
    return line
  }

  /**
   * Deterministic background stars on a shell round the camera (one draw call). The shell moves to whichever camera
   * draws it (orbit view, window pass, Playbox), so the camera is always inside the sky whatever the system's size; drawn
   * first and with no depth, so every body covers it (2026-12-08: a fixed shell round the star left pseudo-real's home
   * orbit outside it).
   */
  private makeStarfield(count: number): Points {
    let s = 12345
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    const R = this.reach.shellU
    const pts = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const zc = rnd() * 2 - 1
      const th = rnd() * Math.PI * 2
      const r = Math.sqrt(1 - zc * zc)
      pts.set([R * r * Math.cos(th), R * zc, R * r * Math.sin(th)], i * 3)
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(pts, 3))
    const stars = new Points(geo, new PointsMaterial({ color: 0xffffff, size: 1.5, sizeAttenuation: false, depthTest: false, depthWrite: false }))
    stars.name = 'starfield'
    stars.frustumCulled = false
    stars.renderOrder = -1 // before the bodies: they draw over it
    stars.matrixAutoUpdate = false
    stars.matrixWorldAutoUpdate = false
    stars.onBeforeRender = (_r, _s, camera) => {
      // three computes modelView from matrixWorld after this hook: centre the shell on the camera drawing it
      stars.matrixWorld.makeTranslation(camera.matrixWorld.elements[12], camera.matrixWorld.elements[13], camera.matrixWorld.elements[14])
    }
    return stars
  }
}
