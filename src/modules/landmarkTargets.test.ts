/**
 * Landmarks at the helm (owner 2026-12-14: Olympus Mons, "Yes, pseudo-real"): the lat/lon convention checked against the
 * real maps, pseudo-real only, inside the body's SOI only, hidden past the limb. Without a body to place on (as before
 * R6 e) there are none.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { heightmapFor, loadHeightmaps } from '@/universe/heightmaps'
import { LANDMARKS, landmarksFor } from '@/universe/landmarks'
import { PSEUDO_REAL, TOY } from '@/universe/profiles'
import { UniverseFrames, planetSpinAngle } from '@/universe/station'
import { bodyDirection, bracketTargets, selectBrackets } from './bracketTargets'
import { placesBody } from './bracketsMount'
import { placesOn } from './helmReadouts'
import type { StationLayer } from '@/station/StationLayer'
import { geoLatDeg, geoLonDeg } from '@/prefabs/planet/generatePlanet'
import type { BenchPilot } from '@/forge/pilot'

beforeAll(loadHeightmaps)

/** The map's byte at a lat/lon (nearest pixel; the game's sampler's u, v). */
function byteAt(id: 'earth' | 'mars', lat: number, lon: number): number {
  const m = heightmapFor(id)
  const c = Math.floor((0.5 + lon / 360) * m.width) % m.width
  const r = Math.min(m.height - 1, Math.floor((0.5 - lat / 180) * m.height))
  return m.data[r * m.width + ((c + m.width) % m.width)]!
}

/** The highest pixel within ±win° of a place: its lat/lon. */
function highestNear(id: 'earth' | 'mars', lat: number, lon: number, win: number, lowest = false) {
  let best = { lat, lon, v: lowest ? Infinity : -Infinity }
  for (let a = lat - win; a <= lat + win; a += 0.25) for (let o = lon - win; o <= lon + win; o += 0.25) {
    const v = byteAt(id, a, o)
    if (lowest ? v < best.v : v > best.v) best = { lat: a, lon: o, v }
  }
  return best
}

const arcKm = (a: { lat: number; lon: number }, b: { lat: number; lon: number }, rKm: number) => {
  const d = bodyDirection(a.lat, a.lon).angleTo(bodyDirection(b.lat, b.lon))
  return d * rKm
}

describe('the lat/lon convention against the real maps', () => {
  const olympus = LANDMARKS.mars.find((l) => l.name === 'Olympus Mons')!
  it('Olympus Mons: the MOLA map reads 243 of 255 there, and Mars\'s highest pixel lies on its flank within 120 km (its caldera a pit, the map 0.7° a pixel); KNOWN POSITIVE the other readings of the longitude land low', () => {
    const at = byteAt('mars', olympus.latDeg, olympus.lonDeg)
    expect(at).toBeGreaterThan(0.9 * heightmapFor('mars').maxValue!)
    const top = highestNear('mars', olympus.latDeg, olympus.lonDeg, 8)
    expect(top.v).toBe(heightmapFor('mars').maxValue) // the planet's highest
    expect(arcKm(top, { lat: olympus.latDeg, lon: olympus.lonDeg }, 3389.5)).toBeLessThan(120)
    for (const [lat, lon] of [[olympus.latDeg, -olympus.lonDeg], [olympus.latDeg, olympus.lonDeg + 180], [-olympus.latDeg, olympus.lonDeg]]) expect(byteAt('mars', lat!, lon!)).toBeLessThan(0.4 * at) // west-positive, 0–360 slipped, south
  })
  it('Hellas Planitia: on the map\'s low ground (bottom 10 %), Mars\'s deepest pixel inside its basin (within 700 km of its centre; the basin is ~2,300 km wide); Everest on the GEBCO map\'s top band', () => {
    const h = LANDMARKS.mars.find((l) => l.name === 'Hellas Planitia')!
    expect(byteAt('mars', h.latDeg, h.lonDeg)).toBeLessThan(0.1 * heightmapFor('mars').maxValue!)
    expect(byteAt('mars', h.latDeg, -h.lonDeg)).toBeGreaterThan(3 * byteAt('mars', h.latDeg, h.lonDeg)) // KNOWN POSITIVE mirrored
    const low = highestNear('mars', h.latDeg, h.lonDeg, 12, true)
    expect(low.v).toBe(0) // the planet's lowest
    expect(arcKm(low, { lat: h.latDeg, lon: h.lonDeg }, 3389.5)).toBeLessThan(700)
    const e = LANDMARKS.earth.find((l) => l.name === 'Everest')!
    const top = highestNear('earth', e.latDeg, e.lonDeg, 3)
    expect(byteAt('earth', e.latDeg, e.lonDeg)).toBeGreaterThan(0.7 * heightmapFor('earth').maxValue!) // the map's top band: 170 of 226 (0.7° pixels smooth the peak into the ridge; the local top, 218, lies 259 km off)
    expect(byteAt('earth', e.latDeg, -e.lonDeg)).toBeLessThan(0.3 * top.v) // KNOWN POSITIVE mirrored: the Americas' sea
  })
})

