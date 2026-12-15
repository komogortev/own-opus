/**
 * The Tern's helm in the station (owner 2026-12-08: "why the tern doesnt react to character I fail to sit in pilot
 * bed and fly" → "Yes, build it"). Aboard the berthed Tern, at the pilot bed, the interact key takes the helm: the
 * Forge L77 pilot (`forge/pilot.ts`, the game's `Ship`) takes the camera slot and flies the yacht in the station's
 * frame, the decks leave the station's physics, and the camera chases the yacht outside (only the exterior drawn).
 * W/S/A/D thrust, Shift up, C down, the mouse turns, G the autopilot (L77's, [proposal] key: F is the station's use key),
 * 1 the sails (owner: "Yes, add 1").
 *
 * Leaving the helm is only at dock 3 (deviation from L77's "at any point"): the station's walker cannot ride a moving
 * yacht yet, so he stands up only once she is back within `DOCK_CAPTURE` of her berth; she then snaps to the berth
 * pose, her decks come back and he stands at the bed. The sails:
 * she flies in the slow class (5 m/s) unless he raised the sails at the console's button before taking the helm
 * (owner 2026-12-08: "Yes, wire sails"; L77's rule: folded slow, raised full).
 *
 * Lives in modules: the pilot is forge's (above station), and this composes the two.
 */
import { Box3, Quaternion, Vector3 } from 'three'
import { BenchPilot, type PilotWhere } from '@/forge/pilot'
import type { PromptPoint } from '@/episodes/dayCycle'
import type { InteractionOptions } from '@/game/interaction'
import type { StationLayer } from '@/station/StationLayer'
import { ternBerthPose, ternNode } from '@/station/ternBerth'
import { speedClass } from '@/vehicles/tern'
import { stationInSystem } from '@/vehicles/carrierFrame'
import { currentWorld } from '@/world/session'
import { surfacePart } from '@/world/surfacePart'
import type { DescentView } from './descentView'
import { PlanetViews } from './planetViews'
import { TernAshore } from './ternAshore'
import { hullPoints } from '@/vehicles/vesselHull'
import { heightLine } from '@/vehicles/heightReadout'
import { playCue } from '@/forge/cues'
import type { Cue } from '@/forge/source'

type V3 = [number, number, number]

/** The pilot bed's stand point, def metres (`YACHT_TERN_DRAFT_SEATS` `pilotBed`; a test holds it to the draft). */
export const HELM_STAND: V3 = [0, 3.347, -26.55]
/** Where he stands up: a step aft of the bed, def metres. */
export const HELM_STEP_OFF: V3 = [0, 3.347, -25.4]
/** How near the bed his feet must be to take the helm, m. */
export const HELM_REACH_M = 1.6
/** Back at dock 3: her position within this of the berth, slower than this, and he may leave. */
export const DOCK_CAPTURE = { distM: 3, speedMps: 1 } as const
/** In the station: no floor; the speed cap's ground [proposal] 1 km under the station; mounts in the station frame. */
export const STATION_PILOT: PilotWhere = { floorY: null, groundY: -1000, mountsInCraft: false }
export const HELM_POINT_ID = 'tern-helm'
/** The console's sail button (`pilot_sailButton`, def metres; a test holds it to the draft): raises / folds the sails. */
export const SAIL_BUTTON: V3 = [-1.0189, 4.388, -29.8]
/** Its reach, flat, m: walked round the bed's right side he stands 2.4 m from it (the bed blocks the left). [proposal] */
export const SAIL_REACH_M = 2.8
export const SAIL_POINT_ID = 'tern-sails'
/** The draft's `sailButton` cue (`YACHT_TERN_DRAFT_CUES`; a test holds it to the draft), for its sound. */
export const SAIL_CUE: Cue = { name: 'sailButton', parts: ['pilot_sailButton'], on: 'use', sound: 'siren', seconds: 1, toggle: 'sails' }
/** At the helm, 1 raises / folds the sails (owner 2026-12-08: "sails 1?" → "Yes, add 1"); on foot, the console's button. */
export const SAIL_KEY = '1'
/** At the helm, landed (H4.5): the interact key steps him out. */
export const STEP_OUT_PROMPT = 'Step out'
/** Landed on the sea: he stays aboard (owner 2026-12-13, "Yes, both"). */
export const WATER_PROMPT = 'Water: land on ground to step out'
export const HELM_HINT = 'W/S/A/D thrust · Shift up · C down · V to the planet (levels her; land holding V) · mouse turn · G autopilot · 1 sails · landed or back at dock 3 to leave'
/** Back from the orbit view where the lock is refused: the mouse waits for a click (owner 2026-12-13: "Click to steer"). */
export const CLICK_TO_STEER = 'Click to steer'
/** V held out of every planet's SOI (H4.6): there is no planet to descend to. */
export const NO_PLANET_LINE = 'V: no planet near'
/** Held: thrust toward the planet's centre (owner 2026-12-12: "add a descend-to-planet key to the helm"). */
export const DESCEND_KEY = 'v'

