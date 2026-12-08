/**
 * Forge F0 walk mode (owner 2026-12-06 L6): the game's on-foot stack on the bench stage. The station's Rapier world
 * (`StationPhysics`) holds the asset's yard (`yard.ts`, owner L11): its per-part colliders, the flat stage or the dock
 * ring at the door sill, and the door leaves that open as he comes near; the station walker (`StationWalker`, flat +Y gravity), the character pawn and the one-slot camera rig move
 * the 1.8 m figure exactly as in the game; the mouse looks through the game's pointer lock (L7). Inspect mode hands
 * the camera to OrbitControls (the `liveOverview.ts`
 * pattern) on the asset's bounds centre, far enough out for a 1 km sail.
 */
import { Box3, Quaternion, Vector3, type Group, type Object3D, type PerspectiveCamera } from 'three'
import { FEEL } from '@/universe/feel'
import { TOON_RAMP_STEPS, createToonRamp } from '@/render/palette'
import { subjectFigure, type Figure } from '@/characters/figure'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { StationPhysics } from '@/station/StationPhysics'
import { StationWalker } from '@/station/StationWalker'
import { YardDoors, mountYard, type YardLayout } from './yard'
import type { Door, Seat } from './source'
import { CharacterPawn } from '@/player/CharacterPawn'
import { CameraRig, type RigInput } from '@/player/CameraRig'
import { ModeSwitch } from './modes'
import { walkLook } from './walkLook'
import type { PointerLook } from '@/control/pointerLook'
import { EYE_ABOVE_TARGET, eyeView, fatProbe } from './chaseProbe'
import type { BenchPilot } from './pilot'

const STEP_S = 1 / 60

/** The hint line at the helm (L77; Shift up, C down as the parked draft's L77/L78 keys). */
export const PILOT_HINT = 'E leave the helm · WASD thrust · Shift up · C down · F autopilot · mouse turn'

const AUTOPILOT_HINT = { off: '', hold: ' · autopilot: holding course', stop: ' · autopilot: stopping' } as const

/** How far (m) leaving a seat steps him along its facing [proposal]. */
export const SEAT_STEP = 0.7

const inZone = (s: Seat, f: { x: number; y: number; z: number }) =>
  Math.abs(f.x - s.zone.center[0]) <= s.zone.half[0] && Math.abs(f.y - s.zone.center[1]) <= s.zone.half[1] && Math.abs(f.z - s.zone.center[2]) <= s.zone.half[2]

export class BenchWalk {
  readonly modes = new ModeSwitch()
  private physics!: StationPhysics
  walker!: StationWalker
  private pawn!: CharacterPawn
  private rig!: CameraRig
  private readonly controls: OrbitControls
  private readonly keys = new Set<string>()
  /** Keys that went down since the last frame: a tap shorter than a frame still moves him for that frame. */
  private readonly tapped = new Set<string>()
  private acc = 0
  /** Mouse look in walk mode: the game's pointer lock (owner L7). */
  private readonly pointer: PointerLook
  private footprint = new Box3()
  private whole = new Box3()
  private readonly feet = new Vector3()
  /** L77: the yacht's helm while he holds it (the camera slot is the pilot's). */
  pilot: BenchPilot | null = null
  /** L77: the helm takes the keys only once they have all been let go since boarding (the W that walked him in). */
  private pilotArmed = false
  /** L77: the group the yacht flies as; the walk (physics, his body, the camera mounts) is in its frame. */
  frame?: Object3D
  private readonly frameQ = new Quaternion()
  /** L77: called when a seat locks him in (the scene takes the helm at the helm seat). */
  onSeat?: (seat: Seat) => void
  /** L51: the camera is at his eye (the chase was held at the pawn's floor). */
  eye = false
  private readonly look = new Vector3()
  /** His body in walk mode (owner L30): the game's player figure, as StationLayer draws it; the box figure is for scale. */
  private body: Figure | null = null
  private doors = new YardDoors([])
  private yard: { sync(): void } | null = null
  private kind: YardLayout['kind'] | null = null
  private gen = 0
  private disposed = false
  /** Extra hint text from the bench (x-ray, collider rule). */
  hintExtra?: () => string
  /** E (owner L70): the bench's 'use' (press a cue in reach). Returns whether anything was used. */
  onUse?: () => boolean
  /** The asset's seats (owner L69a), def space = walk space. */
  private seats: readonly Seat[] = []
  /** The seat he is locked in, and the one he just left (no re-lock until he steps out of its zone). */
  seated: Seat | null = null
  private leftSeat: Seat | null = null
  /** Called when the mode switches (the bench restores its camera planes). */
  onMode?: (mode: 'walk' | 'inspect') => void

