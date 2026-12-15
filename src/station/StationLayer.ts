/**
 * Station-a, sector 1, as a scene: the interior in station-local metres (Rapier world, character
 * pawn, camera rig with one slot) plus a LIVE BACKDROP of the system seen through the windows.
 *
 * Through the windows (UNIVERSE-RUNTIME S3, 2026-12-05): the world's OWN system layer (`system`, the session's
 * `world/parts.ts` part, the one the orbit view flies in): no second planet, Moon, star or starfield. Each frame its
 * camera stands at his eye's place on the orbit (frame tree `stationFrames`, one tree with the layer's) and turns with
 * the interior camera composed with the station's attitude; the painted sky is drawn first, then the system, then the
 * interior over both. Chart lines and the station's own hull (`userData.insideHidden`) are not drawn from inside.
 *
 * Not a `Layer` (L1 contract): the interior is not a scale band; it is the station frame's own world.
 */
import { worldPause } from '@/universe/pause'
import {
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshToonMaterial,
  PerspectiveCamera,
  PointsMaterial,
  Quaternion,
  Scene,
  Vector3,
  type Material,
  type Object3D,
  type WebGLRenderer,
} from 'three'
import type { SystemLayer } from '@/layers/system/SystemLayer'
import { createToonGradient } from '@/layers/surface/tileMaterial'
import { STAR_SPEC, type StarSpec } from '@/universe/scale'
import { STATION_A, stationFrames, type StationFrames, type StationSpec } from '@/universe/station'
import { makePose, worldPose, type Pose } from '@/universe/frames'
import { UniverseTime } from '@/universe/time'
import { CameraRig, type RigInput } from '@/player/CameraRig'
import { CharacterPawn } from '@/player/CharacterPawn'
import { PAVILION_WALLS, SECTOR_BOXES, SECTOR_ROUTE, SECTOR_SPAWN, boxQuat, deckAt, deckFloorY, type BoxKind, type SectorBox } from './sectorLayout'
import { PAVILIONS, nameplates } from './pavilions'
import { buildNameplates, buildPavilionMesh, disposePavilionMesh } from './pavilionMesh'
import { DoorView } from './doorMesh'
import { PublicElevator } from './publicElevator'
import { ElevatorView } from './elevatorView'
import { StationPhysics } from './StationPhysics'
import { StationWalker } from './StationWalker'
import { WALK_BOXES } from './passages'
import { OutsideView } from './outsideView'
import { CollarHatches } from './collarHatch'
import { collarThreshold } from './passages'
import { berthPort, ternBerthPose, ternNode } from './ternBerth'
import type { CarriedFrame } from '@/universe/frames'
import type { PoseClock } from '@/entities/asset'
import { MATED_IRIS, doorsOpenNear, ternWalkBoxes, ternWalkSkip } from './ternWalk'
import { EXTERIOR } from '@/entities/defs/stationExterior'

import { TourDriver } from './tour'
import { StationCrowd } from './npc/crowd'
import { CrowdView } from './npc/CrowdView'
import { subjectFigure, type Figure } from '@/characters/figure'
import { VenueScene } from './venueScene'
import { StationShadow } from './stationShadow'
import { closePropCells, mountStationProps } from './stationProps'
import { detailGrade, mountRooms, type MountedRooms } from './rooms'
import { CONCERT_SPOT, OPENING_SPOT, RECEPTION_SPOT, ZOO_SPOT } from './venueDressings'
import { MoodRig } from '@/render/episodeMood'
import { MusicDirector } from './music'
import { GradePass } from '@/render/grade'
import { PaintedSky, dayShare } from '@/render/paintedSky'
import { DialogCamera } from '@/player/DialogShot'
import { baseFov } from '@/render/fovByAspect'
import { withViewOffset } from '@/render/viewOffset'


/** The window pass's near plane, m, and far plane, layer units (the system's starfield shell is at 5e5). */
const WINDOW_NEAR_M = 20

