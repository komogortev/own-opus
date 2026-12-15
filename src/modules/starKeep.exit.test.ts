/**
 * The star keeps her out (owner 2026-12-14: "I just got piping through the sun. I guess that's not expected"; offered a
 * planet-style keep: "Yes, keep her out"). The star is a keep sphere in her flight (`PilotFrame.keeps`, `Ship.keepOut`):
 * radius × `STAR_KEEP_K`. A step that would take her in ends where it met it (swept: at her cap a step can be longer
 * than the star); her velocity into it is taken off and the rest kept, so she slides along it. No pull.
 *
 * The flight: the Tern in the star's frame 1.5 radii over its pole (clear of the planets' SOIs), flown at her top
 * speed there (the altitude cap) straight at a point half a radius off the star's centre (held until she meets it), so she meets it with a speed across it to keep; toy and pseudo-real.
 *
 * Gates:
 * - She is never inside radius × `STAR_KEEP_K` (less 1 mm), at any step, nor does a step's path cross inside.
 * - Her speed across the sphere at contact is what it was the step before, against the same normal (± 1 %); for
 *   `SLIDE_STEPS` after it each step moves her ≥ 90 % of her own speed (keys up, the helm damps it), held at most
 *   twice (never caught on the sphere).
 * - KNOWN POSITIVE (no keep, the build before): a step's path passes inside the star's radius.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Group, Vector3 } from 'three'
import { BenchPilot } from '@/forge/pilot'
import { STATION_PILOT } from '@/modules/ternHelm'
import { ternBerthPose } from '@/station/ternBerth'
import { STAR_KEEP_K, stationInSystem } from '@/vehicles/carrierFrame'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { UniverseFrames } from '@/universe/station'
import { loadHeightmaps } from '@/universe/heightmaps'
import type { RigInput } from '@/player/CameraRig'

const DT = 1 / 60
const IDLE: RigInput = { forward: 0, right: 0, jump: false, run: false }
/** Steps watched after contact: she moves on at her speed across the sphere (review: rounding once held her on it). */
const SLIDE_STEPS = 120

function atTheStar(profile: ScaleProfile, keep: boolean) {
  const clock = { t: 5_000.25 }
  const frames = new UniverseFrames(profile.planets, profile.station)
  const craft = new Group()
  const berth = ternBerthPose()
  craft.position.set(...berth.position)
  craft.quaternion.set(...berth.quaternion)
  const R = profile.star.radiusM
  const frame = stationInSystem(frames, profile.station.id, frames.bodies, () => clock.t, keep ? profile.star : undefined)
  const pilot = new BenchPilot(craft, 60, () => 'full', { ...STATION_PILOT, frame })
  pilot.engage()
  const s = pilot.ship
  const place = () => {
    s.frame = null
    s.rel.set(0, 1.5 * R, 0)
    s.landed = false
  }
  place()
  clock.t += DT
  pilot.applyInput(IDLE, DT) // her cap out there
  place()
  const cap = s.cap
  const aim = new Vector3(0.5 * R, 0, 0).sub(s.rel).normalize()
  const v0 = aim.clone().multiplyScalar(cap)
  s.vel.copy(v0)
  const keepR = R * STAR_KEEP_K
  let closest = Infinity
  let deepest = Infinity
  let before = NaN
  let after = NaN
  let contactStep = -1
  let slideMin = Infinity
  const prev = new Vector3()
  const prevVel = new Vector3()
  const acrossOf = (v: Vector3, n: Vector3) => v.clone().addScaledVector(n, -v.dot(n)).length()
  const steps = Math.ceil((2 * R) / Math.max(1, cap) / DT) + SLIDE_STEPS + 120
  for (let i = 0; i < steps; i++) {
    if (contactStep < 0) s.vel.copy(v0) // flown straight at it at her top speed (keys up she would brake to a hover)
    prev.copy(s.worldPosition)
    prevVel.copy(s.vel)
    clock.t += DT
    pilot.applyInput(IDLE, DT)
    const p = s.worldPosition
    deepest = Math.min(deepest, p.length())
    const d = p.clone().sub(prev)
    const u = d.lengthSq() > 0 ? Math.min(1, Math.max(0, -prev.dot(d) / d.lengthSq())) : 0
    closest = Math.min(closest, prev.clone().addScaledVector(d, u).length())
    // after contact: she moves on each step by her own speed (keys up the helm damps it; never held on the sphere)
    if (contactStep >= 0 && i <= contactStep + SLIDE_STEPS) slideMin = Math.min(slideMin, d.length() / (s.vel.length() * DT))
    if (contactStep < 0 && s.keepHits > 0) {
      contactStep = i
      const n = p.clone().normalize()
      before = acrossOf(prevVel, n)
      after = acrossOf(s.vel, n)
    }
    if (s.frame) throw new Error(`a planet (${s.frame.id}) took her`)
  }
  const r = { R, cap, closest, deepest, keepR, before, after, contactStep, hits: s.keepHits, slideMin }
  pilot.dispose()
  return r
}