/** A def point in the station frame at the berth. */
export function atBerth(p: readonly number[]): Vector3 {
  const pose = ternBerthPose()
  return new Vector3(...(p as V3)).applyQuaternion(new Quaternion(...pose.quaternion)).add(new Vector3(...pose.position))
}

/** Is a craft at `position` moving at `speed` back at its berth (`berth`, the pose's position)? */
export const backAtBerth = (position: Vector3, speed: number, berth: Vector3 = new Vector3(...ternBerthPose().position)) =>
  position.distanceTo(berth) <= DOCK_CAPTURE.distM && speed <= DOCK_CAPTURE.speedMps

export class TernHelm {
  pilot: BenchPilot | undefined
  /** PLAN S4 H4.6: one descent view per planet; the one she is locked to draws and holds her ground. */
  views: PlanetViews | undefined
  /** PLAN S4 H4.3: the surface's tiles under her on the way down: the planet's she is locked to (H4.6). */
  get descent(): DescentView | undefined {
    return this.views?.active
  }
  /** PLAN S4 H4.5: him out of her, landed (made the first time he steps out). */
  ashore: TernAshore | undefined
  private descentLoad: Promise<void> | undefined
  /** The mouse waits for a click before it steers her (set by the station scene from its pointer look). */
  steerPaused: () => boolean = () => false
  private readonly keys = new Set<string>()
  /** The orbit view is showing: her keys rest. */
  private watching = false
  private readonly onDown = (e: KeyboardEvent) => this.onKey(e, true)
  private readonly onUp = (e: KeyboardEvent) => this.onKey(e, false)
  /** Away from the window the keyups are lost: every key counts as let go (review of the arming: a stuck Shift). */
  private readonly onBlur = () => {
    this.keys.clear()
    if (this.held && this.pilot && !this.watching) (this.pilot.vertical = 0), (this.pilot.descend = false)
  }

  constructor(
    private readonly layer: StationLayer,
    private readonly keySource: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> = window,
  ) {
    keySource.addEventListener('keydown', this.onDown as EventListener)
    keySource.addEventListener('keyup', this.onUp as EventListener)
    keySource.addEventListener('blur', this.onBlur)
  }

  get held(): boolean {
    return this.layer.vehicleHeld
  }

  /** At the helm and back at dock 3: he may stand up. */
  get docked(): boolean {
    const p = this.pilot
    if (!this.held || !p) return true
    return backAtBerth(p.craft.position, p.relSpeed) // relative to the station (H4.2: she flies in the planet's frame)
  }

  /** At the helm off the berth: her height over the ground first (H4.4 cue 1), once the ground is hers to read. */
  flyingHint(): string {
    const p = this.pilot
    const ship = p?.ship
    // between planets (H4.6) V has no planet to pull toward (owner 2026-12-13: "Nothing, line says why")
    if (p?.descend && p.where.frame && !ship?.frame) return `${NO_PLANET_LINE} · ${HELM_HINT}`
    return ship?.ground ? `${heightLine(ship.altitude, ship.landed)} · ${HELM_HINT}` : HELM_HINT
  }

