import { describe, expect, it } from 'vitest'
import type { V3 } from './stationFit'
import {
  COLLAR_A,
  DockingSequence,
  judgeTouch,
  markerToStation,
  portFor,
  readPort,
  stationDockingContract,
  type DockObservation,
  type DockPort,
  type MarkerPose,
  type VesselDockProfile,
} from './dockingContract'

const C = stationDockingContract()
const DEG = Math.PI / 180

/** A sealed vessel's marker on its nose: 5 m ahead, facing forward (+z), up +y (vessel-local). */
const SEALED: VesselDockProfile = { vesselId: 'test-sealed', transfer: 'sealed', marker: { kind: COLLAR_A, position: [0, 0, 5], axis: [0, 0, 1], up: [0, 1, 0], apertureM: 2.85 } }
const CUSTOM: VesselDockProfile = { vesselId: 'test-custom', transfer: 'custom' }

/**
 * The vessel's marker in the station frame for a vessel on `port`'s axis `gap` m out, facing the collar, with errors:
 * `lateral` m sideways, `rollDeg` about the axis, `tiltDeg` of its axis, closing at `closing` m/s.
 */
function at(port: DockPort, gap: number, e: { lateral?: number; rollDeg?: number; tiltDeg?: number; closing?: number; sideways?: number } = {}): DockObservation {
  const a = port.marker.axis
  const side: V3 = [a[2], 0, -a[0]] // horizontal, ⊥ axis
  const p = port.marker.position
  const position: V3 = [p[0] + a[0] * gap + side[0] * (e.lateral ?? 0), p[1], p[2] + a[2] * gap + side[2] * (e.lateral ?? 0)]
  const r = (e.rollDeg ?? 0) * DEG
  const up: V3 = [side[0] * Math.sin(r), Math.cos(r), side[2] * Math.sin(r)] // +y rolled toward `side`
  const t = (e.tiltDeg ?? 0) * DEG
  const axis: V3 = [-a[0] * Math.cos(t) + side[0] * Math.sin(t), 0, -a[2] * Math.cos(t) + side[2] * Math.sin(t)]
  const c = e.closing ?? 0.2
  const s = e.sideways ?? 0
  return { marker: { position, axis, up }, relVel: [-a[0] * c + side[0] * s, 0, -a[2] * c + side[2] * s] }
}

/** Flies the vessel in along the axis from `from` m to contact, `dt` 0.1 s, then holds `holdS` in contact. */
function dock(seq: DockingSequence, port: DockPort, e: Parameters<typeof at>[2] = {}, from = 10, holdS = 4) {
  const phases: string[] = []
  for (let g = from; g > 0; g -= 0.5) phases.push(seq.step(0.1, at(port, g, e)))
  for (let t = 0; t < holdS; t += 0.1) phases.push(seq.step(0.1, at(port, 0.1, e)))
  return phases
}

