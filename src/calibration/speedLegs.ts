/**
 * Speed limits calibration (INBOX 70bb7662 + 01c2b984, owner 2026-12-07: "distances and speed will derive from time
 * we want to cover certain distances"). Time comes first: each leg names a distance (read from the code that builds
 * it), the time it should take, and the speed category that covers it. The cap follows:
 *
 *  - `flat`: one top speed, v = d / t;
 *  - `exp`: a cap proportional to the remaining distance (the ship's altitude cap, `SPEED_CAP_M.perSecond`), so the
 *    approach from d0 to d1 takes t = ln(d0 / d1) / k, and k = ln(d0 / d1) / t.
 *
 * `current` is the value the code holds now (`currentFrom` = file and symbol); `derived` is what the target time asks
 * for. The table in `docs/UNIVERSE-TIMINGS.md` §9 is printed from here (`scripts/speedTable.test.ts`).
 */
import { defaultTunables } from './tunables'
import { FEEL, SPECTATOR_M } from '@/universe/feel'
import { SPEED_CAP_M } from '@/vehicles/shipPhysics'
import { TERN_SLOW_MS } from '@/vehicles/tern'
import { SECTOR } from '@/station/sectorLayout'
import { ARCHETYPES } from '@/station/npc/archetypes'
import { stationOrbit } from '@/universe/station'
import { TOY, type ScaleProfile } from '@/universe/profiles'
import { TERN_RACE, ternRaceTopSpeedMs } from './moonRace'

export type LegModel = 'flat' | 'exp'
export type TimeTag = 'proposal' | 'stated'

export interface SpeedLeg {
  id: string
  label: string
  /** The speed category that covers the leg. */
  mover: string
  model: LegModel
  /** Leg length, m (`exp`: the start distance d0). */
  distanceM: number
  /** `exp` only: where the leg ends, m (d1). */
  toM?: number
  distanceFrom: string
  targetS: number
  timeTag: TimeTag
  /** Today's value: m/s (`flat`) or 1/s (`exp`). */
  current: number
  currentFrom: string
  /** The time the leg takes at `current`, s, when it differs from the model's own formula (e.g. no cap today). */
  currentTimeS?: number
  /** The derived cap when the leg is not covered at one speed (the race: speed gained along the spins). */
  derivedOverride?: number
}

const walk = defaultTunables().walker.walkSpeed
const ship = (altitudeM: number) => Math.min(SPEED_CAP_M.max, Math.max(SPEED_CAP_M.min, SPEED_CAP_M.perSecond * altitudeM))
const mean = ([a, b]: readonly [number, number]) => (a + b) / 2

/** Star-orbit gaps between planet-a and planet-b, m: closest (apoapsis a to periapsis b) and farthest (opposite sides). */
export function planetGapsM(profile: ScaleProfile = TOY): { near: number; far: number } {
  const a = profile.planets[0].orbit
  const b = profile.planets[1].orbit
  return {
    near: b.semiMajorAxis * (1 - b.eccentricity) - a.semiMajorAxis * (1 + a.eccentricity),
    far: b.semiMajorAxis * (1 + b.eccentricity) + a.semiMajorAxis * (1 + a.eccentricity),
  }
}

/** The dock approach's start: the approach cone's reach out from the collar, m `[proposal]`. */
export const DOCK_APPROACH_M = 3_000
/** Where the folded (manoeuvring) class takes over in front of the collar, m `[proposal]`. */
export const DOCK_FINAL_M = 50

/**
 * Every leg for a profile (owner 2026-12-07: "scale speed based on distance proportions rather than exact amounts ... to
 * support pseudo-real mode or alternative distance modifiers from universe config"): distances come from the profile,
 * times stay, so each derived cap follows the profile's proportions. Station interior legs do not scale.
 */
