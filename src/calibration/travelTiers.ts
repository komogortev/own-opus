/**
 * Travel-time tiers (owner 2026-12-07, speed calibration session): "in toy mode i d expect getting from earth to moon in
 * about minute max ... in toy mode with realistic adult expectations draws my intuition as 5 minutes. would like to
 * stretch to 10 for dedicated users. so these timings dictate whats equivalent to real speeds for earths mass. first
 * cosmic, second cosmic. we d have to display official speed while propelling and modified actual speed his ship to
 * speed up the experience to tolerance agreed." Confirmed reading (owner, same day): three tiers for Earth → Moon
 * one-way, a player setting; every ship cap follows the chosen tier.
 *
 * The leg is the planet's surface to the Moon's orbit radius (the profile's numbers, so it follows pseudo-real and any
 * distance factor). The mean speed of the leg is distance / tier time.
 */
import { TOY, type ScaleProfile } from '@/universe/profiles'
import { TRAVEL_TIER_S, type TravelTier } from '@/universe/distance'

// One definition of the tiers, in the universe layer (the settings and the Moon read them below calibration).
export { TRAVEL_TIERS, type TravelTier } from '@/universe/distance'
/** Earth → Moon one-way, s. */
export const TIER_S: Readonly<Record<TravelTier, number>> = TRAVEL_TIER_S

/** Surface of the Earth-like planet to its Moon's orbit radius, m. */
export function earthMoonM(profile: ScaleProfile = TOY): number {
  const p = profile.planets[0]
  if (!p.moon) throw new Error(`profile ${profile.grade} has no Moon`)
  return p.moon.orbit.semiMajorAxis - p.radiusM
}

/** The leg's mean speed for a tier, m/s. */
export function tierMeanSpeedMs(tier: TravelTier, profile: ScaleProfile = TOY): number {
  return earthMoonM(profile) / TIER_S[tier]
}

/** Circular (first cosmic) and escape (second cosmic) speed at the surface of the profile's Earth, m/s: √(gR), √(2gR). */
export function cosmicSpeedsMs(profile: ScaleProfile = TOY): { first: number; second: number } {
  const p = profile.planets[0]
  const first = Math.sqrt(p.surfaceGravity * p.radiusM)
  return { first, second: Math.SQRT2 * first }
}
