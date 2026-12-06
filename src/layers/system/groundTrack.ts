/**
 * The station's ground track drawn on its planet (owner 2026-12-05: "the station does not have sinusoid like the NASA
 * satellites are shown on the maps ... it makes it hard for me to visualize the rotation, the sinusoid"). The point
 * under the station, sampled over the last laps and the next one, in the planet's own turning frame, so the line turns
 * with the ground like a track painted on it: each new lap lands further west (`orbitTimings.ts`).
 *
 * Also an equator and a graticule (every 30 degrees), so the planet's turn reads against fixed lines. `G` in the orbit
 * view toggles the whole overlay (`StationOrbit.ts`).
 *
 * Geometry: the station's offset from its planet (`OrbitFrame.localPose`, inertial metres) carried into the planet's body
 * frame by undoing the planet's turn (`rotation.y = planetSpinAngle`, three.js Ry: body = Ry(-spin) * world), exactly as
 * `starDirectionInBody` does for the sun.
 */
import { BufferAttribute, BufferGeometry, Group, Line, LineBasicMaterial, LineLoop, Mesh, MeshBasicMaterial, Points, PointsMaterial, Vector3 } from 'three'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import type { Frame } from '@/universe/frames'
import { makePose } from '@/universe/frames'
import { geoLatDeg } from '@/prefabs/planet/generatePlanet'
import { PALETTE } from '@/render/palette'
import { planetSpinAngle, stationOrbit, type StationSpec } from '@/universe/station'

const Y = new Vector3(0, 1, 0)
const DEG = Math.PI / 180

/** Laps drawn behind the station and ahead of it, and samples per lap. */
export const TRACK_PAST_LAPS = 2
export const TRACK_NEXT_LAPS = 1
export const TRACK_SAMPLES_PER_LAP = 256

const scratch = makePose()

/** Unit direction, in the planet's turning (body) frame, from its centre to the point under the station at time t. */
export function subPointInBody(stationFrame: Frame, planet: Parameters<typeof planetSpinAngle>[0], t: number, out = new Vector3()): Vector3 {
  stationFrame.localPose(t, scratch)
  return out.copy(scratch.position).normalize().applyAxisAngle(Y, -planetSpinAngle(planet, t))
}

/** Geographic latitude (deg) of a body-frame direction (north = −Y, `PLANET_NORTH_Y`). */
export const latitudeDeg = (d: Vector3): number => geoLatDeg(d)

function lineOf(n: number, color: number, opacity: number, loop = false): Line {
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3))
  const mat = new LineBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false })
  const line = loop ? new LineLoop(geo, mat) : new Line(geo, mat)
  line.frustumCulled = false
  line.renderOrder = 2
  return line
}

/** A circle of latitude (deg) or a meridian (lon deg), radius r, as `n` points. */
function graticuleLine(kind: 'lat' | 'lon', deg: number, r: number, n: number, color: number, opacity: number): Line {
  const line = lineOf(n, color, opacity, true)
  const pos = line.geometry.getAttribute('position') as BufferAttribute
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI
    if (kind === 'lat') {
      const c = Math.cos(deg * DEG)
      pos.setXYZ(i, r * c * Math.cos(a), r * Math.sin(deg * DEG), r * c * Math.sin(a))
    } else {
      pos.setXYZ(i, r * Math.cos(a) * Math.cos(deg * DEG), r * Math.sin(a), r * Math.cos(a) * Math.sin(deg * DEG))
    }
  }
  return line
}

/** A fat line (screen-space width in px, `Line2`): the laps must read from the whole-planet zoom, where 1 px vanishes. */
function fatLine(n: number, color: number, widthPx: number, opacity: number): { line: Line2; points: Float32Array } {
  const points = new Float32Array(n * 3)
  const geo = new LineGeometry()
  geo.setPositions(points)
  const mat = new LineMaterial({ color, linewidth: widthPx, transparent: opacity < 1, opacity, depthWrite: false })
  const line = new Line2(geo, mat)
  line.frustumCulled = false
  line.renderOrder = 2
  return { line, points }
}

export interface GroundTrackOptions {
  station: StationSpec
  stationFrame: Frame
  /** Layer units per metre. */
  unitsPerMetre: number
  /** Unit direction to the star in the planet's body frame at t (`starDirectionInBody`): draws the day/night line. */
  starDirection?: (t: number, out: Vector3) => Vector3
}

/** The overlay: a child of the planet's group (it turns with the ground); `update(t)` re-samples it round time t. */
export class GroundTrack {
  readonly group = new Group()
  readonly past: Line2
  readonly next: Line2
  /** Body-frame positions (layer units) of the past laps' and the next lap's samples, oldest first. */
  readonly pastPoints: Float32Array
  readonly nextPoints: Float32Array
  /** The point under the station now, a fixed 9 px dot at any zoom. */
  readonly marker: Points
  /** The day/night line: the great circle square to the star (none without `starDirection`). */
  readonly terminator: Line | null
  private readonly radius: number
  private readonly period: number
  private lastT = Number.NaN
  private readonly d = new Vector3()