  /** The interact prompt: take the helm at the bed, or the sail button; at the helm, leave (docked) or how to fly. */
  reach(feet: { x: number; y: number; z: number }): (PromptPoint & { d: number }) | undefined {
    if (!this.layer.outside.tern.loaded) return undefined
    const s = atBerth(HELM_STAND)
    const base = { id: HELM_POINT_ID, x: s.x, y: s.y, z: s.z, r: HELM_REACH_M, speaker: 'Tern', d: 0 }
    if (this.held) return { ...base, prompt: (this.steerPaused() ? `${CLICK_TO_STEER} · ` : '') + (this.docked ? 'Leave the helm' : this.pilot?.ship.landed ? (this.ashoreFor()?.overWater() ? WATER_PROMPT : STEP_OUT_PROMPT) : this.flyingHint()) }
    const near = (at: Vector3, r: number, dy: number) => {
      if (Math.abs(feet.y - at.y) > dy) return Infinity
      const d = Math.hypot(feet.x - at.x, feet.z - at.z)
      return d <= r ? d : Infinity
    }
    const bed = near(s, HELM_REACH_M, 1.5)
    const b = atBerth(SAIL_BUTTON)
    const button = near(b, SAIL_REACH_M, 2.5)
    if (button < bed) {
      const raised = this.sailsTo() === 'raised'
      return { id: SAIL_POINT_ID, x: b.x, y: b.y, z: b.z, r: SAIL_REACH_M, speaker: 'Tern', prompt: raised ? 'Fold the sails' : 'Raise the sails', d: button }
    }
    return bed < Infinity ? { ...base, prompt: 'Take the helm', d: bed } : undefined
  }

  /** The interact key on one of the helm's prompts. Returns what happened. */
  use(id: string = HELM_POINT_ID): 'took' | 'left' | 'not docked' | 'raised' | 'folded' | 'none' {
    if (id === SAIL_POINT_ID && !this.held) {
      const to = this.toggleSails() // the console's siren, as in the Forge yard
      return to === 'raised' ? 'raised' : to === 'folded' ? 'folded' : 'none'
    }
    if (!this.held) return this.take() ? 'took' : 'none'
    return this.leave() ? 'left' : 'not docked'
  }

  /** Raise or fold the sails, with the console's siren; returns the target pose. */
  toggleSails(): string | undefined {
    playCue(SAIL_CUE)
    return this.layer.outside.tern.toggleSails()
  }

  /** Where the sails are heading (the settled pose, or the change's target). */
  private sailsTo(): string {
    const st = this.layer.outside.tern.sails()
    return 'pose' in st ? st.pose : st.to
  }

  take(): boolean {
    const l = this.layer.outside.tern.loaded
    if (!l || this.held) return false
    // H4.5: back aboard her where she landed: she holds her ground, the helm resumes as he left it
    if (this.ashore?.on && this.pilot) {
      this.ashore.back()
      this.letGoFirst()
      this.layer.ternFeet = null
      this.layer.outside.close = null
      this.layer.vehicleHeld = true
      this.layer.rig.setSlot(this.pilot)
      return true
    }
    const group = l.group
    if (!this.pilot) {
      const size = new Box3().setFromObject(group).getSize(new Vector3())
      const tern = this.layer.outside.tern
      // PLAN S4 H4.2: with the world's frame tree she undocks into her planet's frame (its altitude caps her, its SOI
      // locks her), drawn in the station's; without it (tests, a bare station) she flies in the station's as before
      const sys = this.layer.system
      const l = this.layer
      // H4.6: in the star's frame, every planet a body: her SOI bands hand her from one planet to the next; H4.6b: the
      // moons too, her bands nested (leaving a moon hands her back to its planet); the star keeps her out (its keep)
      const where = sys ? { ...STATION_PILOT, frame: stationInSystem(sys.frames, l.spec.id, sys.frames.bodies, () => l.time.t, sys.star) } : STATION_PILOT
      this.pilot = new BenchPilot(group, Math.max(size.x, size.z), () => speedClass({ sails: tern.sails() }), where)
    }
    this.attachDescent()
    // no smash reset: a contact without V leaves her landed where she touched (owner 2026-12-13, flying f9517e8:
    // "attempting to launch from eartch teleported me to dock. remove the tp for now"; was "Wreck, back to dock")
    this.pilot.ship.vel.set(0, 0, 0)
    this.pilot.engage()
    this.letGoFirst()
    this.layer.setTernWalk(false)
    this.layer.vehicleHeld = true
    this.layer.exteriorOnly = true
    this.layer.figure.group.visible = false
    this.layer.rig.setSlot(this.pilot)
    return true
  }

