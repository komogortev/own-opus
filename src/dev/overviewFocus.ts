/**
 * The overview's focus (owner 2026-12-05: "we orbit control the largest object attached to character position in the
 * view"): near, the orbit centres on him and every deck above his own is cut away, so his room is seen from above;
 * past `FAR_M` the station is the largest thing in view: the orbit centres on it, whole.
 */
import { SECTOR } from '@/station/sectorLayout'

/** Camera distance past which the orbit centres on the station. */
export const FAR_M = 120
/** The station's middle, station-local m (decks 0–3 at 0, 6, 12, 18). */
export const STATION_CENTRE: [number, number, number] = [0, 10, 0]
/** Above his deck's floor: the 4 m pavilions stay whole, the next floor (6 m up) is cut. */
const CUT_ABOVE_FLOOR = 5

export function overviewFocus(dist: number, feet: readonly [number, number, number]): { target: [number, number, number]; cutY: number | null } {
  if (dist > FAR_M) return { target: STATION_CENTRE, cutY: null }
  const floor = Math.floor((feet[1] + 0.5) / SECTOR.pitch) * SECTOR.pitch
  return { target: [feet[0], feet[1] + 1, feet[2]], cutY: floor + CUT_ABOVE_FLOOR }
}