/** The glass tint, shared by the passages' see-through skin (no new colour literal: the palette guard, E1). */
const GLASS_TINT = 0x9ad7ff
const KIND_STYLE: Partial<Record<BoxKind, { color: number; basic?: boolean; opacity?: number }>> = {
  floor: { color: 0x48566a },
  roof: { color: 0x3b4658 },
  wall: { color: 0xc9d2dc },
  rail: { color: 0xf59e0b },
  step: { color: 0x7c8aa0 },
  ramp: { color: 0x7c8aa0 },
  frame: { color: 0xe5e7eb },
  prop: { color: 0x0ea5e9 },
  glass: { color: GLASS_TINT, basic: true, opacity: 0.1 },
  frost: { color: 0x5ccfc0, opacity: 0.55 },
  // the passages' see-through skin (owner 2026-12-07: "semi-transparent, maybe frosted glass … X-ray") [proposal] tint
  xray: { color: GLASS_TINT, opacity: 0.22 },
  light: { color: 0xfff3d6, basic: true },
  gate: { color: 0xdc2626, basic: true, opacity: 0.45 },
}

/** Floor tint per deck (so a deck reads at a glance). */
const DECK_TINT = [0x4b5563, 0x3b5578, 0x5b4a73, 0x2f6b5e, 0x3a3f48]

export interface StationLayerOptions {
  spec?: StationSpec
  /** The world's system layer, seen through the windows (none: the windows show only the painted sky; tests). */
  system?: SystemLayer
  /** The universe clock the orbit and the sun read (the module shares it with the station clock). */
  time?: UniverseTime
  /** The star seen through the windows (default: the toy star). */
  star?: StarSpec
  /** Where he starts (feet, heading; station metres): default the spawn room by the lift (`SECTOR_SPAWN`). */
  spawn?: { feet: readonly [number, number, number]; heading: readonly [number, number, number] }
}

export class StationLayer {
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(65, 1, 0.05, 400)
  readonly backdrop = new Scene()
  readonly backdropCamera = new PerspectiveCamera(65, 1, 20, 2e6)
  /** The solar wings from his eye while he is out in the passages (`outsideView.ts`, owner 2026-12-07). */
  readonly outside = new OutsideView()
  /** The collar chambers' round outer hatches; dock 3's opens to the Tern's key (`game/ternKey.ts`). */
  readonly collarHatches: CollarHatches
  private threshold3Open = false
  /** Unit vector toward the star, station-local (set each frame). */
  private readonly sunLocal = new Vector3(0, 1, 0)
  readonly frames: StationFrames
  readonly physics: StationPhysics
  readonly walker: StationWalker
  readonly pawn: CharacterPawn
  readonly rig: CameraRig
  readonly spec: StationSpec
  /** Venue runtime: gates + dressings, driven by the EpisodeDirector (EPISODES §3e). */
  readonly venue: VenueScene
  /** The toy-assets props (guard post, dock cargo), `stationProps.ts`. */
  private readonly props: ReturnType<typeof mountStationProps>
  /** The room dressings at the page's detail grade (`rooms/`, scene detail grade). */
  readonly rooms: MountedRooms
  /** The player's input for the next fixed step (the module writes it). */
  input: RigInput = { forward: 0, right: 0, jump: false, run: false }
  tour: TourDriver | null = null
  /** NPCs + lift run this many steps per step (dev speed-up; 1 = real time). */
  crowdSpeed = 1
  /** NPCs and the lift (slice 2); the player rides the lift through `crowd.stepAt`. */
  readonly crowd: StationCrowd
  /** The public elevator across decks 1–3 (interior round 2, Q160): his, by the interact key; NPCs keep the stairs. */
  readonly elevator: PublicElevator
  private readonly elevatorView: ElevatorView
  /** The episode's light and haze (the Concert's house lights down, the light on him, the verdict's light). */
  readonly mood: MoodRig
  /** The episode music (owner 2026-12-04, S-A): follows the mood; the roam's speakers by his distance. */
  /** The episode colour grade (owner 2026-12-04, G1): a LUT pass over both passes, eased with the mood. */
  readonly grade = new GradePass()
  /** The painted sky behind the backdrop (P3): gradient + clouds by mood, day/night by the orbit. */
  readonly sky = new PaintedSky()
  private readonly skyUp = new Vector3()
  /** 0 night .. 1 day: the station over the planet's day side (`dayShare`). */
  day = 1
  /** The dialog camera (P5): a conversation with someone he walked up to takes the camera slot. */
  readonly dialogCam: DialogCamera
  readonly music = new MusicDirector(typeof AudioContext === 'undefined' ? undefined : async () => (await import('./musicAudio')).createMusicAudio())
  /** Zoo view: when set, the camera stands at this eye point (station-local) and looks at the body. */
  watchFrom: Vector3 | null = null
  /** The universe clock (`src/universe/time.ts`): each fixed step advances it; the station clock reads it too. */
  readonly time: UniverseTime
  /** Radius of the star drawn in the backdrop, m (from the profile). */
  readonly starRadiusM: number
  /** Universe seconds: the orbit frames' time. */
  get simTime(): number {
    return this.time.t
  }
  stepMs = 0

