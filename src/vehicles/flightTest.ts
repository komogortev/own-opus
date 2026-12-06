/**
 * S3a exit test as code (PLAN §5): fly planet-a → planet-b, let go, check the capture.
 *
 * `captureCheck` is the verdict over one orbital period of radius samples: captured = the ship
 * stayed locked to the target, never touched the surface, and the radius spread (max − min) / mean
 * stayed within `maxDrift`. `runTransfer` drives a `SystemLayer` + `Ship` + `ShipPilot` headless at
 * the fixed 60 Hz step and returns the numbers the log row reports.
 */
import { Vector3 } from 'three'
import type { SystemLayer } from '@/layers/system/SystemLayer'
import { Ship } from './Ship'
import { ShipPilot } from './ShipPilot'
import { circularSpeed } from './shipPhysics'

export interface CaptureVerdict {
  captured: boolean
  /** (max − min) / mean radius over the window. */
  drift: number
  reason: string
}

export function captureCheck(
  radii: readonly number[],
  opts: { surfaceRadius: number; stayedLocked: boolean; contacts: number; maxDrift?: number },
): CaptureVerdict {
  const maxDrift = opts.maxDrift ?? 0.05
  if (radii.length < 2) return { captured: false, drift: NaN, reason: 'no samples' }
  let min = Infinity
  let max = -Infinity
  let sum = 0
  for (const r of radii) {
    min = Math.min(min, r)
    max = Math.max(max, r)
    sum += r
  }
  const drift = (max - min) / (sum / radii.length)
  if (!opts.stayedLocked) return { captured: false, drift, reason: 'left the SOI' }
  if (opts.contacts > 0 || min <= opts.surfaceRadius) return { captured: false, drift, reason: 'hit the surface' }
  if (!(drift <= maxDrift)) return { captured: false, drift, reason: `radius drift ${(drift * 100).toFixed(1)} % > ${maxDrift * 100} %` }
  return { captured: true, drift, reason: 'ok' }
}

export interface TransferResult extends CaptureVerdict {
  /** Pilot start → locked into the target's SOI, s. */
  soiS: number
  /** Pilot start → pilot let go, s. */
  releaseS: number
  /** Orbit radius held by the assist (or measured mean), layer units. */
  orbitRadius: number
  /** One period at that radius, s (the measurement window). */
  periodS: number
  /** Worst |r − r0| / r0 over the window, r0 = radius at the window start. */
  maxRadiusError: number
  surfaceContacts: number
  peakSpeed: number
}

export interface TransferOptions {
  from?: string
  to?: string
  assist?: boolean
  /** Seconds after the pilot lets go before the one-period window starts. */
  settleS?: number
  dt?: number
  maxS?: number
}

export function runTransfer(layer: SystemLayer, opts: TransferOptions = {}): TransferResult {
  const dt = opts.dt ?? 1 / 60
  const find = (id: string) => {
    const a = layer.attractors().find((x) => x.id === id)
    if (!a) throw new Error(`no body ${id}`)
    return a
  }
  const from = find(opts.from ?? 'planet-a')
  const to = find(opts.to ?? 'planet-b')
  const ship = new Ship(() => layer.attractors())
  ship.assist = opts.assist ?? true

  // Start in a circular orbit round `from` at 3 radii.
  const r0 = from.radius * 3
  ship.place(
    new Vector3(0, 0, r0).add(from.position),
    new Vector3(circularSpeed(from.mu, r0), 0, 0),
  )
  const pilot = new ShipPilot(to)
  const maxS = opts.maxS ?? 180
  const settleS = opts.settleS ?? 8
  let t = 0
  let soiS = NaN
  let releaseS = NaN
  let peakSpeed = 0
  while (t < maxS) {
    layer.tick(dt)
    const input = pilot.steer(ship, dt)
    ship.update(dt, input ?? undefined)
    t += dt
    peakSpeed = Math.max(peakSpeed, ship.speed)
    if (Number.isNaN(soiS) && ship.frame === to) soiS = t
    if (pilot.done) {
      releaseS = t
      break
    }
  }
  const fail = (reason: string): TransferResult => ({
    captured: false, drift: NaN, reason, soiS, releaseS, orbitRadius: NaN, periodS: NaN,
    maxRadiusError: NaN, surfaceContacts: ship.surfaceContacts, peakSpeed,
  })
  if (Number.isNaN(releaseS)) return fail(`pilot did not arrive within ${maxS} s`)

  for (let s = 0; s < settleS; s += dt) {
    layer.tick(dt)
    ship.update(dt)
  }
  const contactsBefore = ship.surfaceContacts
  const rStart = ship.frame === to ? ship.rel.length() : ship.worldPosition.distanceTo(to.position)
  const periodS = (2 * Math.PI * rStart) / Math.max(1e-9, circularSpeed(to.mu, rStart))
  const radii: number[] = []
  let stayedLocked = true
  let maxErr = 0
  for (let s = 0; s < periodS; s += dt) {
    layer.tick(dt)
    ship.update(dt)
    if (ship.frame !== to) stayedLocked = false
    const r = ship.worldPosition.distanceTo(to.position)
    radii.push(r)
    maxErr = Math.max(maxErr, Math.abs(r - rStart) / rStart)
  }
  const verdict = captureCheck(radii, {
    surfaceRadius: to.surfaceRadius,
    stayedLocked,
    contacts: ship.surfaceContacts - contactsBefore,
  })
  return {
    ...verdict,
    soiS,
    releaseS,
    orbitRadius: rStart,
    periodS,
    maxRadiusError: maxErr,
    surfaceContacts: ship.surfaceContacts,
    peakSpeed,
  }
}
