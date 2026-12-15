/**
 * Venue runtime: gates and dressing colliders in the station's Rapier interior world
 * (docs/EPISODES-ARCHITECTURE.md §3 Gates/Dressing, §3e).
 *
 * The sector's static colliders are built once by `StationPhysics` and never change. On top of them
 * this class keeps NAMED GROUPS of extra cuboid colliders it can add and remove at run time:
 *  - one group per gate id (`gate:<id>`): the gate box drawn in `sectorLayout.ts`, widened by
 *    `GATE_SEAL` along x and z so it overlaps the wall/rail ends round its opening (a 1 m flood cell or a
 *    0.35 m capsule cannot slip round its edge);
 *  - one group per active dressing (`dressing:<volume>`): its colliding props.
 *
 * A closed gate stops him, the public and every ray, but not the station's own people (`Archetype.keys`
 * → `CharacterMover.holdsKeys`): the NPC route planner knows no gates, and shifts change while they are shut
 * (2026-12-04: leavers ended `lost` at the lab door, arrivals in the lobby). The drawn panel stays shut.
 *
 * The world is never stepped, so every change ends with `updateSceneQueries()`. When a mover already
 * exists that also indexes its capsule into the query pipeline (vendor `CharacterMover` note): the KCC
 * excludes its own collider and the chase camera passes it as `exclude`, so nothing in the station
 * queries the capsule by accident today. New queries must exclude pawn capsules the same way.
 *
 * Uses only `StationPhysics.world` (public): `StationPhysics.ts` is not edited.
 */
import { GATE_COLLIDER_GROUPS, RAPIER } from '@/vendor/physics'
import { SECTOR_BOXES, boxQuat, type SectorBox } from './sectorLayout'
import type { StationPhysics } from './StationPhysics'

/** Widening of a gate collider along x and z, m (each side). */
export const GATE_SEAL = 0.3

export type GateSetId = 'lab-only' | 'premises' | 'premises+obs' | 'visit' | 'visit+obs' | 'open'

const OBS_GATES = ['obs-gate-east', 'obs-gate-west'] as const
const LAB_DOORS = ['lab-door-a', 'lab-door-b'] as const

/**
 * The CLOSED gates of each set. `lab only` → `premises` → `+ obs-deck` after `obs_deck_open`
 * (EPISODES §3). The visit sets open the main gate (visitors pass it; they use the same KCC bodies as
 * him) and keep the observation gates shut: `[proposal]`, the guard post stands in for the main gate
 * on visits. The dock gate is the closed placeholder lift (no collider: the shaft has no door yet).
 */
export const GATE_SETS: Readonly<Record<GateSetId, readonly string[]>> = {
  'lab-only': [...LAB_DOORS, 'main-gate', ...OBS_GATES],
  premises: ['main-gate', ...OBS_GATES],
  'premises+obs': ['main-gate'],
  visit: [...OBS_GATES],
  'visit+obs': [],
  open: [],
}

/** Gate boxes by id, from the layout (one box per gate). */
export function gateBoxes(boxes: readonly SectorBox[] = SECTOR_BOXES): Map<string, SectorBox> {
  const m = new Map<string, SectorBox>()
  for (const b of boxes) if (b.gate) m.set(b.gate, b)
  return m
}

/** The collider a closed gate adds: the drawn box widened by `seal` along x and z, colliding. */
export function gateCollider(b: SectorBox, seal = GATE_SEAL): SectorBox {
  return { ...b, half: [b.half[0] + seal, b.half[1], b.half[2] + seal], collide: true, walkable: false }
}

export class VenueColliders {
  private readonly body: RAPIER.RigidBody
  private readonly groups = new Map<string, RAPIER.Collider[]>()
  private readonly gates: Map<string, SectorBox>
  private readonly closed = new Set<string>()

  constructor(
    readonly physics: StationPhysics,
    boxes: readonly SectorBox[] = SECTOR_BOXES,
  ) {
    this.body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    this.gates = gateBoxes(boxes)
  }

  get gateIds(): string[] {
    return [...this.gates.keys()]
  }

  /** Closed gate ids, sorted. */
  get closedGates(): string[] {
    return [...this.closed].sort()
  }

  /** Colliders currently added by this class (all groups). */
  get colliderCount(): number {
    let n = 0
    for (const g of this.groups.values()) n += g.length
    return n
  }

  /** Replaces group `key` with colliders for `boxes` (empty or null = removes it). Call `commit()` after. */
  setGroup(key: string, boxes: readonly SectorBox[] | null, collisionGroups?: number): void {
    const old = this.groups.get(key)
    if (old) for (const c of old) this.physics.world.removeCollider(c, false)
    this.groups.delete(key)
    if (!boxes?.length) return
    const cols: RAPIER.Collider[] = []
    for (const b of boxes) {
      if (!b.collide) continue
      const desc = RAPIER.ColliderDesc.cuboid(b.half[0], b.half[1], b.half[2]).setTranslation(b.center[0], b.center[1], b.center[2])
      if (b.rotX || b.rotY || b.quat) desc.setRotation(boxQuat(b))
      if (collisionGroups !== undefined) desc.setCollisionGroups(collisionGroups)
      cols.push(this.physics.world.createCollider(desc, this.body))
    }
    this.groups.set(key, cols)
  }

  /** Closes exactly `ids` (every other gate opens). Unknown ids throw: a typo must not leave a gate open. */
  setClosedGates(ids: readonly string[]): void {
    for (const id of ids) if (!this.gates.has(id)) throw new Error(`unknown gate '${id}' (known: ${this.gateIds.join(', ')})`)
    const want = new Set(ids)
    for (const id of this.gates.keys()) {
      const isClosed = this.closed.has(id)
      if (want.has(id) === isClosed) continue
      this.setGroup(`gate:${id}`, want.has(id) ? [gateCollider(this.gates.get(id)!)] : null, GATE_COLLIDER_GROUPS)
      if (want.has(id)) this.closed.add(id)
      else this.closed.delete(id)
    }
    this.commit()
  }

  /** Is gate `id` closed now (the sliding doors read it: a closed gate's door admits only keyholders)? */
  isClosed(id: string): boolean {
    return this.closed.has(id)
  }

  applyGateSet(set: GateSetId): void {
    this.setClosedGates(GATE_SETS[set])
  }

  /** Rebuilds the query pipeline (the world is never stepped). */
  commit(): void {
    this.physics.world.updateSceneQueries()
  }
}