  /** The station's one toon ramp (ART-PROFILE P1): every station toon material takes it, the scene's own props too. */
  readonly gradient = createToonGradient()
  private readonly unitBox = new BoxGeometry(1, 1, 1)
  private readonly materials: Material[] = []
  private readonly meshes: InstancedMesh[] = []
  /** His body (STATE Broken 2026-12-03: was an orange capsule): the subject's generated look, the crowd's layout. */
  readonly figure: Figure
  private readonly crowdView: CrowdView
  /** The sliding doors' look in their dresses (O40, Q84, Q89); the doors themselves run in `crowd.doors`. */
  readonly doorView: DoorView
  /** The world's system layer seen through the windows; the world owns it (never disposed here). */
  readonly system: SystemLayer | null
  /** Starfield brightness through the windows (the painted sky's day hides the stars). */
  private starDim = 1
  private lastFrameDt = 0
  private readonly sun: DirectionalLight
  /** The key light and its hard shadow (fidelity ladder T2, `stationShadow.ts`). */
  readonly shadow: StationShadow
  private readonly stationPose = makePose()
  private readonly planetPose = makePose()
  /** H4.6: the pose of the planet whose sky and sun the view is under, when not the station's (the Tern at another); false: the station's. */
  skyPlanet: ((t: number, out: Pose) => boolean) | null = null
  private readonly camWorld = new Vector3()
  private readonly tmp = new Vector3()
  private readonly tmpQ = new Quaternion()
  private disposed = false
  /** Layout v3.2: the twisted glass pavilions (their colliders are boxes in `SECTOR_BOXES`). */
  private readonly pavilionMesh: ReturnType<typeof buildPavilionMesh>
  /** One nameplate by each pavilion's door (owner walk-through 2026-12-03). */
  private readonly nameplates: ReturnType<typeof buildNameplates>