  /**
   * Back at dock 3: she snaps to the berth, her decks return, he stands a step aft of the bed. Landed (H4.5): he steps
   * out onto the ground at the foot of her starboard board. Anywhere else he stays.
   */
  leave(): boolean {
    const p = this.pilot
    if (!this.held || !p) return false
    if (!this.docked) return this.stepOut()
    const pose = ternBerthPose()
    p.ship.vel.set(0, 0, 0)
    p.autopilot = 'off'
    p.craft.position.set(...pose.position)
    p.craft.quaternion.set(...pose.quaternion)
    p.craft.updateMatrixWorld(true)
    this.layer.setTernWalk(true)
    const at = atBerth(HELM_STEP_OFF)
    const ahead = atBerth(HELM_STAND).sub(at).setY(0).normalize()
    this.layer.walker.placeAt({ x: at.x, y: at.y, z: at.z }, { x: ahead.x, y: 0, z: ahead.z })
    this.layer.vehicleHeld = false
    this.layer.exteriorOnly = false
    this.layer.figure.group.visible = true
    this.layer.rig.setSlot(this.layer.pawn)
    return true
  }

  /** H4.5: the step-out controller, once the descent view and her draft exist. */
  private ashoreFor(): TernAshore | undefined {
    const view = this.descent
    const l = this.layer.outside.tern.loaded
    // one per planet's view (H4.6): landed on the next planet he steps out onto its ground
    if (this.ashore && this.ashore.view !== view && !this.ashore.on) this.ashore = undefined
    if (!this.ashore && view && l && this.pilot) this.ashore = new TernAshore(view, this.pilot, l.def, l.doors, () => this.layer.outside.tern.sparPose())
    return this.ashore
  }

  /** H4.5: out of her onto the ground, landed only, not over water; the station's rig takes the surface chase. */
  private stepOut(): boolean {
    const p = this.pilot
    const view = this.descent
    const l = this.layer.outside.tern.loaded
    const ashore = this.ashoreFor()
    if (!p?.ship.landed || !view || !l || !ashore || ashore.overWater()) return false
    p.autopilot = 'off'
    p.release()
    if (!ashore.out()) return false
    this.layer.ternFeet = () => atBerth(ashore.feetInDef().toArray())
    this.layer.vehicleHeld = false // his keys walk him; the near pass still draws (it reads `ashore`)
    this.layer.outside.close = ashore.closePass // her hull and his body in a pass of their own
    this.layer.rig.setSlot(ashore)
    return true
  }

  /**
   * H4.3: with the world's frame tree and session, the surface part (the world's, shared with the surface scene and
   * built with the same figure) draws its tiles under her through the station's near pass. Once per helm.
   */
  private attachDescent(): void {
    const sys = this.layer.system
    const world = currentWorld()
    const pilot = this.pilot
    if (!sys || !world || !pilot?.where.frame || this.descentLoad) return
    const l = this.layer
    this.descentLoad = (async () => {
      const { subjectFigure } = await import('@/characters/figure')
      if (this.disposed) return
      // H4.4: her hull for touchdown, from her mount as drawn (the stowed boards left out)
      const group = l.outside.tern.loaded?.group
      // H4.6: each planet's surface is the world's part for it, asked for when she first locks to that planet
      const source = (i: number) => surfacePart(world, subjectFigure, i).then((p) => p.layer)
      this.views = new PlanetViews(pilot, sys.frames, l.spec.id, source, () => l.simTime, group ? hullPoints(group) : undefined)
      const views = this.views
      await views.load(l.spec.parent.id)
      if (this.disposed) return
      // the boards down only when landed (owner 2026-12-08), here and in the orbit view's copy; set at the step, not
      // the render (review of H4.4: a view that does not render left them stale)
      ternNode(sys.frames, l.spec.id).height = () => pilot.ship.altitude // the orbit view's height tag (H4.4 cue 3)
      pilot.onLanded = (landed) => {
        l.outside.tern.setGrounded(landed)
        ternNode(sys.frames, l.spec.id).grounded = landed
      }
      // the station scene's sky and sun from the planet she is under (review of H4.6: planet-a's over planet-b)
      l.skyPlanet = (t, out) => {
        const id = views.planetId
        if (!id) return false
        sys.frames.pose(id, t, out)
        return true
      }
      l.nearPass = (renderer, eye) => {
        const view = views.active
        if (!view || (!l.vehicleHeld && !this.ashore?.on)) return
        view.update(eye)
        view.render(renderer, eye)
      }
    })().catch((e) => console.warn('[tern helm] no descent view:', e))
  }

