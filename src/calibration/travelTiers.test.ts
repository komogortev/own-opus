import { describe, expect, it } from 'vitest'
import { PSEUDO_REAL, TOY } from '@/universe/profiles'
import { SPEED_CAP_M } from '@/vehicles/shipPhysics'
import { TIER_S, TRAVEL_TIERS, cosmicSpeedsMs, earthMoonM, tierMeanSpeedMs } from './travelTiers'
import { ternRaceTopSpeedMs } from './moonRace'

describe('travel-time tiers: Earth → Moon (owner 2026-12-07)', () => {
  it('KNOWN POSITIVE: at today’s ship cap the toy leg is far under every tier; at each tier’s speed it takes the tier', () => {
    const today = Math.min(SPEED_CAP_M.max, SPEED_CAP_M.perSecond * TOY.station.altitudeM) // 1.6 km/s at the station
    expect(earthMoonM(TOY) / today).toBeLessThan(TIER_S.toy / 5)
    for (const t of TRAVEL_TIERS) expect(earthMoonM(TOY) / tierMeanSpeedMs(t)).toBeCloseTo(TIER_S[t], 6)
  })

  it('proportions: the tier time holds in every profile', () => {
    for (const p of [TOY, PSEUDO_REAL]) for (const t of TRAVEL_TIERS) expect(earthMoonM(p) / tierMeanSpeedMs(t, p)).toBeCloseTo(TIER_S[t], 6)
  })

  it('MEASURED: the table', () => {
    const lines: string[] = []
    for (const p of [TOY, PSEUDO_REAL]) {
      const c = cosmicSpeedsMs(p)
      const race = ternRaceTopSpeedMs(p).topMs
      lines.push(`${p.grade}: Earth→Moon ${(earthMoonM(p) / 1000).toFixed(1)} km; ${TRAVEL_TIERS.map((t) => `${t} ${TIER_S[t] / 60} min → ${tierMeanSpeedMs(t, p).toFixed(0)} m/s`).join(', ')}; 1st cosmic ${c.first.toFixed(0)} m/s, 2nd ${c.second.toFixed(0)} m/s; race top ${race.toFixed(0)} m/s → Earth→Moon at it ${(earthMoonM(p) / race).toFixed(0)} s`)
    }
    console.log(lines.join('\n'))
    expect(cosmicSpeedsMs(TOY).first).toBeCloseTo(140.07, 1)
  })
})