  private constructor(
    private readonly camera: PerspectiveCamera,
    private readonly dom: HTMLElement,
    private readonly figure: Group,
    private readonly hintEl: HTMLElement,
  ) {
    this.controls = new OrbitControls(camera, dom)
    this.controls.enabled = false
    this.controls.enableDamping = true
    this.controls.minDistance = 2
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    this.pointer = walkLook(dom as HTMLCanvasElement, () => this.modes.mode, () => this.rig)
    dom.addEventListener('wheel', this.onWheel, { passive: true })
  }

  static async create(camera: PerspectiveCamera, dom: HTMLElement, figure: Group, hintEl: HTMLElement, layout: YardLayout, doors: readonly Door[], footprint: Box3, whole: Box3): Promise<BenchWalk> {
    const w = new BenchWalk(camera, dom, figure, hintEl)
    await w.setAsset(layout, doors, footprint, whole)
    return w
  }

  /** How far each door is open (0 shut .. 1 open), for the bench to slide its leaf. */
  get doorRuns() {
    return this.doors.runs
  }

  /** E: leave the seat he is in (a step forward), else the bench's use. Returns whether anything happened. */
  use(): boolean {
    if (this.pilot) {
      this.stopPilot()
      if (this.seated) this.leaveSeat()
      return true
    }
    if (this.seated) return this.leaveSeat()
    return this.onUse?.() ?? false
  }

  /** Take the helm (L77): the pilot holds the camera slot (eased, `tr.boardJump`); his body stays where he sits. */
  startPilot(p: BenchPilot): boolean {
    if (!this.walker || this.pilot || this.modes.mode !== 'walk') return false
    p.engage()
    this.pilot = p
    this.pilotArmed = false
    this.rig.setSlot(p)
    return true
  }

  /** Let go of the helm: the walk camera is his again (eased); the yacht keeps its velocity for the scene to damp. */
  stopPilot(): boolean {
    const p = this.pilot
    if (!p) return false
    p.release()
    this.pilot = null
    this.rig.setSlot(this.pawn)
    return true
  }

  /** The asset's seats (owner L69a). A seat he was in is dropped with it. */
  setSeats(seats: readonly Seat[]): void {
    this.seats = seats
    this.seated = null
    this.leftSeat = null
  }

  /** Step out of the seat: a step along its facing, free to walk. */
  leaveSeat(): boolean {
    const s = this.seated
    if (!s || !this.walker) return false
    this.seated = null
    this.leftSeat = s
    this.walker.placeAt({ x: s.stand[0] + s.facing[0] * SEAT_STEP, y: s.stand[1], z: s.stand[2] + s.facing[2] * SEAT_STEP })
    return true
  }

  /** After a fixed step: lock him into a seat whose zone his feet entered (not the one he just left, until he is out). */
  private seatStep(): void {
    const f = { x: this.walker.position.x, y: this.walker.feetY, z: this.walker.position.z }
    if (this.seated) {
      const s = this.seated
      this.walker.placeAt({ x: s.stand[0], y: s.stand[1], z: s.stand[2] })
      return
    }
    if (this.leftSeat && !inZone(this.leftSeat, f)) this.leftSeat = null
    const s = this.seats.find((q) => q !== this.leftSeat && inZone(q, f))
    if (!s) return
    this.seated = s
    this.walker.placeAt({ x: s.stand[0], y: s.stand[1], z: s.stand[2] }, { x: s.facing[0], y: 0, z: s.facing[2] })
    this.onSeat?.(s)
  }

  /** Put him at (x, z), feet at y (ground or a deck), facing the heading (x, z); the camera snaps behind him. */
  place(x: number, y: number, z: number, hx = -1, hz = 0): void {
    if (!this.walker) return
    this.walker.placeAt({ x, y, z }, new Vector3(hx, 0, hz).normalize())
    this.pawn.snapCamera()
  }

