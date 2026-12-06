/**
 * The public elevator across decks 1–3 (interior round 2, owner playthrough notes 2026-12-05: "elevator across the
 * floors … near the cafe, between the cafe and the park"). The café is the minibar (`mini`, (−12, −45), O61: "a small
 * open café") and the park is the hall garden under the atrium (`venueDressings.ts` `street`), so the shaft stands at
 * (−14..−10, −30..−26), its door on the north face looking at the park `[inferred]` (Q160).
 *
 * A glass shaft (sector boxes, `elevatorShaft.ts`): it collides, reads see-through to sight, and closes its cells on every
 * deck's NPC grid (the slabs of decks 2 and 3 have a hole there, so no floor cell is open inside; the walls close the
 * rest). NPCs never ride it (the stairs and the old lift are their portals): it is his, called by the interact key.
 *
 * The car is a kinematic floor collider like the old lift's (`Lift.ts`), with one door slab per deck that is solid
 * unless the doors stand open at that deck. Bodies on the car are carried by its displacement before their own KCC
 * step. Doors never close on a body in the doorway. At rest the doors stay shut; a call opens them.
 *
 * Interact (`game/interiorPoints.ts`): outside a door, "Call the elevator" brings the car and opens it; inside the car,
 * "Choose a floor" asks which deck (a choice dialog; the answer comes back through `answer`). Deck 3 is served only
 * while its stair gates are open (`serves`), so the lift never lets him past a gate the director keeps shut.
 */
import { RAPIER } from '@/vendor/physics'
import type { KccWalker } from '@/player/KccWalker'
import type { ChoicePresentedPayload } from '@/narrative/engine/types'
import { deckFloorY } from './sectorLayout'
import { ELEVATOR, ELEVATOR_CAR, ELEVATOR_DOOR, ELEVATOR_WALL as T } from './elevatorShaft'

export { ELEVATOR, ELEVATOR_CAR, ELEVATOR_DOOR, ELEVATOR_FRONT, ELEVATOR_HOLE, elevatorBoxes } from './elevatorShaft'

const CAR_THICK = 0.3
export const ELEVATOR_CHOICE = 'lift:'
/** What each deck is, for the floor question `[proposal]`. */
export const DECK_NAMES: Readonly<Record<number, string>> = { 1: 'Deck 1, the park', 2: 'Deck 2, the quarters', 3: 'Deck 3, the terrace' }


export type ElevatorPhase = 'idle' | 'opening' | 'open' | 'closing' | 'moving'

export interface ElevatorOptions {
  /** Car speed, m/s. */
  speed: number
  /** Doors fully open for this long before closing, s. */
  dwellS: number
  doorS: number
  startDeck: number
  /** The car may stop at `deck` now (deck 3 only while its gates are open). Default: every deck. */
  serves: (deck: number) => boolean
}

export const ELEVATOR_DEFAULTS: ElevatorOptions = { speed: 2, dwellS: 6, doorS: 1.0, startDeck: 1, serves: () => true }

export class PublicElevator {
  readonly opts: ElevatorOptions
  carY: number
  /** The deck the car is at, or travelling to. */
  deck: number
  phase: ElevatorPhase = 'idle'
  /** 0 shut .. 1 open (at `deck`). */
  door = 0
  openLeft = 0
  trips = 0
  /** Walkers carried on the last moving step (tests). */
  carriedLast = 0
  private target: number | null = null
  private readonly world: RAPIER.World
  private readonly car: RAPIER.Collider
  private readonly doors: RAPIER.Collider[]
  private disposed = false

  constructor(world: RAPIER.World, opts: Partial<ElevatorOptions> = {}) {
    this.opts = { ...ELEVATOR_DEFAULTS, ...opts }
    this.world = world
    this.deck = this.opts.startDeck
    this.carY = deckFloorY(this.deck)
    const c = ELEVATOR_CAR
    this.car = world.createCollider(
      RAPIER.ColliderDesc.cuboid((c.x1 - c.x0) / 2, CAR_THICK / 2, (c.z1 - c.z0) / 2).setTranslation((c.x0 + c.x1) / 2, this.carY - CAR_THICK / 2, (c.z0 + c.z1) / 2),
    )
    this.doors = ELEVATOR.decks.map((d) =>
      world.createCollider(RAPIER.ColliderDesc.cuboid(ELEVATOR.door / 2, ELEVATOR.doorH / 2, T / 2).setTranslation(ELEVATOR_DOOR.x, deckFloorY(d) + ELEVATOR.doorH / 2, ELEVATOR_DOOR.z - T / 2)),
    )
    this.syncDoors()
    world.updateSceneQueries()
  }

  /** The deck of `feetY` if the shaft opens on it, else undefined. */
  static deckOf(feetY: number): number | undefined {
    return ELEVATOR.decks.find((d) => Math.abs(feetY - deckFloorY(d)) < 1)
  }

  /** (x, z) over the car floor, feet within 0.5 m of it. */
  onCar(x: number, feetY: number, z: number, margin = 0): boolean {
    const c = ELEVATOR_CAR
    return x > c.x0 + margin && x < c.x1 - margin && z > c.z0 + margin && z < c.z1 - margin && feetY > this.carY - 0.15 && feetY < this.carY + 0.5
  }