  private disposed = false

  dispose = (): void => {
    this.disposed = true
    if (this.ashore?.on) this.layer.outside.close = null
    this.ashore?.back()
    if (this.views) (this.layer.nearPass = null), (this.layer.skyPlanet = null)
    if (this.views && this.layer.system) ternNode(this.layer.system.frames, this.layer.spec.id).height = undefined
    this.views?.dispose()
    this.keySource.removeEventListener('keydown', this.onDown as EventListener)
    this.keySource.removeEventListener('keyup', this.onUp as EventListener)
    this.keySource.removeEventListener('blur', this.onBlur)
    this.pilot?.dispose()
  }

  /**
   * The view went out to orbit (`true`) or came back in: outside her keys rest and a held climb stops; back in the
   * keys still down wait to be let go (owner 2026-12-13, "New line after Tab"; was: resume, review of the frame-tree commit).
   */
  watch(outside: boolean): void {
    this.watching = outside
    if (!this.pilot) return
    if (outside) (this.pilot.vertical = 0), (this.pilot.descend = false)
    // back in: the keys still down wait to be let go, as on taking the helm (owner 2026-12-13, "New line after Tab")
    else if (this.held) this.letGoFirst()
    else (this.pilot.vertical = 0), (this.pilot.descend = false)
  }

  /**
   * A fresh hold of the helm: the keys he walked or ran in with (Shift is his run) stay his until he lets them go
   * (owner 2026-12-13: "I was using shift as run on ship and it does lift instead and I hadnt noticed").
   */
  private letGoFirst(): void {
    const p = this.pilot!
    p.vertical = this.climb()
    p.descend = this.keys.has(DESCEND_KEY)
    // each key on its own: Shift and C down together net to 0 (review); the orbit view zeroes `vertical` but not `keys`
    p.holdUntilLetGo(() => this.keys.has('shift') || this.keys.has('c') || this.keys.has(DESCEND_KEY))
  }

  private climb(): number {
    return (this.keys.has('shift') ? 1 : 0) - (this.keys.has('c') ? 1 : 0)
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    const k = e.key.toLowerCase()
    if (down) this.keys.add(k)
    else this.keys.delete(k)
    const p = this.pilot
    if (!this.held || !p || this.watching) return
    p.vertical = this.climb()
    p.descend = this.keys.has(DESCEND_KEY)
    if (down && k === 'g' && !e.repeat) p.toggleAutopilot()
    if (down && k === SAIL_KEY && !e.repeat) this.toggleSails() // owner 2026-12-08: "Yes, add 1"
  }
}

/** The helm's prompt among the others: at the helm it is the only one; at the bed the nearest wins. */
export function withTernHelm(helm: TernHelm, o: InteractionOptions): InteractionOptions {
  let last: { id: string } | undefined
  return {
    ...o,
    point: () => {
      const out = helm.ashore?.on ? helm.ashore : undefined // H4.5: out of her, only her prompts (his feet as at the berth)
      const own = helm.reach(out ? atBerth(out.feetInDef().toArray()) : o.feet())
      if (out) return (last = own) as ReturnType<InteractionOptions['point']>
      if (helm.held) return (last = own) as ReturnType<InteractionOptions['point']>
      const other = o.point()
      last = !own ? other : !other || own.d < other.d ? own : other
      return last as ReturnType<InteractionOptions['point']>
    },
    usePoint: () => {
      if (last?.id !== HELM_POINT_ID && last?.id !== SAIL_POINT_ID) return o.usePoint()
      const r = helm.use(last.id)
      o.story.say(`tern helm: ${r}`)
    },
  }
}
