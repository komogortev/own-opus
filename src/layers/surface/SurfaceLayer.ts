/**
 * S3b surface layer (standalone; S4 adds the handover). One generator planet, planet-centred frame,
 * 1 unit = 1 m. Owns: terrain tiles (`SurfaceTerrain`), the Rapier world (`SurfacePhysics`), the
 * walker (`SphereWalker`), dropped balls, and a third-person camera.
 *
 * Camera: THIRD-PERSON chase (chosen so the radial alignment of the body and the dropped balls are
 * visible). It sits behind and above the body in the body's frame (up = radial), smoothed; drag
 * orbits it (yaw turns the body's heading, pitch tilts the view).
 *
 * Layer contract notes (S4 will revisit): `LayerState.camera.position` is read as the BODY position
 * in planet-centred metres (there is no star frame here yet); `enter` places the body on the surface
 * under that direction.
 */
import { FEEL } from '@/universe/feel'
import {
  AmbientLight,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshToonMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Vector3,
  type Object3D,
  type Texture,
} from 'three'
import type { Layer, LayerDescription, LayerParams, LayerState } from '@/layers/contract'
import { generatePlanet } from '@/prefabs/planet/generatePlanet'
import type { PlanetDescriptor, PlanetParams } from '@/prefabs/planet/types'
import type { QuadtreeParams } from '@/prefabs/planet/tiles/quadtree'
import type { TileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { SurfacePhysics, type SurfacePhysicsOptions } from './SurfacePhysics'
import { SurfaceTerrain } from './SurfaceTerrain'
import { SphereWalker, type WalkInput } from './SphereWalker'
import { SurfacePawn, makePawnMount } from './SurfacePawn'
import { SURFACE_SPEC } from './testPlanet'
import { horizonDistance, surfaceParams, surfaceTree, type PlanetSpec } from '@/universe/scale'
import { createToonGradient } from './tileMaterial'
import type { UniverseTime } from '@/universe/time'

export interface SurfaceLayerOptions {
  service: TileBuildService
  /** The planet, from the one scale source (default planet-a). Built at unitsPerMetre 1. */
  spec?: PlanetSpec
  /** Fixture override (mechanism tests): seed + params + tree instead of a spec. */
  seed?: number | string
  params?: PlanetParams
  tree?: QuadtreeParams
  /** Haze on (default). Off = the known positive for the horizon check. */
  haze?: boolean
  physics?: SurfacePhysicsOptions
  colliderRadius?: number
  maxBalls?: number
  /** Trimesh colliders for tiles near the body. Default true; false = known positive (sea ball only). */
  terrainColliders?: boolean
  /**
   * His body, made with the layer's toon ramp and the walker's capsule-centre-to-feet offset (the scene passes the
   * subject's figure, `characters/figure.ts` `subjectFigure`; a layer may not import actors). None = no body drawn.
   */
  body?: (gradient: Texture, footOffset: number) => SurfaceBody
  /** The world's clock (UNIVERSE-RUNTIME S4): `simTime` reads it, and whoever shows the layer steps it. None = own time. */
  clock?: UniverseTime
  /**
   * Unit direction to the star in the planet's own frame at universe time t (`starDirectionInBody`). None = the fixed
   * sun of the fixtures, toward (400, 600, 300).
   */
  sun?: (t: number, out: Vector3) => Vector3
}

/** What the layer needs of a body: placed at the walker's capsule centre each frame, fed its pace. */
export interface SurfaceBody {
  readonly group: Object3D
  update(w: { velocity: { x: number; z: number }; distanceWalked: number }): void
  dispose(): void
}

const BALL_RADIUS = 0.3
const SUN_INTENSITY = 2.2
/** The light's place along the sun direction, m from the planet's centre (its target stays at the centre). */
const SUN_DISTANCE = 1000
const SKY = 0x8ec5ff

/**
 * Haze (S3c): the curvature of a 2 km planet drops the ground 2.5 m per 100 m, so the sphere's edge
 * would show ~80–150 m away. Linear fog in the sky colour, keyed to the horizon distance from the
 * camera's height above sea level, fades the terrain out before that edge reads as an edge.
 * fog.far = farK · horizon, fog.near = nearK · fog.far. Tuned by eye in the browser (S3c): farK 1.3
 * left a crisp ground edge against the sky; 0.85 / 0.15 fades the far ground into the sky colour.
 */
export interface HazeParams {
  nearK: number
  farK: number
  /** Floor for the far distance, m (a camera at sea level still sees something). */
  minFar: number
}

export const HAZE: HazeParams = { nearK: 0.15, farK: 0.85, minFar: 60 }

export interface HazeState {
  /** Camera height above sea level, m. */
  cameraHeight: number
  /** √(2R·h + h²) at that height, m. */
  horizon: number
  near: number
  far: number
}

export class SurfaceLayer implements Layer {
  readonly params: LayerParams
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(65, 1, 0.1, 5000)
  readonly desc: PlanetDescriptor
  readonly terrain: SurfaceTerrain
  readonly physics: SurfacePhysics
  readonly walker: SphereWalker
  input: WalkInput = { forward: 0, right: 0, jump: false }
  /** His chase camera as a slot holder (PLAN S4 H4.5 / camera C5): the surface scene's, and the station's rig's when he steps out of the Tern. */
  readonly pawn: SurfacePawn
  /** Camera orbit around the body: yaw offset is applied to the heading, pitch in radians (the pawn's). */
  get cameraPitch(): number {
    return this.pawn.pitch
  }
  set cameraPitch(v: number) {
    this.pawn.pitch = v
  }
  /** Chase distance behind the body, m (calibration: ≈ 4 m to the look-at point; the pawn's). */
  get cameraDistance(): number {
    return this.pawn.distance
  }
  set cameraDistance(v: number) {
    this.pawn.distance = v
  }
  simTime = 0
  /** Fixed steps the body was held waiting for full-detail ground under it (streaming lag). */
  heldSteps = 0
  /** Physics step time of the last tick, ms (walker + world). */
  stepMs = 0
  /** Floating origin on (default). Off before the first tick pins Rapier's origin at the planet's centre (the H4.1 known positive); off later leaves it where it last moved. */
  floatingOrigin = true
  /** The walker's origin claim (PLAN shared-frame A1), made on the first step with the floating origin on. */
  private releaseWalkerOrigin: (() => void) | undefined
  private readonly walkerOrigin = () => this.walker.position

  private active = false
  /** His body (the scene's `body` option), if any. */
  readonly figure?: SurfaceBody
  private readonly ballMeshes = new Map<number, Mesh>()
  private readonly ballGeometry = new SphereGeometry(BALL_RADIUS, 16, 12)
  private readonly ballMaterial: MeshToonMaterial
  private readonly gradient = createToonGradient()
  private readonly figureWalk = { velocity: { x: 0, z: 0 }, distanceWalked: 0 }
  private readonly sun: DirectionalLight
  private readonly clock?: UniverseTime
  private readonly sunAt?: (t: number, out: Vector3) => Vector3
  /** Unit direction to the star in the planet's frame, as last lit (tests, HUD). */
  readonly sunDirection = new Vector3(400, 600, 300).normalize()
  private readonly maxBalls: number
  private readonly mount = makePawnMount()
  private disposed = false
  private readonly terrainColliders: boolean
  /** The spec the planet was built from (undefined for a fixture). */
  readonly spec?: PlanetSpec
  readonly fog?: Fog
  hazeParams: HazeParams = { ...HAZE }
  /** Last haze distances (HUD, tests). */
  readonly haze: HazeState = { cameraHeight: 0, horizon: 0, near: 0, far: 0 }

  private constructor(
    physics: SurfacePhysics,
    desc: PlanetDescriptor,
    opts: SurfaceLayerOptions,
    seed: number | string,
    params: PlanetParams,
    tree: QuadtreeParams,
    spec?: PlanetSpec,
  ) {
    this.desc = desc
    this.spec = spec
    this.physics = physics
    this.maxBalls = opts.maxBalls ?? 24
    this.clock = opts.clock
    this.sunAt = opts.sun
    this.terrainColliders = opts.terrainColliders !== false
    this.params = {
      id: `surface:${desc.seed}`,
      unitsPerMetre: 1,
      detailBudget: { sphereSegments: 16, maxInstances: this.maxBalls, shadowMapSize: 0 },
      retained: [`planet:${desc.seed}`],
      impostors: 'none',
      enterAt: desc.radius + desc.maxHeight * 4,
      exitAt: desc.soiRadius,
    }
    this.terrain = new SurfaceTerrain({
      seed,
      params,
      desc,
      tree,
      service: opts.service,
      physics: opts.terrainColliders === false ? undefined : physics,
      colliderRadius: opts.colliderRadius,
    })
    this.scene.add(this.terrain.group)
    this.walker = new SphereWalker(physics, desc)
    this.walker.stopOnRelease = true // his body reads only his input (owner 2026-12-05), as in the station (`CharacterPawn`)
    this.pawn = new SurfacePawn(this.walker, desc, () => this.groundReady)

    this.scene.background = new Color(SKY)
    if (opts.haze !== false && !spec?.airless) {
      this.fog = new Fog(SKY, 1, 1000)
      this.scene.fog = this.fog
    }
    this.scene.add(new HemisphereLight(0xdbeeff, 0x3a3020, 0.6))
    this.scene.add(new AmbientLight(0xffffff, 0.15))
    this.sun = new DirectionalLight(0xffffff, SUN_INTENSITY)
    this.scene.add(this.sun, this.sun.target)

    this.ballMaterial = new MeshToonMaterial({ color: 0xe11d48, gradientMap: this.gradient })
    // R3 fix 7: the scene's body (the subject's figure, as on the station); the layer's own orange capsule is gone.
    this.figure = opts.body?.(this.gradient, this.walker.footOffset)
    if (this.figure) this.scene.add(this.figure.group)
  }

  static async create(opts: SurfaceLayerOptions): Promise<SurfaceLayer> {
    // A fixture (seed + params) or a spec from the scale source; never a mix.
    const fixture = opts.params !== undefined
    if (fixture && (opts.seed === undefined || opts.tree === undefined)) throw new Error('a fixture needs seed, params and tree')
    const spec = fixture ? undefined : (opts.spec ?? SURFACE_SPEC)
    const seed = spec ? spec.seed : opts.seed!
    const params = spec ? surfaceParams(spec) : opts.params!
    const tree = spec ? (opts.tree ?? surfaceTree(spec)) : opts.tree!
    const desc = generatePlanet(seed, params)
    const physics = await SurfacePhysics.create(desc, opts.physics)
    return new SurfaceLayer(physics, desc, opts, seed, params, tree, spec)
  }

  enter(state: LayerState): void {
    this.simTime = this.clock ? this.clock.t : state.simTime
    const [x, y, z] = state.camera.position
    const dir = Math.hypot(x, y, z) > 0 ? { x, y, z } : { x: 0.3, y: 0.9, z: 0.2 }
    this.walker.placeAt(dir, { x: 1, y: 0, z: 0 })
    this.terrain.update(this.walker.position)
    this.active = true
    this.pawn.snapCamera()
    this.syncVisuals(0)
  }

  /**
   * True once the tiles under the body are at full detail with colliders; the body is held (no
   * walking, no falling) until then, at start and whenever streaming lags behind it (S3c).
   */
  get groundReady(): boolean {
    return !this.terrainColliders || this.terrain.groundSettled
  }

  tick(dt: number): void {
    if (!this.active || dt <= 0) return
    const t0 = performance.now()
    this.simTime = this.clock ? this.clock.t : this.simTime + dt
    // Floating origin (PLAN S4 H4.1): keep Rapier's frame within `REBASE_M` of him, so its float32 holds him to µm, not
    // to the planet-centred spacing (7.8 mm at pseudo-real Earth). Off = the known positive (the origin pinned at the centre).
    // PLAN shared-frame A1: through the one owner, the walker's claim ranking last (him ashore and her hull rank above)
    if (this.floatingOrigin) {
      this.releaseWalkerOrigin ??= this.physics.claimOrigin('walker', this.walkerOrigin)
      this.physics.settleOrigin()
    } else if (this.releaseWalkerOrigin) (this.releaseWalkerOrigin(), (this.releaseWalkerOrigin = undefined))
    // Hold the body until full-detail ground exists under it, so it never lands on a coarse tile and
    // then gets embedded when the fine collider replaces it (S3c browser defect, 1,391 steps).
    if (this.groundReady) this.walker.step(dt, this.input)
    else this.heldSteps++
    this.input.jump = false
    this.physics.step(dt)
    this.stepMs = performance.now() - t0
  }

  /** Once per rendered frame: terrain selection around the body, then visuals and camera. */
  frame(dtFrame: number): void {
    if (!this.active) return
    this.terrain.update(this.walker.position)
    this.syncVisuals(dtFrame)
  }

  /**
   * PLAN S4 H4.3: drawn from a vessel's eye, not his. The tiles stream around `focus` (planet-body metres, the vessel);
   * the sun and the haze follow `this.camera`, which the caller has placed in the body frame. His body, the balls and
   * the walker are left as they are (the walker does not step).
   */
  viewFrom(focus: { x: number; y: number; z: number }): void {
    this.terrain.update(focus)
    if (this.sunAt) {
      this.sunAt(this.clock ? this.clock.t : this.simTime, this.sunDirection)
      const up = this.camera.position.clone().normalize()
      this.sun.intensity = SUN_INTENSITY * Math.min(1, Math.max(0, (this.sunDirection.dot(up) + 0.05) / 0.15))
    }
    this.sun.position.copy(this.sunDirection).multiplyScalar(SUN_DISTANCE)
    this.updateHaze()
  }

  exit(): LayerState {
    this.active = false
    const p = this.walker.position
    return {
      simTime: this.simTime,
      camera: { position: [p.x, p.y, p.z], quaternion: this.camera.quaternion.toArray() as [number, number, number, number] },
      focusId: `planet:${this.desc.seed}`,
    }
  }

  describe(): LayerDescription {
    const balls = this.physics.ballIds().map((id) => {
      const b = this.physics.ball(id)!
      return { id: `ball:${id}`, kind: 'debris' as const, radiusM: BALL_RADIUS, positionM: b.position }
    })
    return {
      id: this.params.id,
      params: this.params,
      active: this.active,
      simTime: this.simTime,
      bodies: [{ id: `planet:${this.desc.seed}`, kind: 'planet', radiusM: this.desc.radius, positionM: [0, 0, 0] }, ...balls],
    }
  }

  /** Drops a ball `ahead` m in front of the body and `height` m above its head. Returns the id. */
  dropBall(ahead = 2, height = 3): number {
    const w = this.walker
    const at = w.position.clone().addScaledVector(w.heading, ahead).addScaledVector(w.up, height)
    return this.dropBallAt(at)
  }

  dropBallAt(at: { x: number; y: number; z: number }): number {
    const ids = this.physics.ballIds()
    if (ids.length >= this.maxBalls) this.removeBall(ids[0])
    const id = this.physics.dropBall(at, BALL_RADIUS)
    const m = new Mesh(this.ballGeometry, this.ballMaterial)
    this.ballMeshes.set(id, m)
    this.scene.add(m)
    return id
  }

  removeBall(id: number): void {
    this.physics.removeBall(id)
    this.ballMeshes.get(id)?.removeFromParent()
    this.ballMeshes.delete(id)
  }

  /** His body at the walker, with its pace (each frame; PLAN S4 H4.5: also from the station's near pass, stepped out). */
  syncFigure(): void {
    const w = this.walker
    if (!this.figure) return
    this.figure.group.position.copy(w.position)
    this.figure.group.quaternion.copy(w.orientation)
    // On a sphere the world x/z of the velocity is not his pace: hand the figure the tangential speed.
    this.figureWalk.velocity.x = w.velocity.length()
    this.figureWalk.distanceWalked = w.distanceWalked
    this.figure.update(this.figureWalk)
  }

  private syncVisuals(dtFrame: number): void {
    const w = this.walker
    this.syncFigure()
    for (const [id, m] of this.ballMeshes) {
      const b = this.physics.ball(id)
      if (b) m.position.set(b.position[0], b.position[1], b.position[2])
    }
    // Sun: toward the star at the clock (S4), in the planet's frame; it sets below his horizon on the night side.
    if (this.sunAt) {
      this.sunAt(this.clock ? this.clock.t : this.simTime, this.sunDirection)
      const elevation = this.sunDirection.dot(w.up)
      this.sun.intensity = SUN_INTENSITY * Math.min(1, Math.max(0, (elevation + 0.05) / 0.15))
    }
    this.sun.position.copy(this.sunDirection).multiplyScalar(SUN_DISTANCE)

    // Chase camera in the body frame (the pawn's mount).
    const m = this.pawn.cameraMount(this.mount, dtFrame)
    this.camera.position.copy(m.position)
    this.camera.up.copy(m.up)
    this.camera.lookAt(m.target)
    this.updateHaze()
  }

  private updateHaze(): void {
    const h = this.haze
    h.cameraHeight = this.camera.position.length() - this.desc.radius
    h.horizon = horizonDistance(this.desc.radius, h.cameraHeight)
    const p = this.hazeParams
    h.far = Math.max(p.minFar, p.farK * h.horizon)
    h.near = p.nearK * h.far
    if (this.fog) {
      this.fog.near = h.near
      this.fog.far = h.far
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.active = false
    for (const id of [...this.ballMeshes.keys()]) this.removeBall(id)
    this.walker.dispose()
    this.terrain.dispose()
    this.physics.dispose()
    this.figure?.dispose()
    this.ballGeometry.dispose()
    this.ballMaterial.dispose()
    this.gradient.dispose()
    this.scene.clear()
  }
}