  inDoorway(x: number, feetY: number, z: number, deck: number): boolean {
    return Math.abs(x - ELEVATOR_DOOR.x) < ELEVATOR.door / 2 + 0.4 && Math.abs(z - ELEVATOR_DOOR.z) < 0.6 && Math.abs(feetY - deckFloorY(deck)) < 1
  }

  /** Doors (partly) open at `deck`. */
  isOpenAt(deck: number): boolean {
    return this.deck === deck && this.phase !== 'moving' && this.phase !== 'idle' && this.door > 0
  }

  /** Bring the car to `deck` and open there. False when the deck is not served now. */
  call(deck: number): boolean {
    if (!ELEVATOR.decks.includes(deck) || !this.opts.serves(deck)) return false
    if (this.phase === 'moving') {
      if (this.deck !== deck) this.target = deck
      return true
    }
    if (this.deck === deck && this.target === null) {
      if (this.phase === 'idle' || this.phase === 'closing') this.phase = 'opening'
      else if (this.phase === 'open') this.openLeft = this.opts.dwellS
      return true
    }
    this.target = deck
    if (this.phase === 'idle') this.depart()
    else if (this.phase !== 'closing') this.phase = 'closing'
    return true
  }

  private depart(): void {
    if (this.target === null) return
    this.deck = this.target
    this.target = null
    this.phase = 'moving'
  }

  /** Every served deck but the one the car is at. */
  destinations(): number[] {
    return ELEVATOR.decks.filter((d) => d !== this.deck && this.opts.serves(d))
  }

  /** The floor question asked inside the car: the destinations, then "Stay". */
  floorQuestion(): ChoicePresentedPayload {
    const decks = this.destinations()
    return {
      choiceId: `${ELEVATOR_CHOICE}${decks.join(',')}`,
      speakerId: 'Elevator',
      prompt: 'Which floor?',
      options: [...decks.map((d, i) => ({ index: i, text: DECK_NAMES[d] ?? `Deck ${d}` })), { index: decks.length, text: 'Stay' }],
    }
  }

  /** A floor-question answer (`choiceRouter`): true when it was this lift's question. */
  answer(choiceId: string, option: number): boolean {
    if (!choiceId.startsWith(ELEVATOR_CHOICE)) return false
    const decks = choiceId.slice(ELEVATOR_CHOICE.length).split(',').filter(Boolean).map(Number)
    const d = decks[option]
    if (d !== undefined) this.call(d)
    return true
  }

  /** One fixed step, before the walkers' own: doors, travel, and the carry. */
  step(dt: number, walkers: readonly KccWalker[]): void {
    const o = this.opts
    const feet = (w: KccWalker) => w.position.y - w.footOffset
    const blocked = () => walkers.some((w) => this.inDoorway(w.position.x, feet(w), w.position.z, this.deck))
    let dy = 0
    let changed = false
    switch (this.phase) {
      case 'idle':
        break
      case 'opening': {
        if (this.door === 0) changed = true
        this.door = Math.min(1, this.door + dt / o.doorS)
        if (this.door === 1) {
          this.phase = 'open'
          this.openLeft = o.dwellS
        }
        break
      }
      case 'open':
        this.openLeft -= dt
        if ((this.target !== null || this.openLeft <= 0) && !blocked()) this.phase = 'closing'
        else if (this.openLeft <= 0) this.openLeft = 0.5
        break
      case 'closing':
        if (blocked()) {
          this.phase = 'opening'
          break
        }
        this.door = Math.max(0, this.door - dt / o.doorS)
        if (this.door === 0) {
          changed = true
          if (this.target !== null) this.depart()
          else this.phase = 'idle'
        }
        break
      case 'moving': {
        const target = deckFloorY(this.deck)
        const s = Math.sign(target - this.carY) * Math.min(Math.abs(target - this.carY), o.speed * dt)
        dy = s
        this.carY += s
        changed = true
        if (Math.abs(target - this.carY) < 1e-9) {
          this.carY = target
          this.trips++
          if (this.target !== null) this.depart()
          else this.phase = 'opening'
        }
        break
      }
    }
    if (changed) this.syncDoors()
    if (dy !== 0) {
      const c = ELEVATOR_CAR
      this.car.setTranslation({ x: (c.x0 + c.x1) / 2, y: this.carY - CAR_THICK / 2, z: (c.z0 + c.z1) / 2 })
      this.carriedLast = 0
      for (const w of walkers)
        if (this.onCar(w.position.x, feet(w) + (dy > 0 ? dy : 0), w.position.z)) {
          w.position.y += dy
          this.carriedLast++
        }
    }
    if (changed) this.world.updateSceneQueries()
  }

  /** A deck's door slab is solid unless the doors are (partly) open at that deck. */
  private syncDoors(): void {
    ELEVATOR.decks.forEach((d, i) => this.doors[i].setEnabled(!(d === this.deck && this.door > 0 && this.phase !== 'moving')))
  }

  /** Door slab solid at `deck` (tests). */
  doorSolid(deck: number): boolean {
    return this.doors[ELEVATOR.decks.indexOf(deck)].isEnabled()
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.world.removeCollider(this.car, false)
    for (const d of this.doors) this.world.removeCollider(d, false)
  }
}