  constructor(private readonly o: GroundTrackOptions) {
    const planet = o.station.parent
    const u = o.unitsPerMetre
    // Above the highest ground, so mountains never hide it; the depth test still hides the far side.
    this.radius = planet.radiusM * (1 + planet.relief * 1.1 + 0.004) * u
    this.period = stationOrbit(o.station).period
    this.group.name = 'ground-track'
    ;({ line: this.past, points: this.pastPoints } = fatLine(TRACK_PAST_LAPS * TRACK_SAMPLES_PER_LAP + 1, PALETTE['orbit.track.past'], 3, 0.95))
    this.past.name = 'ground-track:past'
    ;({ line: this.next, points: this.nextPoints } = fatLine(TRACK_NEXT_LAPS * TRACK_SAMPLES_PER_LAP + 1, PALETTE['orbit.track.next'], 2, 0.7))
    this.next.name = 'ground-track:next'
    const dot = new BufferGeometry()
    dot.setAttribute('position', new BufferAttribute(new Float32Array(3), 3))
    this.marker = new Points(dot, new PointsMaterial({ color: PALETTE['orbit.track.now'], size: 9, sizeAttenuation: false, depthWrite: false }))
    this.marker.frustumCulled = false
    this.marker.name = 'ground-track:sub-point'
    this.marker.renderOrder = 3
    this.group.add(this.past, this.next, this.marker)
    const grid = new Group()
    grid.name = 'ground-track:graticule'
    const gr = this.radius * 0.999
    grid.add(graticuleLine('lat', 0, gr, 256, PALETTE['orbit.grid'], 0.6)) // the equator, brighter
    for (const lat of [-60, -30, 30, 60]) grid.add(graticuleLine('lat', lat, gr, 192, PALETTE['orbit.grid'], 0.18))
    for (let lon = 0; lon < 180; lon += 30) grid.add(graticuleLine('lon', lon, gr, 192, PALETTE['orbit.grid'], lon === 0 ? 0.45 : 0.18))
    // The station's turning points: the latitude band it sweeps (±inclination).
    const inc = o.station.inclinationDeg ?? 0
    if (inc > 0) for (const s of [-1, 1]) grid.add(graticuleLine('lat', s * inc, gr, 192, PALETTE['orbit.track.past'], 0.22))
    this.group.add(grid)
    this.terminator = o.starDirection ? lineOf(256, PALETTE['orbit.terminator'], 0.7, true) : null
    if (this.terminator) {
      this.terminator.name = 'ground-track:terminator'
      this.group.add(this.terminator)
    }
  }

  /** Re-samples the lines round universe time t (only when t moved by more than a sample's span). */
  update(t: number): void {
    const step = this.period / TRACK_SAMPLES_PER_LAP
    if (Math.abs(t - this.lastT) < step * 0.5) return this.placeMarker(t)
    this.lastT = t
    const fill = (line: Line2, points: Float32Array, t0: number) => {
      for (let i = 0; i < points.length / 3; i++) {
        subPointInBody(this.o.stationFrame, this.o.station.parent, t0 + i * step, this.d).multiplyScalar(this.radius)
        points[i * 3] = this.d.x
        points[i * 3 + 1] = this.d.y
        points[i * 3 + 2] = this.d.z
      }
      line.geometry.setPositions(points)
    }
    fill(this.past, this.pastPoints, t - TRACK_PAST_LAPS * this.period)
    fill(this.next, this.nextPoints, t)
    this.placeTerminator(t)
    this.placeMarker(t)
  }

  private readonly s = new Vector3()
  private readonly a = new Vector3()
  private readonly b = new Vector3()

  private placeTerminator(t: number): void {
    if (!this.terminator || !this.o.starDirection) return
    const s = this.o.starDirection(t, this.s).normalize()
    this.a.crossVectors(s, Math.abs(s.y) < 0.9 ? Y : new Vector3(1, 0, 0)).normalize()
    this.b.crossVectors(s, this.a)
    const pos = this.terminator.geometry.getAttribute('position') as BufferAttribute
    const r = this.radius * 1.001
    for (let i = 0; i < pos.count; i++) {
      const th = (i / pos.count) * 2 * Math.PI
      pos.setXYZ(i, r * (this.a.x * Math.cos(th) + this.b.x * Math.sin(th)), r * (this.a.y * Math.cos(th) + this.b.y * Math.sin(th)), r * (this.a.z * Math.cos(th) + this.b.z * Math.sin(th)))
    }
    pos.needsUpdate = true
  }

  private placeMarker(t: number): void {
    subPointInBody(this.o.stationFrame, this.o.station.parent, t, this.d).multiplyScalar(this.radius)
    this.marker.position.copy(this.d)
  }

  /** The canvas size in px (fat lines need it to size their width). */
  setResolution(w: number, h: number): void {
    ;(this.past.material as LineMaterial).resolution.set(w, h)
    ;(this.next.material as LineMaterial).resolution.set(w, h)
  }

  set visible(v: boolean) {
    this.group.visible = v
  }

  get visible(): boolean {
    return this.group.visible
  }

  dispose(): void {
    this.group.removeFromParent()
    this.group.traverse((o) => {
      const m = o as Mesh
      m.geometry?.dispose()
      ;(m.material as MeshBasicMaterial | undefined)?.dispose()
    })
  }
}
