/**
 * The world hub's experience contract (horizon H1 step 2, design `docs/plans/world-hub-experiences.md`; this
 * contract's own note: `docs/plans/experience-contract.md`).
 *
 * The world (frames, clock, ship, places) is always mounted. An experience (the Mozart game, the Sunjammer race) is a
 * bounded package mounted on a trigger and disposed on exit:
 *
 *   enter(world, anchor)  → the host has locked the anchor place; the experience may run on a local clock window
 *   exit(reason)          → done | cancelled; the experience returns its result, the host writes it to the world save
 *                           and disposes everything the experience mounted through its scope
 *
 * This file is three-free and imports nothing (a guard test reads it): the universe and the station must be able to
 * name an experience without loading one. The Object3D an experience hangs its geometry on reaches it as the anchor's
 * `root`, typed by the experience (`Experience<Object3D>`), never here.
 */
import { moveItem, type ItemState, type ItemWhere } from '@/inventory/items'

// ---------------------------------------------------------------------------------------------------------------------
// Results and the world save (Gap 4)
// ---------------------------------------------------------------------------------------------------------------------

export type ExitReason = 'done' | 'cancelled'

/** What an experience leaves on the world. `outcome` is the experience's own (a verdict, a race place), JSON-safe. */
export interface ExperienceResult {
  experience: string
  reason: ExitReason
  /** Universe seconds on the WORLD clock when the entry ended (the world clock is the save's time line). */
  at: number
  /** The experience's own record; absent when it was cancelled before it had one. */
  outcome?: Record<string, string | number | boolean>
}

/**
 * The world save: experience results and one-time keys. Nothing else persists (design §Gaps 4). In-memory today
 * (`MemoryWorldSave`); a persisted one implements the same interface.
 */
export interface WorldSave {
  record(result: ExperienceResult): void
  /** Every result of one experience, oldest first. */
  results(experience: string): readonly ExperienceResult[]
  /** The player holds item `key` (inventory I2: the names stayed, the meaning is the item's holder). */
  hasKey(key: string): boolean
  /** Moves item `key` to the player (granting twice keeps one item). */
  grantKey(key: string): void
  /** Every item and where it is (inventory I2). */
  items(): readonly ItemState[]
  /** Moves an item (adds a unique one not yet listed); `now` = world seconds. */
  move(item: string, where: ItemWhere, now: number): void
}

export class MemoryWorldSave implements WorldSave {
  private readonly byExperience = new Map<string, ExperienceResult[]>()
  private held: ItemState[]

  /** `items`: the seed (the station world lays the Tern key on dock 3's floor, owner 2026-12-08). */
  constructor(seed: { items?: readonly ItemState[]; now?: () => number } = {}) {
    this.held = seed.items ? seed.items.map((s) => moveItem([], s.item, s.where, s.since)[0]!) : []
    this.now = seed.now ?? (() => 0)
  }

  private readonly now: () => number

  record(result: ExperienceResult): void {
    const list = this.byExperience.get(result.experience) ?? []
    list.push({ ...result, outcome: result.outcome && { ...result.outcome } })
    this.byExperience.set(result.experience, list)
  }

  results(experience: string): readonly ExperienceResult[] {
    return this.byExperience.get(experience) ?? []
  }

  hasKey(key: string): boolean {
    return this.held.some((s) => s.item === key && s.where.holder === 'player')
  }

  grantKey(key: string): void {
    if (!this.hasKey(key)) this.move(key, { holder: 'player' }, this.now())
  }

  items(): readonly ItemState[] {
    return this.held
  }