export function speedLegs(profile: ScaleProfile = TOY): SpeedLeg[] {
  const hall = 2 * SECTOR.baseHalf
  const gaps = planetGapsM(profile)
  const race = ternRaceTopSpeedMs(profile)
  return [
    { id: 'hall.jog', label: 'Cross the deck 1 hall', mover: 'player jog (W)', model: 'flat', distanceM: hall, distanceFrom: 'SECTOR.baseHalf × 2',
      targetS: 20, timeTag: 'proposal', current: walk, currentFrom: 'KccWalker.walkSpeed' },
    { id: 'hall.sprint', label: 'Cross the deck 1 hall, running', mover: 'player sprint (Shift)', model: 'flat', distanceM: hall, distanceFrom: 'SECTOR.baseHalf × 2',
      targetS: 13, timeTag: 'proposal', current: walk * FEEL.runBoost, currentFrom: 'walkSpeed × FEEL.runBoost' },
    { id: 'hall.visitor', label: 'Cross the deck 1 hall', mover: 'NPC visitor (mean)', model: 'flat', distanceM: hall, distanceFrom: 'SECTOR.baseHalf × 2',
      targetS: 70, timeTag: 'proposal', current: mean(ARCHETYPES.visitor.speed), currentFrom: 'archetypes visitor.speed' },
    { id: 'lift.deck', label: 'One deck up', mover: 'lift', model: 'flat', distanceM: SECTOR.pitch, distanceFrom: 'SECTOR.pitch',
      targetS: 4, timeTag: 'proposal', current: 1.5, currentFrom: 'LIFT_DEFAULTS.speed' },
    { id: 'dock.final', label: 'Last stretch to the collar', mover: 'Tern, sails folded', model: 'flat', distanceM: DOCK_FINAL_M, distanceFrom: 'DOCK_FINAL_M',
      targetS: 10, timeTag: 'proposal', current: TERN_SLOW_MS, currentFrom: 'tern.ts TERN_SLOW_MS' },
    { id: 'dock.approach', label: 'Dock approach, cone mouth → final stretch', mover: 'Tern raised / any ship near the station', model: 'exp',
      distanceM: DOCK_APPROACH_M, toM: DOCK_FINAL_M, distanceFrom: 'DOCK_APPROACH_M → DOCK_FINAL_M',
      targetS: 60, timeTag: 'proposal', current: 0, currentFrom: 'none: the station is no body; the planet altitude cap applies',
      currentTimeS: DOCK_APPROACH_M / ship(profile.station.altitudeM) },
    { id: 'descent', label: 'Station altitude → touchdown', mover: 'ship altitude cap', model: 'exp',
      distanceM: profile.station.altitudeM, toM: SPEED_CAP_M.min, distanceFrom: 'TOY_STATION_ALTITUDE_M → cap floor',
      targetS: 20, timeTag: 'proposal', current: SPEED_CAP_M.perSecond, currentFrom: 'SPEED_CAP_M.perSecond' },
    { id: 'race.moon', label: `Sunjammer race: surface, ${TERN_RACE.spins} spins, round the Moon, home`, mover: 'Tern, sails raised (top)', model: 'flat',
      distanceM: race.course.totalM, distanceFrom: 'moonRaceCourse(spins, profile)', targetS: TERN_RACE.parS, timeTag: 'stated',
      current: ship(profile.station.altitudeM), currentFrom: 'ternCap(full) = ship cap at the station altitude',
      derivedOverride: race.topMs },
    { id: 'trip.far', label: 'planet-a → planet-b, farthest', mover: 'ship ceiling', model: 'flat', distanceM: gaps.far,
      distanceFrom: 'orbits, opposite sides', targetS: 30, timeTag: 'proposal', current: SPEED_CAP_M.max, currentFrom: 'SPEED_CAP_M.max' },
    { id: 'fly.system', label: 'Cross planet-b’s orbit radius', mover: 'spectator ceiling', model: 'flat', distanceM: profile.planets[1].orbit.semiMajorAxis,
      distanceFrom: 'planet-b orbit semi-major axis', targetS: 5, timeTag: 'proposal', current: SPECTATOR_M.max, currentFrom: 'SPECTATOR_M.max' },
  ]
}

/** The cap the target time asks for: m/s (`flat`) or 1/s (`exp`). */
export function derivedCap(l: SpeedLeg): number {
  if (l.derivedOverride !== undefined) return l.derivedOverride
  return l.model === 'flat' ? l.distanceM / l.targetS : Math.log(l.distanceM / l.toM!) / l.targetS
}

/** The time the leg takes at today's value, s. */
export function currentTimeS(l: SpeedLeg): number {
  if (l.currentTimeS !== undefined) return l.currentTimeS
  return l.model === 'flat' ? l.distanceM / l.current : Math.log(l.distanceM / l.toM!) / l.current
}

/** The station's own lap speed, m/s: physical (μ = g·R²), not a cap. */
export function stationOrbitSpeedMs(profile: ScaleProfile = TOY): number {
  const o = stationOrbit(profile.station)
  return (2 * Math.PI * o.semiMajorAxis) / o.period
}