  /**
   * A new asset: its yard (`yard.ts`: per-part colliders, the flat stage or the dock ring, door leaves) is the world.
   * He stays where he was while the stage kind holds; otherwise he starts where the layout says (beside the asset,
   * or on the dock facing a door).
   */
  async setAsset(layout: YardLayout, doors: readonly Door[], footprint: Box3, whole: Box3): Promise<void> {
    const gen = ++this.gen
    const physics = await StationPhysics.create(layout.boxes)
    if (gen !== this.gen || this.disposed) return physics.dispose()
    const keep = this.walker && this.kind === layout.kind
    const at = keep ? { x: this.walker.position.x, y: this.walker.feetY, z: this.walker.position.z } : null
    const [hx, , hz] = layout.start.heading
    const heading = keep ? this.walker.heading.clone() : new Vector3(hx, 0, hz)
    this.physics?.dispose()
    this.physics = physics
    this.kind = layout.kind
    this.doors = new YardDoors(doors)
    this.yard = mountYard(physics, layout, this.doors)
    this.footprint = footprint.clone()
    this.whole = whole.clone()
    this.walker = new StationWalker(physics, layout.boxes)
    const [sx, sy, sz] = layout.start.feet
    this.walker.placeAt(at ?? { x: sx, y: sy, z: sz }, heading)
    // the game's chase camera (StationLayer): it pulls in to the first wall behind him, door leaves let through
    const capsule = this.walker.mover.collider
    // L51: a fat probe (a 0.25 m outline, not one ray), so a corner cannot slip past it
    this.pawn = new CharacterPawn(this.walker, fatProbe((from, dir, max) => physics.castDistance(from, dir, max, capsule, false, true)))
    this.eye = false
    if (!this.body) {
      // the scene ramp argument is unused by the figure (it draws with its own two-step ramp), so it is freed at once
      const ramp = createToonRamp(TOON_RAMP_STEPS)
      this.body = subjectFigure(ramp, this.walker.footOffset)
      ramp.dispose()
      this.figure.parent?.add(this.body.group)
    }
    // the ease is the game's boarding ease (`tr.boardJump`); the walk itself never switches the slot
    this.rig = new CameraRig(this.camera, this.pawn, FEEL.boardEaseS)
    this.pawn.snapCamera()
  }

  get mode() {
    return this.modes.mode
  }

  /** Tab (owner L70): walk ↔ inspect (inspect only within reach). Returns whether it switched. */
  toggleView(): boolean {
    if (!this.walker || this.seated || this.pilot) return false
    const switched = this.modes.toggle(this.feetPos(), this.footprint, this.whole, this.camera.fov, this.camera.aspect)
    if (!switched) return false
    if (this.modes.mode === 'inspect') {
      const s = this.modes.seat!
      // the seat is in the walk's frame; the orbit is in the world (L77: the yacht may have flown)
      const target = s.target.clone()
      if (this.frame) {
        this.frame.updateWorldMatrix(true, false)
        target.applyMatrix4(this.frame.matrixWorld)
      }
      this.controls.target.copy(target)
      this.controls.maxDistance = s.maxDistance
      const dir = new Vector3(0.75, 0.45, -0.75).normalize()
      this.camera.position.copy(target).addScaledVector(dir, s.distance)
      this.camera.up.set(0, 1, 0)
      this.camera.near = Math.max(0.5, s.distance / 2000)
      this.camera.far = s.maxDistance * 3
      this.camera.updateProjectionMatrix()
      this.pointer.release() // the orbit drags with a free cursor
      this.controls.enabled = true
      this.controls.update()
    } else {
      this.controls.enabled = false
      this.pawn.snapCamera()
    }
    this.onMode?.(this.modes.mode)
    return true
  }

  feetPos(): Vector3 {
    return this.feet.set(this.walker.position.x, this.walker.feetY, this.walker.position.z)
  }