describe('bodyDirection is the game\'s own convention (review: the map checks above never went through it)', () => {
  it('round trip through geoLatDeg / geoLonDeg, and the planet\'s own sampler direction reads Olympus high; KNOWN POSITIVE its mirror reads low', () => {
    for (const [lat, lon] of [[18.65, -133.8], [-42.4, 70.5], [0, 0], [60, 170], [-10, -90]]) {
      const d = bodyDirection(lat!, lon!)
      expect(geoLatDeg(d)).toBeCloseTo(lat!, 6)
      expect(geoLonDeg(d)).toBeCloseTo(lon!, 6)
    }
    // the sampler's u, v from the direction itself (generatePlanet's sampleHeightmap)
    const m = heightmapFor('mars')
    const read = (d: Vector3) => {
      const u = 0.5 + Math.atan2(d.z, d.x) / (2 * Math.PI)
      const v = 0.5 - Math.asin(-d.y) / Math.PI
      return m.data[Math.min(m.height - 1, Math.floor(v * m.height)) * m.width + (Math.floor(u * m.width) % m.width)]!
    }
    expect(read(bodyDirection(18.65, -133.8))).toBeGreaterThan(0.9 * m.maxValue!)
    expect(read(bodyDirection(18.65, 133.8))).toBeLessThan(0.4 * m.maxValue!)
    expect(read(bodyDirection(-18.65, -133.8))).toBeLessThan(0.4 * m.maxValue!)
  })
})

describe('the gates: the SOI and the grade', () => {
  const pilot = (id: string | null) => ({ ship: { frame: id ? { id } : null } }) as unknown as BenchPilot
  it('places on: the body she is in the SOI of; off (toy), none even in the Moon\'s SOI; between bodies none', () => {
    expect(placesBody(pilot('planet-b'), true)).toBe('planet-b')
    expect(placesBody(pilot('moon'), false)).toBeNull()
    expect(placesBody(pilot(null), true)).toBeNull()
  })
  it('the grade gate: on with the pseudo-real station (its planet has a height map), off on toy; KNOWN POSITIVE the toy Moon would match by id without it', () => {
    const on = (spec: unknown) => placesOn({ spec } as unknown as Pick<StationLayer, 'spec'>)
    expect(on(PSEUDO_REAL.station)).toBe(true)
    expect(on(TOY.station)).toBe(false)
    expect(landmarksFor({ id: 'moon' }).length).toBeGreaterThan(0)
  })
})

describe('landmarks as targets', () => {
  const frames = new UniverseFrames(PSEUDO_REAL.planets, PSEUDO_REAL.station)
  const mars = PSEUDO_REAL.planets.find((p) => p.heightmap?.id === 'mars')!
  const t = 5000
  const station = { center: new Vector3(), radius: 800 }

  it('pseudo-real, inside Mars\'s SOI: its three places, each on its surface at its lat/lon turned with the planet; outside it none', () => {
    const ts = bracketTargets(frames, PSEUDO_REAL.station.id, station, t, undefined, mars.id)
    const places = ts.filter((g) => g.cls === 'Place')
    expect(places.map((g) => g.name)).toEqual(landmarksFor(mars).map((l) => l.name))
    const pose = frames.pose(mars.id, t)
    const om = places.find((g) => g.name === 'Olympus Mons')!
    const expected = bodyDirection(18.65, 226.2 - 360).applyAxisAngle(new Vector3(0, 1, 0), planetSpinAngle(mars, t)).multiplyScalar(mars.radiusM).add(pose.position)
    expect(om.world.distanceTo(expected)).toBeLessThan(2)
    expect(bracketTargets(frames, PSEUDO_REAL.station.id, station, t).some((g) => g.cls === 'Place')).toBe(false) // KNOWN POSITIVE as main: none
  })

  it('a place on the far side is hidden by its own planet; KNOWN POSITIVE on the near side it shows', () => {
    const ts = bracketTargets(frames, PSEUDO_REAL.station.id, station, t, undefined, mars.id)
    const body = ts.find((g) => g.id === mars.id)!
    const om = ts.find((g) => g.name === 'Olympus Mons')!
    const out = om.scene.clone().sub(body.scene).normalize()
    const look = (eye: Vector3) => {
      const project = (p: Vector3) => {
        const d = p.clone().sub(eye)
        const fwd = om.scene.clone().sub(eye).normalize()
        return d.dot(fwd) > 0 ? { x: 800, y: 450 } : null
      }
      return selectBrackets([body, om], eye, project, 700).filter((g) => !g.dot).map((g) => g.t.name)
    }
    expect(look(body.scene.clone().addScaledVector(out, 3 * mars.radiusM))).toEqual(['Olympus Mons'])
    expect(look(body.scene.clone().addScaledVector(out, -3 * mars.radiusM))).toEqual([])
  })

  it('toy: no body has places (the mount passes none on toy; its moon would match by id, so the grade gates it)', () => {
    expect(landmarksFor(TOY.planets[0]!)).toEqual([])
    expect(landmarksFor(TOY.planets[1]!)).toEqual([])
  })
})