describe('docking contract (owner 2026-12-07: established by the station, touch identified by the collar marker)', () => {
  it('station-a publishes 4 ports on the spoke axes: collar face 345.6 m out at the spoke height, roll 0, 3 km cones', () => {
    expect(C.ports.map((p) => p.id)).toEqual(['dock-1', 'dock-2', 'dock-3', 'dock-4'])
    for (const p of C.ports) {
      expect(Math.hypot(p.marker.position[0], p.marker.position[2])).toBeCloseTo(345.6, 6)
      expect(p.marker.position[1]).toBe(2.8)
      expect(p.rollDeg).toBe(0)
      expect(p.marker.kind).toBe('collar-a')
      expect(p.approach.length).toBe(3000)
      expect(p.apertureM).toBe(2.4)
    }
    // dock 3 (θ = π, −z) is the visitors' spoke
    expect(C.ports[2]!.marker.axis[2]).toBeCloseTo(-1, 12)
    expect(C.tolerance).toEqual({ lateralM: 0.5, axisDeg: 5, rollDeg: 5, closing: [0.05, 0.5], sidewaysMps: 0.2 })
  })

  it('KNOWN POSITIVE: a matched touch captures, then locks after 3 s in contact', () => {
    const seq = new DockingSequence(C, SEALED)
    const phases = dock(seq, C.ports[2]!)
    expect(phases).toContain('align')
    expect(phases).toContain('capture')
    expect(seq.phase).toBe('locked')
    expect(phases.indexOf('locked') - phases.indexOf('capture')).toBeGreaterThanOrEqual(29) // ≥ 3 s of 0.1 s steps
  })

  it('locked, the passage opens once the vessel door reaches the collar bore (owner: iris doors open to the radius)', () => {
    const seq = new DockingSequence(C, SEALED)
    const port = C.ports[2]!
    dock(seq, port)
    expect(seq.phase).toBe('locked')
    const contact = at(port, 0.1)
    expect(seq.step(0.1, { ...contact, apertureM: 0 })).toBe('locked')
    expect(seq.step(0.1, { ...contact, apertureM: 2.39 })).toBe('locked') // still opening
    expect(seq.step(0.1, { ...contact, apertureM: 2.4 })).toBe('open')
    expect(seq.step(0.1, { ...contact, apertureM: 1 })).toBe('locked') // closing again shuts the passage
  })

  it('a door that cannot open to the bore is refused at the touch', () => {
    const narrow: VesselDockProfile = { ...SEALED, marker: { ...SEALED.marker!, apertureM: 2 } }
    const seq = new DockingSequence(C, narrow)
    dock(seq, C.ports[0]!)
    expect(seq.phase).toBe('rejected')
    expect(seq.faults).toEqual(['aperture'])
  })

  it.each([
    ['roll 10°', { rollDeg: 10 }, 'roll'],
    ['axis 8°', { tiltDeg: 8 }, 'axis'],
    ['0.8 m off the axis', { lateral: 0.8 }, 'lateral'],
    ['closing 1 m/s', { closing: 1 }, 'closing-fast'],
    ['closing 0.01 m/s', { closing: 0.01 }, 'closing-slow'],
    ['sliding 0.5 m/s', { sideways: 0.5 }, 'sideways'],
  ] as const)('a misaligned touch (%s) does not capture', (_n, e, fault) => {
    const seq = new DockingSequence(C, SEALED)
    const phases = dock(seq, C.ports[0]!, e)
    expect(phases).not.toContain('capture')
    expect(seq.phase).toBe('rejected')
    expect(seq.faults).toEqual([fault])
  })

  it('just inside every tolerance still captures (the faults above are the tolerances, not something else)', () => {
    const seq = new DockingSequence(C, SEALED)
    dock(seq, C.ports[1]!, { rollDeg: 4.9, tiltDeg: 4.9, lateral: 0.49, closing: 0.49, sideways: 0.19 })
    expect(seq.phase).toBe('locked')
  })

  it('a wrong marker does not capture: another mating kind, or a collar another vessel holds (any free port)', () => {
    const other: VesselDockProfile = { ...SEALED, marker: { ...SEALED.marker!, kind: 'collar-b' } }
    const a = new DockingSequence(C, other)
    dock(a, C.ports[0]!)
    expect(a.phase).toBe('rejected')
    expect(a.faults).toEqual(['wrong-kind'])
    const b = new DockingSequence(C, SEALED, (id) => id === 'dock-1')
    dock(b, C.ports[0]!)
    expect(b.faults).toEqual(['occupied'])
    // the same vessel at the free dock next to it docks
    const free = new DockingSequence(C, SEALED, (id) => id === 'dock-1')
    dock(free, C.ports[1]!)
    expect(free.phase).toBe('locked')
  })

  it('rejected holds until the vessel backs off past contact + 1 m, then a matched touch captures', () => {
    const seq = new DockingSequence(C, SEALED)
    const port = C.ports[3]!
    dock(seq, port, { rollDeg: 20 }, 3, 0.5)
    expect(seq.phase).toBe('rejected')
    expect(seq.step(0.1, at(port, 0.1))).toBe('rejected') // fixing the roll in contact is not enough
    expect(seq.step(0.1, at(port, 1.0))).toBe('rejected')
    expect(seq.step(0.1, at(port, 1.5))).toBe('align')
    dock(seq, port, {}, 1.5)
    expect(seq.phase).toBe('locked')
  })

  it('the angle may come from an animation: a hull rolled 30° whose collar part turns −30° captures; unturned, it does not', () => {
    const port = C.ports[2]! // axis −z: the vessel faces +z, nose (+z local) into the collar
    const q = (rad: number, ax: V3) => [ax[0] * Math.sin(rad / 2), ax[1] * Math.sin(rad / 2), ax[2] * Math.sin(rad / 2), Math.cos(rad / 2)] as [number, number, number, number]
    const marker = SEALED.marker!
    const hull = q(30 * DEG, [0, 0, 1]) // the hull rolled 30° about its nose axis
    const nose = (gap: number): V3 => [port.marker.position[0], port.marker.position[1], port.marker.position[2] - gap - 5]
    const obs = (m: MarkerPose): DockObservation => ({ marker: m, relVel: [0, 0, 0.2] })
    // the collar part turned −30° about the nose axis under the rolled hull: its pose = hull · part
    const part: MarkerPose = { ...marker, up: [Math.sin(30 * DEG), Math.cos(30 * DEG), 0] }
    const run = (local: MarkerPose) => {
      const seq = new DockingSequence(C, SEALED)
      for (const g of [6, 4, 2, 1, 0.5, 0.1]) seq.step(0.1, obs(markerToStation(local, { position: nose(g), quaternion: hull })))
      return seq
    }
    expect(readPort(port, markerToStation(part, { position: nose(0.1), quaternion: hull }), [0, 0, 0.2]).rollDeg).toBeCloseTo(0, 6)
    expect(run(part).phase).toBe('capture')
    const unturned = run(marker)
    expect(unturned.phase).toBe('rejected')
    expect(unturned.faults).toEqual(['roll'])
  })

  it('custom transfer (owner: "not all models chose to respect"): never seals; holding in the berth box 3 s is berthed', () => {
    const port = C.ports[0]!
    const touch = new DockingSequence(C, CUSTOM)
    const phases = dock(touch, port)
    expect(phases).not.toContain('capture')
    expect(judgeTouch(C, port, CUSTOM, readPort(port, at(port, 0.1).marker, [0, 0, 0]))).toEqual(['transfer-custom'])
    // a vessel that HAS a matching collar but chose custom transfer still never seals
    const withCollar: VesselDockProfile = { ...SEALED, transfer: 'custom' }
    expect(judgeTouch(C, port, withCollar, readPort(port, at(port, 0.1).marker, at(port, 0.1).relVel))).toEqual(['transfer-custom'])
    expect(dock(new DockingSequence(C, withCollar), port)).not.toContain('capture')
    const berth = new DockingSequence(C, CUSTOM)
    const hold: string[] = []
    for (let t = 0; t < 3.5; t += 0.1) hold.push(berth.step(0.1, at(port, 20, { closing: 0, rollDeg: 90 })))
    expect(hold[0]).toBe('align')
    expect(berth.phase).toBe('berthed') // its roll is its own business
    // drifting off the box loses the berth
    expect(berth.step(0.1, at(port, 20, { closing: 0.5 }))).toBe('align')
  })

  it('any free port: the cone the vessel is in picks the port; outside every cone there is none', () => {
    for (const p of C.ports) expect(portFor(C, at(p, 800).marker.position)?.id).toBe(p.id)
    expect(portFor(C, [0, 500, 0])).toBeUndefined()
    const seq = new DockingSequence(C, SEALED)
    expect(seq.step(0.1, at(C.ports[1]!, 800))).toBe('approach')
    expect(seq.port?.id).toBe('dock-2')
    expect(seq.step(0.1, at(C.ports[1]!, 40))).toBe('align')
    expect(seq.step(0.1, { marker: { ...at(C.ports[1]!, 40).marker, position: [0, 900, 0] }, relVel: [0, 0, 0] })).toBe('free')
  })
})