  /** One rendered frame: fixed steps of input, the figure follows, the camera is the rig's or the orbit's. */
  update(dt: number): void {
    if (!this.walker) return
    if (this.modes.mode === 'walk') {
      this.acc = Math.min(this.acc + dt, 0.25)
      const k = new Set([...this.keys, ...this.tapped])
      this.tapped.clear()
      const input: RigInput = {
        forward: (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0),
        right: (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0),
        jump: k.has('Space'),
        run: k.has('ShiftLeft') || k.has('ShiftRight'),
      }
      // locked in a seat (L69a): the movement keys do nothing, the mouse still looks
      const still: RigInput = { forward: 0, right: 0, jump: false, run: false }
      const keysOff = !input.forward && !input.right && !input.run && !k.has('KeyC')
      while (this.acc >= STEP_S) {
        if (this.doors.step(STEP_S, [{ x: this.walker.position.x, y: this.walker.feetY, z: this.walker.position.z }])) this.yard?.sync()
        // per step, not per frame: the step that seats him at the helm hands the slot over mid-frame (L77)
        let step: RigInput = this.seated ? still : input
        if (this.pilot) {
          // at the helm: W/S/A/D thrust, Shift up, C down, once the keys that walked him in have been let go
          if (!this.pilotArmed) this.pilotArmed = keysOff
          this.pilot.vertical = this.pilotArmed ? (input.run ? 1 : 0) - (k.has('KeyC') ? 1 : 0) : 0
          step = this.pilotArmed ? { ...input, run: false, jump: false } : still
        }
        this.rig.applyInput(step, STEP_S)
        this.seatStep()
        this.acc -= STEP_S
      }
      this.rig.update(dt)
      // L51: held at the pawn's floor the chase may sit behind the wall: his eye instead, body hidden
      this.eye = !this.pilot && eyeView(this.eye, this.pawn.cameraClear)
      if (this.eye) {
        const w = this.walker
        const p = this.pawn.cameraPitch // the chase looks down by its pitch; the eye looks the same way
        this.camera.position.copy(w.position).addScaledVector(w.up, 0.8 + EYE_ABOVE_TARGET)
        this.look.copy(this.camera.position).addScaledVector(w.heading, Math.cos(p)).addScaledVector(w.up, -Math.sin(p))
        this.camera.up.copy(w.up)
        this.camera.lookAt(this.look)
      }
      // L77: every mount is in the yacht's frame; the camera rides it into the world
      if (this.frame) {
        this.frame.updateWorldMatrix(true, false)
        this.camera.position.applyMatrix4(this.frame.matrixWorld)
        this.camera.quaternion.premultiply(this.frame.getWorldQuaternion(this.frameQ))
        this.camera.up.applyQuaternion(this.frameQ)
      }
    } else this.controls.update()
    const h = this.walker.heading
    this.figure.position.copy(this.feetPos())
    this.figure.rotation.set(0, Math.atan2(-h.x, -h.z), 0)
    const walking = this.modes.mode === 'walk'
    this.figure.visible = !walking // the box figure: inspect and shots, for scale
    if (this.body) {
      // as StationLayer: the group on the capsule, the walk cycle from the walker, faded as the camera pulls in
      this.body.group.position.copy(this.walker.position)
      this.body.group.quaternion.copy(this.walker.orientation)
      this.body.update(this.walker)
      this.body.setOpacity(walking && !this.eye ? this.pawn.bodyOpacity : 0)
    }
    this.hintEl.textContent = (this.pilot ? PILOT_HINT + AUTOPILOT_HINT[this.pilot.autopilot] : this.modes.hint(this.feetPos(), this.footprint)) + (this.hintExtra?.() ?? '')
  }

  private typing = (e: Event) => {
    const t = e.target as HTMLElement | null
    return !!t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.typing(e)) return
    if (e.code === 'Tab') {
      e.preventDefault() // not the browser's focus walk
      if (!e.repeat) this.toggleView()
    } else if (e.code === 'KeyE') {
      if (!e.repeat) this.use()
    } else if (e.code === 'KeyF' && this.pilot) {
      if (!e.repeat) this.pilot.toggleAutopilot() // L77: the helm's autopilot
    } else {
      this.keys.add(e.code)
      this.tapped.add(e.code)
    }
  }

  private onKeyUp = (e: KeyboardEvent) => void this.keys.delete(e.code)

  private onWheel = (e: WheelEvent) => {
    if (this.modes.mode === 'walk') this.rig.zoom(e.deltaY)
  }

  /** A preset or shot takes the camera: the box figure stands in for scale, his body steps out. */
  hideBody(): void {
    this.body?.setOpacity(0)
  }

  dispose(): void {
    this.disposed = true
    this.body?.group.removeFromParent()
    this.body?.dispose()
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    this.pointer.dispose()
    this.dom.removeEventListener('wheel', this.onWheel)
    this.controls.dispose()
    this.physics?.dispose()
  }
}