  private constructor(physics: StationPhysics, opts: StationLayerOptions) {
    this.spec = opts.spec ?? STATION_A
    this.system = opts.system ?? null
    // the Tern on the world's frame tree (owner 2026-12-08: "Yes, frame tree"): the orbit view's copy follows this one
    this.ternNode = this.system ? ternNode(this.system.frames, this.spec.id) : null
    if (this.ternNode) this.ternNode.clock = this.outside.tern.clock
    this.time = opts.time ?? new UniverseTime()
    this.frames = stationFrames(this.spec)
    this.physics = physics
    // Before the walker: its first colliders are indexed without the capsule (vendor CharacterMover note).
    const grade = detailGrade()
    this.venue = new VenueScene(physics, this.scene, this.gradient, grade)
    this.props = mountStationProps(this.scene, this.venue.colliders, this.gradient)
    this.rooms = mountRooms(this.scene, this.venue.colliders, this.gradient, grade)
    this.collarHatches = new CollarHatches(this.scene, this.gradient) // round, the collars' bore (owner 2026-12-08)
    // boarding the mated Tern (owner 2026-12-08: "Yes, both"): its decks in the station's physics once the draft loads;
    // dock 3's threshold stands until its hatch is fully open
    this.venue.colliders.setGroup('collar-3-threshold', [collarThreshold(EXTERIOR.docks[2]!)])
    this.venue.colliders.commit()
    void this.outside.tern.ready.then(() => this.setTernWalk(true))
    this.walker = new StationWalker(physics, WALK_BOXES, this.spec.artificialG)
    // the lift waits while he is inside (O74) only in the Mozart run, which sets it (`StationModule`; owner 2026-12-08: the
    // receptionist's "you cannot leave" "belongs to mozart scenario not station")
    this.venue.occupant = () => this.walker
    const capsule = this.walker.mover.collider
    this.pawn = new CharacterPawn(this.walker, (from, dir, max) => physics.castDistance(from, dir, max, capsule, false, true))
    this.rig = new CameraRig(this.camera, this.pawn)
    this.dialogCam = new DialogCamera(this.rig, this.pawn, () => ({ x: this.walker.position.x, y: this.walker.feetY, z: this.walker.position.z }), (id) => this.crowd.pawns.find((p) => p.id === id)?.feet)

    // Interior.
    const hemi = new HemisphereLight(0xe8f0ff, 0x2a2e36, 1.0)
    const ambient = new AmbientLight(0xffffff, 0.25)
    this.sun = new DirectionalLight(0xfff1d0, 1.4)
    this.scene.add(hemi, ambient, this.sun, this.sun.target)
    // Before the mood rig: the key takes its share of the fill, and the rig's "street" values capture that.
    this.shadow = new StationShadow(this.scene, undefined, this.sun)
    // Episode mood (P2/P3): the Concert dims the house and lights him at the plinth; the Zoo lights the inside of the glass
    // (`render/episodeMood.ts`). One spot, re-aimed per episode.
    this.mood = new MoodRig(this.scene, { hemi, ambient, sun: this.sun }, { concert: CONCERT_SPOT, zoo: ZOO_SPOT, reception: RECEPTION_SPOT, opening: OPENING_SPOT })
    this.mood.onSet = (id, rampS) => (this.music.mood(id, rampS), this.grade.set(id), this.sky.set(id))
    this.buildInterior(WALK_BOXES)
    this.pavilionMesh = buildPavilionMesh(PAVILION_WALLS, PAVILIONS, this.gradient)
    this.scene.add(this.pavilionMesh)
    this.nameplates = buildNameplates(nameplates(), deckFloorY)
    this.scene.add(this.nameplates)
    this.crowd = new StationCrowd(physics, { gravity: this.spec.artificialG })
    closePropCells(this.crowd.nav, this.props)
    closePropCells(this.crowd.nav, this.rooms.world, 'rooms')
    this.crowdView = new CrowdView(this.crowd, this.gradient)
    this.scene.add(this.crowdView.group)
    // A door on a closed gate (the Opening's lab doors, the main gate) opens only for the station's own people.
    this.crowd.doors.gateClosed = (id) => this.venue.colliders.isClosed(id)
    this.doorView = new DoorView(this.crowd.doors, this.gradient, this.scene) // the frames' batches join the scene
    this.scene.add(this.doorView.group)
    // Deck 3 only while its stair gates are open: the elevator never takes him past a gate the director keeps shut.
    this.elevator = new PublicElevator(physics.world, { serves: (d) => d !== 3 || !this.venue.colliders.isClosed('obs-gate-east') })
    this.elevatorView = new ElevatorView(this.elevator, this.gradient)
    this.scene.add(this.elevatorView.group)

    // The physics capsule is unchanged (KccWalker profile); only what is drawn changed.
    this.figure = subjectFigure(this.gradient, this.walker.footOffset)
    this.scene.add(this.figure.group)
    this.shadow.addCaster(this.figure.group)
    this.shadow.addCaster(this.crowdView.group)

    // Behind the system: the painted sky only (the bodies are the world's, `system`).
    this.backdrop.background = new Color(0x02030a)
    this.backdrop.add(this.sky.mesh)
    this.starRadiusM = (opts.star ?? STAR_SPEC).radiusM

    const [x, y, z] = (opts.spawn ?? SECTOR_SPAWN).feet
    const [hx, hy, hz] = (opts.spawn ?? SECTOR_SPAWN).heading
    this.walker.placeAt({ x, y, z }, { x: hx, y: hy, z: hz })
  }