describe('the star keeps her out', () => {
  beforeAll(loadHeightmaps)

  it('toy: on the sphere a hair inside (rounding after a hit), moving along it, she moves on (review: she was held there)', () => {
    const clock = { t: 5_000.25 }
    const frames = new UniverseFrames(TOY.planets, TOY.station)
    const craft = new Group()
    const berth = ternBerthPose()
    craft.position.set(...berth.position)
    craft.quaternion.set(...berth.quaternion)
    const pilot = new BenchPilot(craft, 60, () => 'full', { ...STATION_PILOT, frame: stationInSystem(frames, TOY.station.id, frames.bodies, () => clock.t, TOY.star) })
    pilot.engage()
    const s = pilot.ship
    const r = TOY.star.radiusM * STAR_KEEP_K
    s.frame = null
    s.rel.set(0, 2 * r, 0)
    clock.t += DT
    pilot.applyInput(IDLE, DT) // the helm's first step (it takes her up from the berth)
    s.frame = null
    s.rel.set(0, r * (1 - 1e-12), 0)
    s.vel.set(1000, 0, 0)
    const p0 = s.rel.clone()
    clock.t += DT
    pilot.applyInput(IDLE, DT)
    const moved = s.worldPosition.distanceTo(p0) / (1000 * DT)
    console.info(`[star rounding] toy: a hair inside, one step at 1 km/s along it moved ${(100 * moved).toFixed(1)} % of it; at ${(s.worldPosition.length() - r).toFixed(3)} m from the keep`)
    pilot.dispose()
    expect(moved).toBeGreaterThan(0.9)
    expect(s.worldPosition.length()).toBeGreaterThanOrEqual(r - 1e-3)
  })

  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL]] as const) {
    it(`${name}: KNOWN POSITIVE: without the keep (the build before), at her top speed she passes through the star`, () => {
      const r = atTheStar(profile, false)
      console.info(`[star KP] ${name}: star radius ${(r.R / 1000).toFixed(1)} km, her top speed out there ${(r.cap / 1000).toFixed(1)} km/s; her path ${(r.closest / 1000).toFixed(2)} km from its centre`)
      expect(r.closest).toBeLessThan(r.R)
    }, 120_000)

    it(`${name}: at her top speed she stays outside radius × ${STAR_KEEP_K} and slides along it, her speed across kept`, () => {
      const r = atTheStar(profile, true)
      console.info(
        `[star] ${name}: star radius ${(r.R / 1000).toFixed(1)} km, keep ${(r.keepR / 1000).toFixed(2)} km; her top speed out there ${(r.cap / 1000).toFixed(1)} km/s; ` +
          `nearest ${(r.deepest / 1000).toFixed(3)} km (paths ${(r.closest / 1000).toFixed(3)} km); across it ${r.before.toFixed(1)} → ${r.after.toFixed(1)} m/s at contact (step ${r.contactStep}); held ${r.hits} steps; after it each step moved at least ${(100 * r.slideMin).toFixed(1)} % of her speed`,
      )
      expect(r.contactStep).toBeGreaterThanOrEqual(0)
      expect(r.deepest).toBeGreaterThanOrEqual(r.keepR - 1e-3)
      expect(r.closest).toBeGreaterThanOrEqual(r.keepR - 1e-3)
      expect(r.before).toBeGreaterThan(0)
      expect(Math.abs(r.after - r.before) / r.before).toBeLessThan(0.01)
      expect(r.slideMin).toBeGreaterThan(0.9)
      expect(r.hits).toBeLessThanOrEqual(2)
    }, 120_000)
  }
})
