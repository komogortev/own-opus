/**
 * The drawn ground track (owner 2026-12-05: the NASA-map wave). What the line shows must be what the scene shows: the
 * sub-point marker, carried by the planet's turning group, sits on the line from the planet's centre to the station the
 * layer places. Known negative first: forgetting to undo the planet's turn puts the marker elsewhere.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadHeightmaps } from '@/universe/heightmaps'
import { Quaternion, Vector3 } from 'three'
import { SystemLayer } from './SystemLayer'
import { GroundTrack, TRACK_PAST_LAPS, TRACK_SAMPLES_PER_LAP, latitudeDeg, subPointInBody } from './groundTrack'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { starDirectionInBody, stationOrbit } from '@/universe/station'
import { makePose } from '@/universe/frames'

const cam = { position: [0, 0, 0] as [number, number, number], quaternion: [0, 0, 0, 1] as [number, number, number, number] }

function setup(profile: ScaleProfile, t: number) {
  const layer = new SystemLayer({ star: profile.star, planets: profile.planets, station: profile.station, evict: false })
  layer.enter({ simTime: t, camera: cam })
  const planetGroup = layer.scene.getObjectByName(profile.station.parent.id)!
  const track = new GroundTrack({ station: profile.station, stationFrame: layer.frames.frame(profile.station.id)!, unitsPerMetre: layer.params.unitsPerMetre })
  planetGroup.add(track.group)
  track.update(t)
  layer.scene.updateMatrixWorld(true)
  const u = layer.params.unitsPerMetre
  const station = layer.frames.pose(profile.station.id, t).position.multiplyScalar(u)
  return { layer, planetGroup, track, station }
}

/** Angle (rad) between the marker's direction and the station's, both from the planet's centre. */
function markerError(profile: ScaleProfile, t: number): number {
  const { layer, planetGroup, track, station } = setup(profile, t)
  const centre = planetGroup.getWorldPosition(new Vector3())
  const marker = track.marker.getWorldPosition(new Vector3()).sub(centre)
  const err = marker.angleTo(station.clone().sub(centre))
  layer.dispose()
  return err
}

describe('ground track on the planet (owner 2026-12-05: the wave of the NASA maps)', () => {
  beforeAll(loadHeightmaps)

  it('KNOWN NEGATIVE: a sub-point that does not undo the planet\'s turn misses the station', () => {
    const t = 1800 // a quarter of toy planet-a's day: the turn is 90 deg
    const { layer, planetGroup, station } = setup(TOY, t)
    const centre = planetGroup.getWorldPosition(new Vector3())
    const naive = layer.frames.frame(TOY.station.id)!.localPose(t, makePose()).position
    // drawn as if it were already body-frame: the group turns it by the spin once more
    const drawn = naive.clone().applyQuaternion(planetGroup.getWorldQuaternion(new Quaternion()))
    expect(drawn.angleTo(station.clone().sub(centre))).toBeGreaterThan(0.5)
    layer.dispose()
  })

  for (const profile of [TOY, PSEUDO_REAL]) {
    it(`${profile.grade}: the marker on the turning planet sits under the station the layer places`, () => {
      for (const t of [0, 137.5, 1800, 9000]) expect(markerError(profile, t)).toBeLessThan(1e-4)
    })

    it(`${profile.grade}: the drawn past laps wave to ±51.6 deg`, () => {
      const { layer, track } = setup(profile, 5000)
      const pts = track.pastPoints
      let max = 0
      const v = new Vector3()
      for (let i = 0; i < pts.length / 3; i++) max = Math.max(max, Math.abs(latitudeDeg(v.fromArray(pts, i * 3).normalize())))
      expect(pts.length / 3).toBe(TRACK_PAST_LAPS * TRACK_SAMPLES_PER_LAP + 1)
      expect(max).toBeCloseTo(51.6, 0)
      layer.dispose()
    })
  }

  it('the day/night line is square to the star at every point', () => {
    const t = 2500
    const layer = new SystemLayer({ star: TOY.star, planets: TOY.planets, station: TOY.station, evict: false })
    layer.enter({ simTime: t, camera: cam })
    const star = (tt: number, out: Vector3) => starDirectionInBody(layer.frames, TOY.station.parent, tt, out)
    const track = new GroundTrack({ station: TOY.station, stationFrame: layer.frames.frame(TOY.station.id)!, unitsPerMetre: layer.params.unitsPerMetre, starDirection: star })
    track.update(t)
    const s = star(t, new Vector3())
    const pos = track.terminator!.geometry.getAttribute('position')
    const v = new Vector3()
    let worst = 0
    for (let i = 0; i < pos.count; i++) worst = Math.max(worst, Math.abs(v.fromBufferAttribute(pos, i).normalize().dot(s)))
    expect(worst).toBeLessThan(1e-5)
    // known negative: the same circle against another time's star is not square to it
    expect(Math.abs(v.fromBufferAttribute(pos, 0).normalize().dot(star(t + 1800, new Vector3())))).toBeGreaterThan(0.05)
    layer.dispose()
  })

  it('toy: the next lap crosses the equator 23 deg west of this one (ISS-like)', () => {
    const f = setup(TOY, 0)
    const frame = f.layer.frames.frame(TOY.station.id)!
    const T = stationOrbit(TOY.station).period
    const lon = (d: Vector3) => Math.atan2(d.z, d.x)
    const a = subPointInBody(frame, TOY.station.parent, 0)
    const b = subPointInBody(frame, TOY.station.parent, T)
    let shift = (lon(b) - lon(a)) * (180 / Math.PI)
    shift = ((((shift + 180) % 360) + 360) % 360) - 180
    expect(Math.abs(shift)).toBeCloseTo(23.2, 0)
    f.layer.dispose()
  })
})
