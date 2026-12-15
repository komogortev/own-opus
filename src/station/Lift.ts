/**
 * The lift, decks 0 → 1 (station slice 2, EPISODES-ARCHITECTURE §4): a minimal kinematic platform in the
 * shaft (`SECTOR.lift`, door gap `LIFT_DOOR` on the north face of both decks). An automatic shuttle
 * [proposal 2026-12-02: no call buttons]: doors open at a deck for `dwellS`, close, the car travels,
 * doors open at the other deck. NPCs and the player ride it the same way: any walker handed to
 * `step()` that stands on the car is carried by the car's displacement before its own KCC step.
 *
 * Physics: the car floor and one door slab per deck are parentless colliders in the interior world
 * (default groups: every mover sees them). Each change calls `world.updateSceneQueries()`; character
 * capsules are filtered out of every query (`WORLD_QUERY_GROUPS`), so that refresh never leaves a
 * stale capsule behind as an obstacle.
 *
 * Doors never close on a body: while any walker stands in the doorway of the open deck, the doors
 * hold (a real lift's door sensor), and a closing door reopens.
 *
 * Access (owner O74, 2026-12-05, answers Q31 and replaces the O58 bar + toast): "he may get into the lift, but lift will
 * not activate … no need to block him physically". Nothing stops him at the doors. While a body that `stopsLift` (the
 * player's walker sets it, `StationLayer`) stands on the car, the car does not leave: when its dwell runs out the doors
 * stay open, and a closing door reopens. The first time it waits for him at a boarding it calls `onHeld(deck)` (the
 * scene has the receptionist say he cannot leave, O73); it re-arms once he is off the car. Staff and visitors ride as
 * before whenever he is not inside.
 */
import { RAPIER } from '@/vendor/physics'
import type { KccWalker } from '@/player/KccWalker'
import { LIFT_DOOR, LIFT_REAR_DECKS, SECTOR, deckFloorY } from './sectorLayout'

export type LiftPhase = 'open' | 'closing' | 'moving' | 'opening'

export interface LiftOptions {
  /** Decks served, bottom first. */
  decks: [number, number]
  /** Car speed, m/s. */
  speed: number
  /** Doors fully open at a deck for this long, s. */
  dwellS: number
  /** Door open/close time, s. */
  doorS: number
  /** Deck the car starts at. */
  startDeck: number
  /** Bodies per trip (boarding pawns reserve a place). [proposal] 10 ≈ 13.7 m² / 1.5 m² per person, rounded up. */
  capacity: number
}

export const LIFT_DEFAULTS: LiftOptions = { decks: [0, 1], speed: 1.5, dwellS: 8, doorS: 1.2, startDeck: 0, capacity: 10 }

const WALL_IN = SECTOR.wall / 2
const CAR_THICK = 0.3

/** Inner footprint of the car (inside the shaft walls), station-local m. */
export const LIFT_CAR = {
  x0: SECTOR.lift.x0 + WALL_IN,
  x1: SECTOR.lift.x1 - WALL_IN,
  z0: SECTOR.lift.z0 + WALL_IN,
  z1: SECTOR.lift.z1 - WALL_IN,
}
/** The door plane (shaft north face), z. */
export const LIFT_DOOR_Z = SECTOR.lift.z1
/** The second door's plane on `LIFT_REAR_DECKS` (shaft south face), z (owner 2026-12-08: "both sides doors on underdock floor"). */
export const LIFT_REAR_DOOR_Z = SECTOR.lift.z0
/** Where a body waits for the lift / steps out at each deck: in front of the door, feet height added by the caller. */
export const LIFT_FRONT = { x: 0, z: SECTOR.lift.z1 + 1.5 }
/** Place `i` in the queue outside a deck's door: rows of four, 0.9 m apart, from `LIFT_FRONT` away from the door. */
export function queueSlot(i: number): { x: number; z: number } {
  return { x: LIFT_FRONT.x + ((i % 4) - 1.5) * 0.9, z: LIFT_FRONT.z + Math.floor(i / 4) * 0.9 }
}

/** Inside the car, standing room (x, z) for slot `i` (a 3 × 3 grid + centre, then repeats). */
export function liftSlot(i: number): { x: number; z: number } {
  const cx = (LIFT_CAR.x0 + LIFT_CAR.x1) / 2
  const cz = (LIFT_CAR.z0 + LIFT_CAR.z1) / 2
  const k = i % 10
  if (k === 9) return { x: cx, z: cz }
  return { x: cx + ((k % 3) - 1) * 1.0, z: cz - 0.1 + (Math.floor(k / 3) - 1) * 0.9 }
}