  static async create(opts: StationLayerOptions = {}): Promise<StationLayer> {
    const physics = await StationPhysics.create(WALK_BOXES)
    return new StationLayer(physics, opts)
  }

  /** Box instances grouped by kind: one draw call per kind. */
  private buildInterior(boxes: readonly SectorBox[]): void {
    const byKind = new Map<BoxKind, SectorBox[]>()
    for (const b of boxes) {
      if (!KIND_STYLE[b.kind] || b.gate || b.pavilion || b.doorLeaf || b.hidden) continue // gates with an id: the venue runtime; pavilion walls: `pavilionMesh`; a locked leaf: the door view
      const list = byKind.get(b.kind) ?? []
      list.push(b)
      byKind.set(b.kind, list)
    }
    const m = new Matrix4()
    const q = new Quaternion()
    const p = new Vector3()
    const s = new Vector3()
    const c = new Color()
    for (const [kind, list] of byKind) {
      const st = KIND_STYLE[kind]!
      const mat = st.basic
        ? new MeshBasicMaterial({ color: st.color, transparent: st.opacity !== undefined, opacity: st.opacity ?? 1, depthWrite: st.opacity === undefined })
        : new MeshToonMaterial({
            color: kind === 'floor' ? 0xffffff : st.color,
            gradientMap: this.gradient,
            ...(st.opacity !== undefined ? { transparent: true, opacity: st.opacity, depthWrite: false } : {}),
          })
      this.materials.push(mat)
      const mesh = new InstancedMesh(this.unitBox, mat, list.length)
      mesh.name = `station:${kind}`
      list.forEach((b, i) => {
        p.set(...b.center)
        const bq = boxQuat(b) // rotX (ramps) or rotY (a locked pavilion door leaf)
        q.set(bq.x, bq.y, bq.z, bq.w)
        s.set(b.half[0] * 2, b.half[1] * 2, b.half[2] * 2)
        mesh.setMatrixAt(i, m.compose(p, q, s))
        if (kind === 'floor') mesh.setColorAt(i, c.set(DECK_TINT[Math.round(b.center[1] / 6)] ?? st.color))
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
      if (kind === 'glass' || kind === 'frost' || kind === 'xray') mesh.renderOrder = 1
      this.meshes.push(mesh)
      this.scene.add(mesh)
    }
  }

  /** The top floor's ceiling: opaque, or transparent to the sky (owner 2026-12-01: a switch). Still solid. */
  ceilingTransparent = false

  setCeilingTransparent(on: boolean): void {
    this.ceilingTransparent = on
    const mesh = this.meshes.find((m) => m.name === 'station:roof')
    if (!mesh) return
    const mat = mesh.material as MeshToonMaterial
    mat.transparent = on
    mat.opacity = on ? 0.06 : 1
    mat.depthWrite = !on
    mat.needsUpdate = true
    mesh.renderOrder = on ? 2 : 0
  }

  get drawnBoxes(): number {
    return this.meshes.reduce((n, m) => n + m.count, 0) + this.venue.drawnBoxes
  }

  /** Starts (or stops) the scripted tour over every deck from the body's current place in the route. */
  setTour(on: boolean, run = false): void {
    if (!on) {
      this.tour = null
      return
    }
    const start = SECTOR_ROUTE[0].p
    this.walker.placeAt({ x: start[0], y: start[1], z: start[2] })
    this.pawn.snapCamera()
    this.tour = new TourDriver(SECTOR_ROUTE, this.walker, { run, runBoost: this.pawn.runBoost })
  }

  teleport(feet: [number, number, number], heading?: [number, number, number]): void {
    this.walker.placeAt({ x: feet[0], y: feet[1], z: feet[2] }, heading ? { x: heading[0], y: heading[1], z: heading[2] } : undefined)
    this.pawn.snapCamera()
  }

  get deck(): number {
    return deckAt(this.walker.feetY)
  }

  /**
   * The berthed Tern's decks in the station's physics: on while it lies at dock 3, off while it flies (the helm,
   * `modules/ternHelm.ts`). A no-op until the draft has loaded.
   */
  setTernWalk(on: boolean): void {
    const l = this.outside.tern.loaded
    if (!l || this.disposed) return
    this.venue.colliders.setGroup('tern-walk', on ? ternWalkBoxes(l.def, ternBerthPose(), ternWalkSkip(l.doors), berthPort().marker.axis) : null)
    this.venue.colliders.commit()
  }

  /** At the Tern's helm the camera chases it outside: only the exterior is drawn (the decks would paint over it). */
  exteriorOnly = false
  /** Drawn between the system pass and the outside pass (PLAN S4 H4.3: the surface's tiles under the Tern), or null. */
  nearPass: ((renderer: WebGLRenderer, eye: PerspectiveCamera) => void) | null = null
  /** Called each frame before the outside pass draws, with the frame's dt and the eye (readouts R2: the motion cue). */
  readonly beforeOutside = new Set<(dt: number, eye: PerspectiveCamera) => void>()
  /** He holds a vehicle's helm (the Tern's): the composition routes only the interact key to the scene. */
  vehicleHeld = false
  /** PLAN S4 H4.5: he walks the Tern away from the berth (landed): his feet as if she lay at it, station metres; her doors read them. */
  ternFeet: (() => Vector3) | null = null
  /** The Tern's node on the world's frame tree (null without the world's system layer). */
  readonly ternNode: { frame: CarriedFrame; clock?: PoseClock } | null

  /** What the orbit view centres on: his feet, or at a helm the craft he flies (station metres). */
  focusPoint(): [number, number, number] {
    const g = this.vehicleHeld || this.ternFeet ? this.outside.tern.loaded?.group : undefined
    if (g) return [g.position.x, g.position.y, g.position.z]
    return [this.walker.position.x, this.walker.feetY, this.walker.position.z]
  }

  /** One fixed step: universe time advances; the slot holder takes the input. */
  tick(dt: number): void {
    const t0 = performance.now()
    this.time.step(dt)
    let input = this.input
    if (this.tour) {
      input = this.tour.step(dt)
      if (this.tour.done || this.tour.stuck) this.tour = this.tour.done ? null : this.tour
    }
    // Dev speed-up (owner 2026-12-02, "for the dev cycle"): NPCs and the lift run `crowdSpeed`× while he walks at
    // 1×. Every crowd step hands him to the lift, so the car carries him at any speed (playtest 2026-12-03).
    this.elevator.step(dt, [this.walker]) // before his own step, like the lift's carry
    this.crowd.stepAt(dt, this.crowdSpeed, this.walker)
    this.rig.applyInput(input, dt)
    if (this.ternNode) this.outside.tern.writeNode(this.ternNode.frame) // where she is now, for every view
    this.input.jump = false
    this.stepMs = performance.now() - t0
  }

  /** Once per rendered frame: camera, body, backdrop. Paused (pause world) the world's share gets no time; the camera does. */
  frame(dtFrame: number): void {
    const dt = worldPause.paused ? 0 : dtFrame
    this.mood.update(dt)
    this.music.update(dt, this.walker.position)
    this.grade.update(dt)
    this.figure.group.position.copy(this.walker.position)
    this.figure.group.quaternion.copy(this.walker.orientation)
    this.figure.update(this.walker)
    this.crowdView.update(this.walker.position, this.camera.position) // last frame's camera: a tag at it hides
    this.doorView.update()
    this.collarHatches.frame(dt)
    const dock3 = this.collarHatches.hatch('dock-3').open
    const away = this.ternFeet?.()
    this.outside.tern.setIris(away ? (doorsOpenNear(this.outside.tern.loaded?.doors ?? [], ternBerthPose(), away).has(MATED_IRIS) ? 1 : 0) : dock3) // the mated iris opens with its hatch; landed, as he comes
    this.outside.tern.framePoses() // the sails (the console's button, `modules/ternHelm.ts`)
    this.outside.setPort3Open(dock3 > 0) // and the collar's port plate behind it
    if (dock3 >= 1 !== this.threshold3Open) {
      this.threshold3Open = dock3 >= 1
      this.venue.colliders.setGroup('collar-3-threshold', this.threshold3Open ? null : [collarThreshold(EXTERIOR.docks[2]!)])
      this.venue.colliders.commit()
    }
    const doors = this.outside.tern.loaded?.doors
    if (doors) {
      const near = doorsOpenNear(doors, ternBerthPose(), away ?? new Vector3(this.walker.position.x, this.walker.feetY, this.walker.position.z))
      this.outside.tern.setInnerDoors((d) => (near.has(d) ? 1 : 0)) // aboard only through the keyed hatch: the key is on him
    }
    this.elevatorView.update()
    this.crowd.newFrame() // the next frame's extra crowd sub-steps get their budget back (R3 fix 4)
    this.dialogCam.update()
    this.rig.update(dtFrame)
    this.figure.setOpacity(this.rig.slot.slotId === this.pawn.slotId ? this.pawn.bodyOpacity : 1) // playtest B3
    if (this.watchFrom) {
      this.camera.position.copy(this.watchFrom)
      this.camera.lookAt(this.walker.position)
    }
    this.camera.updateMatrixWorld()

    // Frames at universe time: station pose in the system frame, the planet's, the camera's.
    worldPose(this.frames.station, this.simTime, this.stationPose)
    if (!this.skyPlanet?.(this.simTime, this.planetPose)) worldPose(this.frames.planet, this.simTime, this.planetPose)
    const sq = this.stationPose.quaternion
    this.camWorld.copy(this.camera.position).applyQuaternion(sq).add(this.stationPose.position)

    const bc = this.backdropCamera
    bc.quaternion.copy(sq).multiply(this.camera.quaternion)
    bc.position.set(0, 0, 0)
    if (bc.fov !== this.camera.fov || bc.aspect !== this.camera.aspect) {
      bc.fov = this.camera.fov
      bc.aspect = this.camera.aspect
      bc.updateProjectionMatrix()
    }
    bc.updateMatrixWorld()
    this.lastFrameDt = dt // the window pass (inside only) ticks the system with it; the motion cue moves its strokes by it
    // Sunlight: from the star toward planet-a, in the station's frame; the sky's up is away from the planet.
    const toStar = this.tmp.copy(this.planetPose.position).negate().normalize()
    this.skyUp.copy(this.camWorld).sub(this.planetPose.position).normalize()
    this.day = dayShare(this.skyUp, toStar)
    this.sky.update(dt, this.skyUp, this.day) // paused, the sky stands too
    this.starDim = 1 - 0.85 * this.day
    this.tmpQ.copy(sq).invert()
    const sunLocal = toStar.applyQuaternion(this.tmpQ)
    this.sunLocal.copy(sunLocal)
    this.sun.position.copy(this.walker.position).addScaledVector(sunLocal, 100)
    this.sun.target.position.copy(this.walker.position)
    this.shadow.follow(this.walker.position, this.walker.feetY)
  }

  render(renderer: WebGLRenderer): void {
    // One count per frame over both passes (R3 fix 5): auto reset zeroed `renderer.info` at the interior render, so
    // the HUD and `station.info()` missed the backdrop. The station owns its renderer.
    renderer.info.autoReset = false
    renderer.info.reset()
    renderer.autoClear = false
    this.grade.begin(renderer)
    renderer.clear()
    // The player's focus (a view offset on the interior camera) zooms what the windows show too.
    withViewOffset(this.camera, this.backdropCamera, () => renderer.render(this.backdrop, this.backdropCamera))
    if (this.system) this.lookOut(this.lastFrameDt), withViewOffset(this.camera, this.system.camera, () => this.renderSystem(renderer))
    this.nearPass?.(renderer, this.camera)
    for (const f of this.beforeOutside) f(this.lastFrameDt, this.camera)
    this.outside.render(renderer, this.camera, this.sunLocal) // clears depth before it draws
    renderer.clearDepth()
    this.shadow.prepare(renderer)
    this.shadow.classify()
    if (!this.exteriorOnly) renderer.render(this.scene, this.camera)
    this.grade.end(renderer)
  }

  /**
   * The world's system layer from his eye: its camera at the eye's place on the orbit, turned like the window camera.
   * Runs in the interior's render, so only while the interior is the view on screen (the orbit view owns the layer's
   * camera otherwise); then nothing else ticks the layer, so this keeps its bodies on the clock and its planet detail
   * streaming for this eye.
   */
  private lookOut(dtFrame: number): void {
    const sys = this.system
    if (!sys) return
    const u = sys.params.unitsPerMetre
    if (!sys.isActive) sys.enter({ simTime: this.simTime, camera: { position: [this.camWorld.x, this.camWorld.y, this.camWorld.z], quaternion: [0, 0, 0, 1] } })
    const cam = sys.camera
    const bc = this.backdropCamera
    cam.position.copy(this.camWorld).multiplyScalar(u)
    cam.quaternion.copy(bc.quaternion)
    cam.userData.baseFov = baseFov(this.camera) // the orbit view refits this shared camera from the design lens, not the fitted one
    if (cam.fov !== bc.fov || cam.aspect !== bc.aspect || cam.near !== WINDOW_NEAR_M * u || cam.far !== sys.reach.windowFarU) {
      cam.fov = bc.fov
      cam.aspect = bc.aspect
      cam.near = WINDOW_NEAR_M * u // no log depth on the interior renderer: a near plane far enough out for the planet's depth
      cam.far = sys.reach.windowFarU // to the Sun on this system's scale (`universe/reach.ts`); the starfield rides the camera inside it
      cam.updateProjectionMatrix()
    }
    cam.updateMatrixWorld()
    sys.tick(dtFrame)
  }

  /** The system pass: over the painted sky (no background), its chart lines and our own hull left out. */
  private renderSystem(renderer: WebGLRenderer): void {
    const sys = this.system!
    const scene = sys.scene
    const background = scene.background
    scene.background = null
    const hidden = scene.children.filter((c: Object3D) => c.visible && c.userData.insideHidden)
    for (const c of hidden) c.visible = false
    const stars = scene.children.find((c: Object3D) => c.name === 'starfield') as (Object3D & { material: PointsMaterial }) | undefined
    const starColour = stars ? stars.material.color.getHex() : 0
    stars && stars.material.color.setScalar(this.starDim)
    renderer.render(scene, sys.camera)
    stars && stars.material.color.setHex(starColour)
    for (const c of hidden) c.visible = true
    scene.background = background
  }

  /** Station altitude above planet-a's sea level and the planet's bearing in station axes. */
  orbitInfo(): { altitudeM: number; speedMs: number; planetLocal: Vector3; periodS: number } {
    const s = makePose()
    const s2 = makePose()
    const t = this.simTime
    this.frames.station.localPose(t, s)
    this.frames.station.localPose(t + 0.5, s2)
    const r = s.position.length()
    const planetLocal = s.position.clone().negate().applyQuaternion(s.quaternion.clone().invert()).normalize()
    return {
      altitudeM: r - this.spec.parent.radiusM,
      speedMs: s2.position.distanceTo(s.position) / 0.5,
      planetLocal,
      periodS: this.frames.station.orbit.period,
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.walker.dispose()
    this.mood.dispose()
    this.music.dispose()
    this.grade.dispose()
    this.sky.dispose()
    this.crowdView.dispose()
    this.outside.dispose()
    this.collarHatches.dispose()
    this.doorView.dispose()
    this.elevatorView.dispose()
    this.elevator.dispose()
    this.crowd.dispose()
    this.props.dispose()
    this.rooms.world.dispose()
    this.shadow.dispose()
    this.venue.dispose()
    this.physics.dispose()
    for (const m of this.meshes) m.dispose()
    disposePavilionMesh(this.pavilionMesh)
    disposePavilionMesh(this.nameplates)
    this.unitBox.dispose()
    this.figure.dispose()
    for (const m of this.materials) m.dispose()
    this.gradient.dispose()
    this.scene.clear()
    this.backdrop.clear()
  }
}
