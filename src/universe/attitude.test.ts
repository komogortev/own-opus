/**
 * Station attitude measured (station-exterior 2026-12-05, owner on the orbit view: "it feels like it's upside down
 * because I'm trying to position with the [cupola] down and have an overlook on the earth"). The cupola is the glazed
 * cap over the atrium, on the station's local +Y. These tests measure, over one orbit, the angle between that axis and
 * the direction to the planet's centre (0° = the cap looks straight down at the planet).
 */
import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { STATION_A, stationFrames, type StationSpec } from './station'
import { capNadirParentLocal, makePose, worldPose } from './frames'
import { planetDirection } from './deckView'

/** The cap-to-nadir angle, degrees, at `n` times over one orbit, for the station spec given. */
function capToNadirDeg(spec: StationSpec, n = 360): number[] {
  const f = stationFrames(spec)
  const out: number[] = []
  const s = makePose()
  const p = makePose()
  for (let i = 0; i < n; i++) {
    const t = (i / n) * f.station.orbit.period
    worldPose(f.station, t, s)
    worldPose(f.planet, t, p)
    const nadir = p.position.clone().sub(s.position).normalize()
    const cap = new Vector3(0, 1, 0).applyQuaternion(s.quaternion)
    out.push((Math.acos(Math.min(1, Math.max(-1, cap.dot(nadir)))) * 180) / Math.PI)
  }
  return out
}

describe('station attitude: where the cupola looks', () => {
  it('MEASURED (main a5ad9ab): inertial at 51.6°: the cap never looks straight down, and faces away half the orbit', () => {
    const a = capToNadirDeg({ ...STATION_A, attitude: 'inertial' })
    const min = Math.min(...a)
    const max = Math.max(...a)
    const away = a.filter((d) => d > 90).length / a.length
    console.log(`inertial: cap-to-nadir min ${min.toFixed(1)}°, max ${max.toFixed(1)}°, facing away ${(away * 100).toFixed(0)}% of the orbit`)
    // the cap is world +Y = the planet's south (north is −Y, Q111): it leans to the planet by the latitude only
    expect(min).toBeCloseTo(90 - 51.6, 0) // 38.4°, at the orbit's northernmost point
    expect(max).toBeCloseTo(90 + 51.6, 0) // 141.6°, at its southernmost: the cap faces away from the planet
    expect(away).toBeCloseTo(0.5, 1)
  })

  it("MEASURED: the existing 'nadir' attitude points local −X at the planet, so the cap looks sideways (90°) all orbit", () => {
    const a = capToNadirDeg({ ...STATION_A, attitude: 'nadir' })
    for (const d of a) expect(d).toBeCloseTo(90, 3)
  })

  it("Q118: 'cap-nadir' untilted: the cap looks straight at the planet all orbit", () => {
    for (const d of capToNadirDeg({ ...STATION_A, capTiltDeg: 0 })) expect(d).toBeLessThan(0.01)
  })

  it('Q120, Q124: STATION_A tilts the cap 100° off nadir (axis 10° past horizontal, bottom toward the planet), the same all orbit, in both profiles', async () => {
    const { PSEUDO_REAL, TOY } = await import('./profiles')
    expect(STATION_A.attitude).toBe('cap-nadir')
    expect(STATION_A.capTiltDeg).toBe(100)
    for (const p of [TOY, PSEUDO_REAL]) for (const d of capToNadirDeg(p.station)) expect(d).toBeCloseTo(100, 3)
  })

  it('Q120: the planet lies where capNadirParentLocal and deckView put it (over the +Z facet), all orbit', () => {
    const f = stationFrames(STATION_A)
    const s = makePose()
    const p = makePose()
    const want = capNadirParentLocal(STATION_A.capTiltDeg!)
    const [dx, dy, dz] = planetDirection(STATION_A.capTiltDeg!)
    expect(want.distanceTo(new Vector3(dx, dy, dz))).toBeLessThan(1e-12)
    for (let i = 0; i < 24; i++) {
      const t = (i / 24) * f.station.orbit.period
      worldPose(f.station, t, s)
      worldPose(f.planet, t, p)
      const local = p.position.clone().sub(s.position).normalize().applyQuaternion(s.quaternion.clone().invert())
      expect(local.distanceTo(want), `t=${t.toFixed(0)}`).toBeLessThan(1e-6)
    }
    // KNOWN POSITIVE: the untilted frame puts it overhead, far from the tilted direction
    worldPose(stationFrames({ ...STATION_A, capTiltDeg: 0 }).station, 0, s)
    worldPose(f.planet, 0, p)
    const overhead = p.position.clone().sub(s.position).normalize().applyQuaternion(s.quaternion.clone().invert())
    expect(overhead.distanceTo(want)).toBeGreaterThan(1)
  })

  it("Q118: 'cap-nadir' keeps local +Z along the velocity (the station turns with its orbit, not about the cap)", () => {
    const f = stationFrames({ ...STATION_A, capTiltDeg: 0 })
    const a = makePose()
    const b = makePose()
    for (const t of [0, 100, 233, 400]) {
      // relative to the planet (its own frame is inertial): the planet's run round the star is not the station's velocity
      f.station.localPose(t, a)
      f.station.localPose(t + 0.01, b)
      const v = b.position.clone().sub(a.position).normalize()
      expect(new Vector3(0, 0, 1).applyQuaternion(a.quaternion).dot(v)).toBeGreaterThan(0.9999)
    }
  })

  it('Q120: the tilt turns about local x (the orbit normal stays on it): +X ⟂ velocity, +Z·velocity = cos(tilt)', () => {
    const f = stationFrames(STATION_A)
    const a = makePose()
    const b = makePose()
    for (const t of [0, 100, 233, 400]) {
      f.station.localPose(t, a)
      f.station.localPose(t + 0.01, b)
      const v = b.position.clone().sub(a.position).normalize()
      expect(Math.abs(new Vector3(1, 0, 0).applyQuaternion(a.quaternion).dot(v))).toBeLessThan(1e-4)
      expect(new Vector3(0, 0, 1).applyQuaternion(a.quaternion).dot(v)).toBeCloseTo(Math.cos((STATION_A.capTiltDeg! * Math.PI) / 180), 3)
    }
  })
})
