/**
 * Screen-size detail selection for planets in a layer.
 *
 * `screenFraction` = planet radius as a fraction of half the view height (1 = the planet's
 * radius fills half the screen height). `pickLevel` moves up a level when the fraction reaches
 * that level's threshold, and moves down only when it falls below threshold × HYSTERESIS, so a
 * camera hovering at a boundary does not rebuild meshes every frame.
 */
export type LodLevel = 'low' | 'mid' | 'high'

const ORDER: readonly LodLevel[] = ['low', 'mid', 'high']

/** Minimum screen fraction to use each level. `low` is the floor. */
export const LOD_THRESHOLDS: Readonly<Record<Exclude<LodLevel, 'low'>, number>> = { mid: 0.03, high: 0.25 }
export const LOD_HYSTERESIS = 0.8

/** Returns Infinity when the camera is inside the sphere. */
export function screenFraction(radius: number, distance: number, fovDeg: number): number {
  if (!(distance > radius)) return Infinity
  return radius / (distance * Math.tan((fovDeg * Math.PI) / 360))
}

export function pickLevel(fraction: number, current: LodLevel): LodLevel {
  let i = ORDER.indexOf(current)
  while (i < ORDER.length - 1 && fraction >= LOD_THRESHOLDS[ORDER[i + 1] as 'mid' | 'high']) i++
  while (i > 0 && fraction < LOD_THRESHOLDS[ORDER[i] as 'mid' | 'high'] * LOD_HYSTERESIS) i--
  return ORDER[i]
}