  move(item: string, where: ItemWhere, now: number): void {
    this.held = moveItem(this.held, item, where, now)
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Clocks (Gap 3)
// ---------------------------------------------------------------------------------------------------------------------

/** The part of `UniverseTime` an experience sees: `t` universe seconds, `scale` the pace. `UniverseTime` fits it. */
export interface ClockLike {
  t: number
  scale: number
  step(realDt: number): void
}

/**
 * An experience's time. `world`: it reads the world clock, which runs on (a race in real orbit). `window`: it gets a
 * clock of its own starting at `start` (default 0) at `scale` (default 1); the world clock is held for the whole entry
 * and resumes on exit at the time it held (closes Q106: New game no longer resets the world clock).
 */
export type ClockWindow = { mode: 'world' } | { mode: 'window'; start?: number; scale?: number }

/** A clock of the experience's own (the `window` mode). */
export class LocalClock implements ClockLike {
  constructor(public t = 0, public scale = 1) {}
  step(realDt: number): void {
    if (realDt > 0 && this.scale > 0) this.t += realDt * this.scale
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Places and anchor locking
// ---------------------------------------------------------------------------------------------------------------------

export type PlaceId = string

/**
 * Who holds each place. An experience's anchor place is locked from enter to exit: no second experience mounts on it
 * and the base layer's ambient (crowd, other triggers there) leaves it alone. A lock is released only by its holder.
 */
export class PlaceLocks {
  private readonly held = new Map<PlaceId, string>()

  lock(place: PlaceId, by: string): void {
    const holder = this.held.get(place)
    if (holder !== undefined) throw new Error(`place "${place}" is locked by "${holder}"`)
    this.held.set(place, by)
  }

  unlock(place: PlaceId, by: string): void {
    const holder = this.held.get(place)
    if (holder === undefined) return
    if (holder !== by) throw new Error(`place "${place}" is locked by "${holder}", not "${by}"`)
    this.held.delete(place)
  }

  holder(place: PlaceId): string | undefined {
    return this.held.get(place)
  }

  isLocked(place: PlaceId): boolean {
    return this.held.has(place)
  }

  /** Places locked now (the exit test asserts this goes back to what it was). */
  get count(): number {
    return this.held.size
  }
}

/** Where an experience mounts: a place and a point in it (the gift shop counter, a dock), and the place's attach root. */
export interface Anchor<Root = unknown> {
  place: PlaceId
  /** A named point in the place: a staging id (`counter`), a dock id. */
  point: string
  /** What the experience attaches to (an Object3D in the game); typed by the experience. */
  root: Root
}

// ---------------------------------------------------------------------------------------------------------------------
// What an experience gets, and what it is
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Everything an experience opens goes through its scope; the host releases what is still open on exit, newest first.
 * Opening a three geometry outside it, or a listener on `window`, is a leak the exit test catches.
 */
export interface ExperienceScope {
  /** A resource with a disposer (geometry, material, DOM node, physics body). Returns an early release. */
  track(kind: string, dispose: () => void): () => void
  listen(target: EventTarget, type: string, fn: EventListener, options?: AddEventListenerOptions | boolean): () => void
  timeout(fn: () => void, ms: number): () => void
  interval(fn: () => void, ms: number): () => void
  /** One animation frame; a loop calls it again from `fn`. */
  frame(fn: (t: number) => void): () => void
  /** Whether the entry is still open (false once exit began: late callbacks check it). */
  readonly open: boolean
}

/** The world as an experience sees it for one entry. */
export interface ExperienceWorld {
  /** The world clock (`mode: 'world'`) or the experience's own window (`mode: 'window'`). */
  readonly clock: ClockLike
  /** The world save, read-only during the entry: the host writes the result on exit. */
  readonly save: Pick<WorldSave, 'results' | 'hasKey'>
  readonly scope: ExperienceScope
  /** Asks the host to end the entry (the experience is finished, or the player quit from inside it). */
  requestExit(reason: ExitReason): void
}

export interface Experience<Root = unknown> {
  readonly id: string
  readonly clock?: ClockWindow
  /** Mounts the cast, director and UI at the anchor. The anchor place is locked before this runs. */
  enter(world: ExperienceWorld, anchor: Anchor<Root>): Promise<void> | void
  /**
   * Stops and returns the result's outcome. Runs before the host releases the scope, so it may still read what it
   * mounted; it disposes anything it did not open through the scope.
   */
  exit(reason: ExitReason): Promise<ExperienceResult['outcome']> | ExperienceResult['outcome']
}

/**
 * An experience as the hub registers it: a lazy chunk. `load` is a dynamic `import()` so the bundle grows per
 * experience, not per world; the host holds the loaded module only while an entry is open.
 */
export interface ExperienceEntry<Root = unknown> {
  id: string
  title: string
  load(): Promise<{ create(): Experience<Root> }>
}

// ---------------------------------------------------------------------------------------------------------------------
// Triggers (owner 2026-12-07): the base layer's two ways in
// ---------------------------------------------------------------------------------------------------------------------

/**
 * A dialog option at an NPC, offered on every talk (the gift shop seller's "genius experience": owner correction
 * 2026-12-07, "it is always present trigger"). Choosing it mounts the experience at `anchor`.
 */
export interface DialogOptionTrigger {
  kind: 'dialog-option'
  id: string
  experience: string
  npc: string
  /** The option's line in the dialog. */
  label: string
  place: PlaceId
  point: string
}

/**
 * A proximity trigger with a one-time handover (the Sunjammer: the NPC who brought the yacht from repair mistakes the
 * player for its owner and hands over the key). The first approach offers the handover; taking it grants `key` on the
 * world save and mounts the experience. With the key held, every later approach offers entry directly.
 */
export interface HandoverTrigger {
  kind: 'handover'
  id: string
  experience: string
  npc: string
  place: PlaceId
  point: string
  /** Metres from the point within which the trigger offers. */
  radius: number
  /** The one-time key granted by the handover. */
  key: string
  /** The handover line and the later entry line. */
  handoverLabel: string
  enterLabel: string
}

export type Trigger = DialogOptionTrigger | HandoverTrigger

/** What the base layer knows about the player for trigger checks. */
export interface VisitorState {
  place: PlaceId | null
  /** Metres to each named point of the current place (absent = far). */
  distanceTo?: Readonly<Record<string, number>>
  /** The NPC the visitor is talking to now, if any. */
  talkingTo?: string | null
}

/** One thing the base layer can show: a dialog option, a handover, or an entry prompt. Accepting it goes to the host. */
export interface Offer {
  trigger: string
  experience: string
  label: string
  /** `handover` grants the trigger's key before entering. */
  kind: 'option' | 'handover' | 'enter'
}

/** The offer a trigger makes for this visitor state and save, or null. Pure: the base layer polls it. */
export function offerFor(trigger: Trigger, visitor: VisitorState, save: Pick<WorldSave, 'hasKey'>): Offer | null {
  if (visitor.place !== trigger.place) return null
  if (trigger.kind === 'dialog-option') {
    if (visitor.talkingTo !== trigger.npc) return null
    return { trigger: trigger.id, experience: trigger.experience, label: trigger.label, kind: 'option' }
  }
  const d = visitor.distanceTo?.[trigger.point]
  if (d === undefined || d > trigger.radius) return null
  if (save.hasKey(trigger.key)) return { trigger: trigger.id, experience: trigger.experience, label: trigger.enterLabel, kind: 'enter' }
  return { trigger: trigger.id, experience: trigger.experience, label: trigger.handoverLabel, kind: 'handover' }
}