export class Lift {
  readonly opts: LiftOptions
  /** Car floor top, station-local y. */
  carY: number
  /** The deck the car is at, or travelling to. */
  deck: number
  phase: LiftPhase = 'open'
  /** 0 = shut, 1 = fully open (doors at `deck`). */
  door = 1
  /** Time left fully open before closing, s. */
  openLeft: number
  /** Trips completed (arrivals). */
  trips = 0
  /** Bodies that rode a trip (counted on arrival). */
  carried = 0
  /** Body ids holding a place for the current boarding window. */
  readonly reserved = new Set<string>()
  /** Places held in the queue outside each deck's door: body id → `queueSlot` index. */
  private readonly queues = new Map<number, Map<string, number>>()
  /** Set false to freeze the car (known positive: no lift ride). */
  enabled = true
  /** The car would have left `deck` but a body that `stopsLift` (him) is inside: once per boarding (O74). */
  onHeld: ((deck: number) => void) | null = null

  private readonly world: RAPIER.World
  private readonly car: RAPIER.Collider
  private readonly doors: RAPIER.Collider[]
  /** The south door slabs, one per deck in `LIFT_REAR_DECKS` that this lift serves (null elsewhere). */
  private readonly rearDoors: (RAPIER.Collider | null)[]
  /** Bodies that held the car at this boarding (re-armed once they are off the car). */
  private readonly told = new Set<KccWalker>()
  /** `go()` asked for a trip: leave as soon as the doors can shut. */
  private sendNow = false
  private disposed = false
  private readonly riders = new Set<KccWalker>()

  constructor(world: RAPIER.World, opts: Partial<LiftOptions> = {}) {
    this.opts = { ...LIFT_DEFAULTS, ...opts }
    this.world = world
    this.deck = this.opts.startDeck
    this.carY = deckFloorY(this.deck)
    this.openLeft = this.opts.dwellS
    const c = LIFT_CAR
    this.car = world.createCollider(
      RAPIER.ColliderDesc.cuboid((c.x1 - c.x0) / 2, CAR_THICK / 2, (c.z1 - c.z0) / 2).setTranslation((c.x0 + c.x1) / 2, this.carY - CAR_THICK / 2, (c.z0 + c.z1) / 2),
    )
    // One door slab per deck, in the wall's plane across the gap; disabled = open.
    this.doors = this.opts.decks.map((d) =>
      world.createCollider(RAPIER.ColliderDesc.cuboid(LIFT_DOOR / 2, 1.5, WALL_IN).setTranslation(0, deckFloorY(d) + 1.5, LIFT_DOOR_Z)),
    )
    this.rearDoors = this.opts.decks.map((d) =>
      LIFT_REAR_DECKS.includes(d) ? world.createCollider(RAPIER.ColliderDesc.cuboid(LIFT_DOOR / 2, 1.5, WALL_IN).setTranslation(0, deckFloorY(d) + 1.5, LIFT_REAR_DOOR_Z)) : null,
    )
    this.syncDoors()
    world.updateSceneQueries()
  }

  /**
   * He pressed the interact key in the car (owner 2026-12-07: "from the underdeck, we have an elevator, functioning
   * elevator on pressing E"): the car leaves for the other deck now, his presence no longer holding it (O74's hold stays
   * for a car he only stands in). False while it is already on its way.
   */
  go(): boolean {
    if (this.phase !== 'open' && this.phase !== 'opening') return false
    this.sendNow = true
    return true
  }

  /** The deck a trip from here would go to. */
  get otherDeck(): number {
    return this.deck === this.opts.decks[0] ? this.opts.decks[1] : this.opts.decks[0]
  }

  /** Car stopped at `deck` with the doors fully open. */
  isOpenAt(deck: number): boolean {
    return this.phase === 'open' && this.deck === deck
  }

  /** A body may start boarding at `deck` now (doors open, ≥ `minLeft` s left, a free place). */
  canBoard(deck: number, id: string, minLeft = 3): boolean {
    return this.isOpenAt(deck) && this.openLeft >= minLeft && (this.reserved.has(id) || this.reserved.size < this.opts.capacity)
  }

  reserve(id: string): void {
    this.reserved.add(id)
  }

  release(id: string): void {
    this.reserved.delete(id)
    this.leaveQueue(id)
  }

  /** The body's place outside `deck`'s door: the one it holds, else the lowest free one. */
  joinQueue(deck: number, id: string): number {
    let q = this.queues.get(deck)
    if (!q) this.queues.set(deck, (q = new Map()))
    let i = q.get(id)
    if (i === undefined) {
      const taken = new Set(q.values())
      for (i = 0; taken.has(i); ) i++
      q.set(id, i)
    }
    return i
  }

  leaveQueue(id: string): void {
    for (const q of this.queues.values()) q.delete(id)
  }

