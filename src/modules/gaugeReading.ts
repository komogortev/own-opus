/**
 * What the speed gauge shows (readouts R1, `docs/research/flight-readouts.md` F1 a): the transport he drives now and
 * his speed as a share of its top speed allowed here. Read-only views of the station scene; nothing here changes it.
 *
 *  - at the Tern's helm: her fill (`BenchPilot.gaugeFill`), "Folded" / "Sails" / "V down" by the cap in force, and what she
 *    steered by ("to station" within its reach, "over ground" within the ground's, else the body she is locked to);
 *  - in a lift's car while it moves: "Lift", full (a car has one speed);
 *  - on foot, aboard or ashore: "On foot", the walker's speed against his top speed on foot, the run (walk speed × the
 *    pawn's run boost), with or without Shift (owner 2026-12-14: "The walk should show walking top speed, which is
 *    running, not switch on the time"): a walk reads 0.40, a run 1.00, and neither the top nor the word flips on Shift.
 */
import { walkFill } from '@/vehicles/speedShare'
import type { BenchPilot } from '@/forge/pilot'
import type { KccWalker } from '@/player/KccWalker'
import { mountSpeedGauge, type GaugeReading } from '@/ui/speedGauge'
import type { StationLayer } from '@/station/StationLayer'
import type { TernHelm } from './ternHelm'

/** A lift car as the gauge needs it (`Lift`, `PublicElevator`). */
export interface CarView {
  readonly phase: string
  onCar(x: number, feetY: number, z: number, margin?: number): boolean
}

export interface GaugeSources {
  /** The Tern's pilot while he holds her helm, else undefined. */
  pilot: () => BenchPilot | undefined
  /** The walker he stands on now: the station's, or the surface's while he is out of the landed Tern. */
  walker: () => KccWalker
  runBoost: () => number
  cars: () => readonly CarView[]
}

/** A body's id as a word: `earth` → "Earth", `planet-a` → "Planet a". */
export function bodyWord(id: string): string {
  const s = id.replace(/-/g, ' ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function ternAgainst(p: Pick<BenchPilot, 'steeredBy'> & { ship: { frame: { id: string } | null } }): string | undefined {
  if (p.steeredBy === 'station') return 'to station'
  if (p.steeredBy === 'ground') return 'over ground'
  return p.ship.frame ? `to ${bodyWord(p.ship.frame.id)}` : undefined
}

export function gaugeReading(s: GaugeSources): GaugeReading {
  const p = s.pilot()
  if (p) return { gear: p.gaugeGear(), fill: p.gaugeFill(), against: ternAgainst(p) }
  const w = s.walker()
  const feet = w.position.y - w.footOffset
  if (s.cars().some((c) => c.phase === 'moving' && c.onCar(w.position.x, feet, w.position.z))) return { gear: 'lift', fill: 1 }
  return { gear: 'foot', fill: walkFill(w.velocity.length(), w.walkSpeed, s.runBoost()) }
}

/** The station scene's sources: her helm, the station walker (or the surface's while ashore), both lifts. */
export function stationGaugeSources(layer: StationLayer, helm: Pick<TernHelm, 'pilot' | 'ashore'>): GaugeSources {
  const ashore = () => (helm.ashore?.on ? helm.ashore.view.surface : undefined)
  return {
    pilot: () => (layer.vehicleHeld && !ashore() ? helm.pilot : undefined),
    walker: () => ashore()?.walker ?? layer.walker,
    runBoost: () => (ashore()?.pawn ?? layer.pawn).runBoost,
    cars: () => (ashore() ? [] : [layer.crowd.lift, layer.elevator]), // ashore his place is planet metres, not the station's
  }
}

/** The gauge in the station scene's container; returns the dispose. */
export function mountStationGauge(container: HTMLElement, layer: StationLayer, helm: Pick<TernHelm, 'pilot' | 'ashore'>): () => void {
  const sources = stationGaugeSources(layer, helm)
  return mountSpeedGauge(container, () => gaugeReading(sources))
}
