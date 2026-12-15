/**
 * The hero yacht Tern as a vehicle (Forge L77, 2026-12-07; plan `world-hub-experiences.md` §addon: "a `shipSpecFor`
 * entry driving `Ship.ts`; folded pose gates thrust"). The look is never drawn here: the scene mounts the forged def
 * through `mountAsset` and moves that group with the ship. This file holds only what makes the def a vessel:
 *
 *  - the ship spec, `shipSpecFor(1)` (1 unit = 1 m, the yard and the def) with the hull length the def measures;
 *  - the speed classes (owner 2026-12-07): the def's pose set `sails` (the mast fingers, the "mast fan") settled in
 *    `raised` makes the high speeds available (the game ship's own altitude cap, `speedCapFor(1)`); `folded`, its def
 *    pose, or a change still moving, holds it to manoeuvring speeds (≤ `TERN_SLOW_MS`). The top speed is a
 *    placeholder until the session that reconciles every universe speed category sets it. A def with no `sails` set
 *    has nothing to raise: slow;
 *  - the helm seat, `pilotBed` (the draft's one seat, at the pilot console);
 *  - a flat ground body, so the ship's altitude speed cap applies over a flat yard.
 */
import { Vector3 } from 'three'
import type { Attractor } from '@/layers/system/SystemLayer'
import { shipSpecFor, type ShipSpec } from './Ship'
import { speedCapFor, type SpeedCapParams } from './shipPhysics'

/** The pose set whose pose sets the speed class, and its two poses (the def's names, rev 47). */
export const TERN_FOLD_SET = 'sails'
export const TERN_FOLDED = 'folded'
export const TERN_RAISED = 'raised'
/**
 * Manoeuvring top speed with the sails folded, m/s: 5 [proposal] × 1.5 (owner 2026-12-13, flying H4.6: "increase the
 * max speed without sails by half"), then 10 (owner 2026-12-13: "increase base speed to 10"). Under it the altitude cap still binds near the ground (0.4 × altitude, 2 m/s floor).
 */
export const TERN_SLOW_MS = 10
/** The seat that is the helm (rev 47 `YACHT_TERN_DRAFT_SEATS`). */
export const TERN_HELM_SEAT = 'pilotBed'

/** `PoseClock.state` per set name: settled `{ pose }` or a change in progress `{ from, to, t }`. */
export type PoseStates = Readonly<Record<string, { pose: string } | { from: string; to: string; t: number }>>

export type SpeedClass = 'slow' | 'full'

/** High speeds only with the sails settled `raised`; folded, moving, or no sails set: manoeuvring speeds. */
export function speedClass(states: PoseStates): SpeedClass {
  const s = states[TERN_FOLD_SET]
  return s && 'pose' in s && s.pose === TERN_RAISED ? 'full' : 'slow'
}

const FULL_CAP = speedCapFor(1)
const SLOW_CAP: SpeedCapParams = { ...FULL_CAP, max: TERN_SLOW_MS }

/** The ship's speed cap for a class (m/s): the game's altitude cap, held under `TERN_SLOW_MS` when slow. */
export function ternCap(c: SpeedClass): SpeedCapParams {
  return c === 'full' ? FULL_CAP : SLOW_CAP
}

/** The Tern's ship: the game's ship in metres, hull length from the def (m). */
export function ternShipSpec(lengthM: number): ShipSpec {
  return { ...shipSpecFor(1), length: lengthM }
}

/** A body so large its top is the flat plane y = `y` (m): no pull, no frame lock; only the altitude cap reads it. */
export function flatGround(y = 0): Attractor {
  const R = 1e7
  return { id: 'flat.ground', kind: 'star', position: new Vector3(0, y - R, 0), radius: R, surfaceRadius: R, mu: 0, velocity: new Vector3() }
}