  /** (x, z) over the car floor (with `margin` inward), and feet within 0.5 m above it. */
  onCar(x: number, feetY: number, z: number, margin = 0): boolean {
    const c = LIFT_CAR
    return x > c.x0 + margin && x < c.x1 - margin && z > c.z0 + margin && z < c.z1 - margin && feetY > this.carY - 0.15 && feetY < this.carY + 0.5
  }

  /** A body in a doorway of `deck` (its capsule within reach of a door plane, across the gap; both faces on deck 0). */
  inDoorway(x: number, feetY: number, z: number, deck: number): boolean {
    const near = (plane: number) => Math.abs(z - plane) < 0.55
    return Math.abs(x) < LIFT_DOOR / 2 + 0.4 && (near(LIFT_DOOR_Z) || (LIFT_REAR_DECKS.includes(deck) && near(LIFT_REAR_DOOR_Z))) && Math.abs(feetY - deckFloorY(deck)) < 1
  }

  /**
   * One fixed step, BEFORE the walkers' own steps: advances the shuttle and carries every walker in
   * `walkers` standing on the car by the car's displacement.
   */
  step(dt: number, walkers: readonly KccWalker[]): void {
    const o = this.opts
    let dy = 0
    let changed = false
    const feet = (w: KccWalker) => w.position.y - w.footOffset
    const blocked = () => {
      for (const w of walkers) if (this.inDoorway(w.position.x, feet(w), w.position.z, this.deck)) return true
      return false
    }
    // O74: him on the car (doors open at its deck) keeps it there.
    const holder = () => walkers.find((w) => w.mover.stopsLift && this.onCar(w.position.x, feet(w), w.position.z))
    for (const w of this.told) if (!walkers.includes(w) || !this.onCar(w.position.x, feet(w), w.position.z)) this.told.delete(w)
    switch (this.phase) {
      case 'open':
        if (!this.enabled) break
        this.openLeft -= dt
        if (this.openLeft <= 0 || this.sendNow) {
          const h = this.sendNow ? undefined : holder()
          if (h) {
            this.openLeft = 0.5
            if (!this.told.has(h)) {
              this.told.add(h)
              this.onHeld?.(this.deck)
            }
          } else if (blocked()) this.openLeft = 0.5
          else {
            this.phase = 'closing'
            this.reserved.clear()
          }
        }
        break
      case 'closing':
        if (blocked() || (!this.sendNow && holder())) {
          this.phase = 'opening'
          break
        }
        this.door = Math.max(0, this.door - dt / o.doorS)
        if (this.door === 0) {
          this.syncDoors()
          changed = true
          this.riders.clear()
          for (const w of walkers) if (this.onCar(w.position.x, feet(w), w.position.z)) this.riders.add(w)
          this.deck = this.deck === o.decks[0] ? o.decks[1] : o.decks[0]
          this.phase = 'moving'
          this.sendNow = false
        }
        break
      case 'moving': {
        const target = deckFloorY(this.deck)
        const step = Math.sign(target - this.carY) * Math.min(Math.abs(target - this.carY), o.speed * dt)
        dy = step
        this.carY += step
        changed = true
        if (Math.abs(target - this.carY) < 1e-9) {
          this.carY = target
          this.phase = 'opening'
          this.trips++
          this.carried += this.riders.size
        }
        break
      }
      case 'opening': {
        const wasShut = this.door === 0
        this.door = Math.min(1, this.door + dt / o.doorS)
        if (wasShut) {
          this.syncDoors()
          changed = true
        }
        if (this.door === 1) {
          this.phase = 'open'
          this.openLeft = o.dwellS
        }
        break
      }
    }
    if (dy !== 0) {
      const c = LIFT_CAR
      this.car.setTranslation({ x: (c.x0 + c.x1) / 2, y: this.carY - CAR_THICK / 2, z: (c.z0 + c.z1) / 2 })
      // Carry: every body standing on the car moves with it (before its own KCC step lands it on the car top).
      for (const w of walkers) if (this.onCar(w.position.x, feet(w) + (dy > 0 ? dy : 0), w.position.z)) w.position.y += dy
    }
    if (changed) this.world.updateSceneQueries()
  }

  /** Doors are solid while not fully open at the car's deck; the other deck's door is always shut. */
  private syncDoors(): void {
    this.opts.decks.forEach((d, i) => {
      const shut = !(d === this.deck && this.door > 0 && this.phase !== 'moving')
      this.doors[i].setEnabled(shut)
      this.rearDoors[i]?.setEnabled(shut)
    })
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.world.removeCollider(this.car, false)
    for (const d of this.doors) this.world.removeCollider(d, false)
    for (const d of this.rearDoors) if (d) this.world.removeCollider(d, false)
  }
}
