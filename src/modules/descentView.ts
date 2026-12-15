/**
 * PLAN S4 slice H4.3 (`docs/plans/s4-handover.md`): the Tern's descent from the station to the ground, in one mount.
 *
 * At the helm the station scene draws the world's system layer (the far planet), then the station and the Tern. This
 * adds the surface's tiles between the two: below `ENTER_AT_M` above the ground, once a drawn tile covers the ground
 * under the eye, the surface layer's scene is drawn from the same eye. Its tiles stream around her from `PRELOAD_AT_M`
 * down. No scene switch: the surface layer is the world's surface part, the one the surface scene walks.
 *
 * Frames: the station scene's camera is in station metres; the system's frame tree takes it to star-centred metres;
 * minus the planet's place and turned back by the planet's spin it is in the planet's body frame, where the surface
 * layer's tiles are. Her ship flies in the planet-centred inertial frame (H4.2): her place in the body frame is the
 * same turn. The ship's surface keep reads the ground under her (`Ship.ground`), so she can come down to it.
 *
 * Physics stays with the ship (H4.4 gives her a hull in the surface physics); the walker does not step.
 */
import { Quaternion, Vector3, type PerspectiveCamera, type WebGLRenderer } from 'three'
import { RAPIER } from '@/vendor/physics'
import { VesselGround } from '@/layers/surface/vesselGround'
import type { HullPoints } from '@/vehicles/vesselHull'
import { horizonDistance } from '@/universe/scale'
import type { BenchPilot } from '@/forge/pilot'
import type { Ship } from '@/vehicles/Ship'
import type { SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import { makePose } from '@/universe/frames'
import type { PlanetSpec } from '@/universe/scale'
import { planetSpinAngle, starDirectionInBody, type UniverseFrames } from '@/universe/station'
import { DropShadow } from './dropShadow'

/** Below this height above the ground the near pass may draw (the plan's `enterAt`) [proposal]. */
export const ENTER_AT_M = 1_000
/** Above this it stops drawing (hysteresis) [proposal]. */
export const EXIT_AT_M = 1_200
/** Below this the tiles stream around her, so they are ready when the near pass starts [proposal]. */
export const PRELOAD_AT_M = 3_000
/** The near pass starts once the drawn tile under the eye is no wider than this × the eye's height [proposal]. */
export const START_TILE_PER_HEIGHT = 2
/** Her surface keep above the ground under her, m, without a hull (H4.3) [proposal]. */
export const TERN_GROUND_CLEAR_M = 20
/** Below this keel height her ground tiles stream (H4.4), m [proposal]. */
export const GROUND_TILES_AT_M = 1_000

const Y = new Vector3(0, 1, 0)

export interface DescentFrame {
  /** Her height above the ground under her, m. */
  altitude: number
  /** The eye's height above the ground under it, m. */
  eyeAltitude: number
  /** A drawn tile covers the ground under the eye (any level: the built roots cover the whole sphere). */
  covered: boolean
  /** The drawn tile under the eye is fine enough for its height (`START_TILE_PER_HEIGHT`): the near pass may start. */
  settled: boolean
  /** The near pass draws this frame. */
  near: boolean
}

export class DescentView {
  /** The near pass is drawing (with hysteresis). */
  near = false
  /** The last frame's figures (tests, the debug handle). */
  readonly last: DescentFrame = { altitude: Infinity, eyeAltitude: Infinity, covered: false, settled: false, near: false }
  private readonly sp = makePose()
  private readonly pp = makePose()
  private readonly spinQ = new Quaternion()
  private readonly v = new Vector3()

  /** H4.4: her ground's colliders and her hull's shape, when a hull was given. */
  readonly ground?: VesselGround
  private readonly hullShape?: RAPIER.Shape
  private hullPts?: Float32Array
  /** H4.4 cue 2: her drop shadow along the local vertical, drawn in the near pass. */
  readonly shadow?: DropShadow
  /** Which way the shadow drops: the local vertical (shipped) or the sun's (the known positive: it misses the point under her). */
  shadowAlong: 'vertical' | 'sun' = 'vertical'
  private readonly shadowQ = new Quaternion()
  private readonly shadowDown = new Vector3()
  /** H4.5: where the tiles stream, when not around her (him, stepped out; planet-body metres). */
  focus?: () => Vector3
  /** H4.5: his surface body drawn in the near pass (stepped out); left out at the helm. */
  showFigure = false

  constructor(
    readonly surface: SurfaceLayer,
    private readonly pilot: BenchPilot,
    private readonly frames: UniverseFrames,
    private readonly stationId: string,
    private readonly planet: PlanetSpec,
    private readonly now: () => number,
    hull?: HullPoints,
  ) {
    const desc = surface.desc
    const dir = new Vector3()
    this.hook = {
      // the ground under her: her place in the planet's body frame, its terrain radius there
      radiusUnder: (rel) => desc.surfaceRadiusAt(this.toBody(dir.copy(rel)).normalize()),
      clear: TERN_GROUND_CLEAR_M,
      // the spin's ω × r: the planet turns about its +Y (`planetSpinAngle`)
      velocity: (rel, out) => out.set(0, this.spinRate(), 0).cross(rel),
      spinRate: () => this.spinRate(),
    }
    this.attach()
    if (!hull) return
    const shape = RAPIER.ColliderDesc.convexHull(hull.points)?.shape
    if (!shape) throw new Error('descent view: no convex hull from the hull points')
    this.hullShape = shape
    this.hullPts = hull.points
    this.shadow = new DropShadow(hull.points)
    this.shadow.group.visible = false
    surface.scene.add(this.shadow.group)
    this.ground = new VesselGround(surface.terrain, surface.physics, hull.radius * 1.25 + 50)
    const g = this.hook
    // her keel: her hull's lowest point along the up (the cap reads her keel's height; the keep holds it); every hull
    // vertex, not the box (a tilted box's corner sits far below her hull, review of H4.4): the up in her own axes
    g.keel = (rel, q) => {
      const up = dir.copy(rel).normalize().applyQuaternion(this.qInv.copy(q).invert())
      const pts = this.hullPts!
      let low = Infinity
      for (let i = 0; i < pts.length; i += 3) low = Math.min(low, pts[i] * up.x + pts[i + 1] * up.y + pts[i + 2] * up.z)
      return -low // may be negative: upright, her origin sits below her hull
    }
    // her hull's deepest vertex inside the ground, each vertex against the terrain under it (stuck in the ground,
    // owner 2026-12-14: her keel against the ground under her centre misses a hull buried on one side)
    const hp = new Vector3()
    g.depth = (rel, q) => {
      const pts = this.hullPts!
      let deep = -Infinity
      for (let i = 0; i < pts.length; i += 3) {
        hp.set(pts[i], pts[i + 1], pts[i + 2]).applyQuaternion(q).add(rel)
        deep = Math.max(deep, g.radiusUnder(hp) - hp.length())
      }
      return deep
    }
    g.clear = 0
    g.contact = (from, to, q, dt) => this.contact(from, to, q, dt)
  }

  private readonly qInv = new Quaternion()
  private readonly cFrom = new Vector3()
  private readonly cTo = new Vector3()
  private readonly cQ = new Quaternion()

  /** The hull swept over this step's move in the planet's body frame (the step ran over [now − dt, now]). */
  private contact(from: Vector3, to: Vector3, q: Quaternion, dt: number): Vector3 | null {
    const g = this.ground
    // only near the ground: from orbit the sweep would rebase the physics origin every few frames (review of H4.4)
    if (!g || !this.hullShape || this.pilot.ship.altitude > GROUND_TILES_AT_M) return null
    const t = this.now()
    const p = this.surface.physics
    // `from` is her place at t − dt; the body frame turned by ω·dt since
    this.cFrom.copy(from).applyAxisAngle(Y, -planetSpinAngle(this.planet, t - dt))
    this.cTo.copy(to).applyAxisAngle(Y, -planetSpinAngle(this.planet, t))
    this.cQ.copy(q).premultiply(this.spinQ.setFromAxisAngle(Y, -planetSpinAngle(this.planet, t)))
    // the origin's one owner (PLAN shared-frame A1): on her (`vessel`), or on him when he is out (`ashore` outranks her;
    // her sweep then runs where it is: float32 holds her to < 1 mm within 10 km). Before A1 the two rebased on her and on
    // him in turn every step once he was 256 m from her (review of H4.5; mended then by a gate on `focus`)
    this.swept = true
    p.settleOrigin()
    const hit = p.sweep(this.hullShape, this.cQ, this.cFrom, this.cTo)
    if (!hit) return null
    // her place at contact on the sweep's own (body-frame) path, back in the inertial frame at t (review of H4.4)
    return this.cFrom.lerp(this.cTo, hit.toi).applyAxisAngle(Y, planetSpinAngle(this.planet, t))
  }

  /** The planet's spin rate about +Y, rad/s (`planetSpinAngle` is linear in time). */
  spinRate(): number {
    const t = this.now()
    return planetSpinAngle(this.planet, t + 1) - planetSpinAngle(this.planet, t)
  }

  /** A planet-centred inertial vector into the planet's turning body frame, in place, at the clock's time. */
  toBody(v: Vector3, q?: Quaternion): Vector3 {
    this.spinQ.setFromAxisAngle(Y, -planetSpinAngle(this.planet, this.now()))
    if (q) q.premultiply(this.spinQ)
    return v.applyQuaternion(this.spinQ)
  }

  /**
   * H4.6: her ground for the ship (`Ship.ground`): this planet's. Attached on construction; with more than one planet
   * the helm attaches the one she is locked to and detaches it between planets.
   */
  readonly hook: NonNullable<Ship['ground']>

  /** The planet this view draws. */
  get planetId(): string {
    return this.planet.id
  }

  attach(): void {
    this.pilot.ship.ground = this.hook
    this.releaseOrigin ??= this.surface.physics?.claimOrigin('vessel', () => (this.swept ? this.cTo : null))
  }

  detach(): void {
    if (this.pilot.ship.ground === this.hook) this.pilot.ship.ground = null
    this.releaseOrigin?.()
    this.releaseOrigin = undefined
    this.swept = false
  }

  /** PLAN shared-frame A1: her claim on the surface physics' origin (her place at the last sweep), while attached. */
  private releaseOrigin: (() => void) | undefined
  private swept = false

  /**
   * H4.6: her place relative to this planet's centre (planet-centred inertial metres), into `out`: the ship's own when
   * she is locked to it (planet-centred flight, or the star's frame locked here), else her world place less the planet's.
   */
  herRel(out: Vector3): Vector3 {
    const ship = this.pilot.ship
    if (ship.frame?.id === this.planet.id) return out.copy(ship.rel)
    return out.copy(ship.worldPosition).sub(this.frames.pose(this.planet.id, this.now(), this.pp).position)
  }

  /** Her pose in the planet's body frame now (H4.5: her decks there, landed). */
  herPose(position: Vector3, quaternion: Quaternion): void {
    this.herRel(position)
    quaternion.copy(this.pilot.ship.object.quaternion)
    this.toBody(position, quaternion)
  }

  /**
   * H4.5: a planet-body point into station metres, in place: `placeEye`'s inverse (a camera mount made on the surface,
   * held by the station's rig). `direction`: rotate only (an up).
   */
  bodyToStation(v: Vector3, direction = false): Vector3 {
    const t = this.now()
    this.frames.pose(this.stationId, t, this.sp)
    this.frames.pose(this.planet.id, t, this.pp)
    v.applyQuaternion(this.spinQ.setFromAxisAngle(Y, planetSpinAngle(this.planet, t)))
    if (!direction) v.add(this.pp.position).sub(this.sp.position)
    return v.applyQuaternion(this.qInv.copy(this.sp.quaternion).invert())
  }

  /** H4.5: a planet-body orientation into station axes, in place (his body drawn in the station's close pass). */
  bodyToStationQ(q: Quaternion): Quaternion {
    const t = this.now()
    this.frames.pose(this.stationId, t, this.sp)
    q.premultiply(this.spinQ.setFromAxisAngle(Y, planetSpinAngle(this.planet, t)))
    return q.premultiply(this.qInv.copy(this.sp.quaternion).invert())
  }

  /** The station scene's camera (station metres) as the surface camera (planet-body metres). */
  placeEye(stationCamera: PerspectiveCamera, out: PerspectiveCamera = this.surface.camera): PerspectiveCamera {
    const t = this.now()
    this.frames.pose(this.stationId, t, this.sp)
    this.frames.pose(this.planet.id, t, this.pp)
    out.position.copy(stationCamera.position).applyQuaternion(this.sp.quaternion).add(this.sp.position).sub(this.pp.position)
    out.quaternion.copy(stationCamera.quaternion).premultiply(this.sp.quaternion)
    this.toBody(out.position, out.quaternion)
    out.up.copy(stationCamera.up).applyQuaternion(this.sp.quaternion)
    this.toBody(out.up)
    if (out.fov !== stationCamera.fov || out.aspect !== stationCamera.aspect) {
      out.fov = stationCamera.fov
      out.aspect = stationCamera.aspect
      out.updateProjectionMatrix()
    }
    out.updateMatrixWorld()
    return out
  }

  /** Once per rendered frame, after the station's camera is placed: stream, decide, report. */
  update(stationCamera: PerspectiveCamera): DescentFrame {
    const desc = this.surface.desc
    const her = this.toBody(this.herRel(this.v))
    const altitude = her.length() - desc.surfaceRadiusAt(this.v.clone().normalize())
    const eye = this.placeEye(stationCamera).position
    const eyeDir = eye.clone().normalize()
    const groundR = desc.surfaceRadiusAt(eyeDir)
    const eyeAltitude = eye.length() - groundR
    if (altitude < PRELOAD_AT_M || this.near) this.surface.viewFrom(this.focus?.() ?? her)
    // her ground's colliders, around the ground point under her (H4.4)
    if (this.ground && this.pilot.ship.altitude < GROUND_TILES_AT_M) this.ground.update(this.v.clone().normalize().multiplyScalar(desc.surfaceRadiusAt(this.v.clone().normalize())))
    const ground = eyeDir.multiplyScalar(groundR)
    const covered = this.surface.terrain.covers(ground)
    // a cube-face tile at level L spans about (π/2)·R / 2^L
    const level = this.surface.terrain.levelAt(ground)
    const settled = level >= 0 && ((Math.PI / 2) * desc.radius) / 2 ** level <= START_TILE_PER_HEIGHT * Math.max(eyeAltitude, 1)
    // starts on settled detail; once on it stays on below the exit height (coarser tiles still cover, no holes)
    this.near = covered && (this.near ? altitude < EXIT_AT_M : settled && altitude < ENTER_AT_M)
    // her drop shadow, while the near pass draws the ground it lies on
    const sh = this.shadow
    if (sh) {
      sh.group.visible = this.near
      if (this.near) {
        const q = this.shadowQ.copy(this.pilot.ship.object.quaternion)
        this.toBody(this.herRel(this.v), q)
        const down = this.shadowAlong === 'sun' ? starDirectionInBody(this.frames, this.planet, this.now(), this.shadowDown).negate() : this.shadowDown.copy(this.v).normalize().negate()
        sh.update(this.v, q, down, (d) => desc.surfaceRadiusAt(d))
      }
    }
    Object.assign(this.last, { altitude, eyeAltitude, covered, settled, near: this.near })
    return this.last
  }

  /**
   * The near pass: the surface's tiles from the same eye, over the system pass (its sky and his body left out). The
   * camera reaches the horizon (the surface scene's own far plane is 5 km) and takes the eye's zoom and view offset
   * (focus); all of it is put back after, since the surface scene owns this camera.
   */
  render(renderer: WebGLRenderer, eye?: PerspectiveCamera): void {
    if (!this.near) return
    const c = this.surface.camera
    const keep = { near: c.near, far: c.far, zoom: c.zoom }
    const height = Math.max(1, c.position.length() - this.surface.desc.radius)
    c.far = Math.max(keep.far, 1.1 * (horizonDistance(this.surface.desc.radius, height) + horizonDistance(this.surface.desc.radius, this.relief())))
    c.near = (keep.near * c.far) / keep.far
    c.zoom = eye?.zoom ?? 1
    if (eye?.view) c.setViewOffset(eye.view.fullWidth, eye.view.fullHeight, eye.view.offsetX, eye.view.offsetY, eye.view.width, eye.view.height)
    c.updateProjectionMatrix()
    const scene = this.surface.scene
    const background = scene.background
    const figure = this.surface.figure?.group
    const figureShown = figure?.visible ?? false
    scene.background = null
    if (figure) figure.visible = this.showFigure
    renderer.clearDepth()
    renderer.render(scene, this.surface.camera)
    scene.background = background
    if (figure) figure.visible = figureShown
    c.near = keep.near
    c.far = keep.far
    c.zoom = keep.zoom
    if (c.view) c.clearViewOffset()
    c.updateProjectionMatrix()
  }

  /** The planet's tallest ground above sea level, m (peaks beyond the horizon still show). */
  private relief(): number {
    return Math.max(1, this.surface.desc.maxHeight)
  }

  dispose(): void {
    this.detach()
    this.ground?.dispose()
    this.shadow?.dispose()
  }
}
