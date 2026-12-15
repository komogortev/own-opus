/**
 * Station-a: an orbital station round planet-a, defined ONCE in metres like the bodies in
 * `scale.ts` (which it reads and never changes). Its interior sector is walked in station-local
 * metres under artificial gravity; its orbit is a frame in the frame tree (`frames.ts`).
 *
 * Orbit: circular, 4 km above planet-a's sea level (r = 6 km, inside its 16 km SOI), period from
 * planet-a's real μ = g·R² (≈ 466 s): the station orbits under the same gravity the ship feels.
 * From 6 km planet-a (R 2 km) spans 2·asin(2/6) ≈ 39° of sky through the windows.
 */
import { EARTH_G, PLANET_A, TOY_SPIN_PERIOD_S, TOY_STATION_ALTITUDE_M, type PlanetSpec } from './scale'
import { CarriedFrame, circularPeriod, makePose, OrbitFrame, RootFrame, SpinFrame, worldPose, type Attitude, type Frame, type Pose } from './frames'
import type { KeplerOrbit } from '@/layers/system/orbit'
import { Vector3 } from 'three'

export interface StationSpec {
  id: string
  /** The body it orbits. */
  parent: PlanetSpec
  /** Height of the orbit above the parent's sea level, m. */
  altitudeM: number
  attitude: Attitude
  /** Artificial gravity along station −Y, m/s² (owner 2026-11-30: artificial, 1 g). */
  artificialG: number
  /**
   * Orbit inclination to the planet's equator, degrees (owner 2026-12-05: "imitate the actual satellite movement around
   * the Earth, the wave pattern"): with the planet turning under it, the track waves and each lap passes over other
   * ground. Default 51.6 (the ISS's) `[proposal]`; 0 = an equatorial orbit.
   */
  inclinationDeg?: number
  /** `cap-nadir` only: the cap's angle off nadir, degrees (Q120); unset = 0. */
  capTiltDeg?: number
}

export const STATION_A: StationSpec = {
  id: 'station-a',
  parent: PLANET_A,
  altitudeM: TOY_STATION_ALTITUDE_M,
  // Q118 (owner 2026-12-05, "All as Recommended"): the cap (cupola) faces the planet, as the ISS Cupola faces Earth;
  // it was inertial (the planet swept round the side windows; the cap faced away half of each orbit).
  attitude: 'cap-nadir',
  // Q120 (owner 2026-12-05: "visible from all decks … About ¾", 67.5°), then Q124 (owner 2026-12-05, after playing it:
  // "another 90 degrees towards bottom, towards Earth … standing next to the Earth"). Built at 112.5° first, then the
  // ledge round deck 2 (the wide drum's roof) was found to hide every downward view from deck 2; owner: "90° axis
  // horizontal (Recommended)": lying beside the planet, which stands on the horizon in every deck's windows (toy: deck 1
  // 88 %, deck 2 53 %, deck 3 75 % at the glass, `deckView.measure.test.ts`). Re-entry for a bottom-lean past 90°: the
  // shrink reshapes the drums so no ledge sits under a deck's strip.
  // Q124 amended (owner 2026-12-05, after playing 90°: "keep the current rotation. Maybe if you could tilt it another
  // 10-20 degrees with the bottom towards Earth, we'll still make it visible"): 100°, the least of his range. Toy at the
  // glass: deck 1 90 %, deck 2 18 %, deck 3 47 % (105° leaves deck 2 8 %, 110° 1 %: the ledge). A taller window does
  // not help decks 2–3 (measured with sill 0.2 / head 5.6: same numbers); only the shrink's ledge does.
  capTiltDeg: 100,
  artificialG: EARTH_G,
  inclinationDeg: 51.6,
}

/** The station's orbit round its parent, metres (circular, tilted by `inclinationDeg` about X from the parent's XZ plane). */
export function stationOrbit(spec: StationSpec): KeplerOrbit {
  const r = spec.parent.radiusM + spec.altitudeM
  return {
    semiMajorAxis: r,
    eccentricity: 0,
    period: circularPeriod(spec.parent.surfaceGravity, spec.parent.radiusM, r),
    phase: 0,
    inclination: ((spec.inclinationDeg ?? 0) * Math.PI) / 180,
  }
}

/**
 * A planet's `rotation.y` at universe time t, radians: the one place both the system layer and the station's window
 * turn planets. Prograde (Q102, owner 2026-12-05: "prograde"): the same sense as the orbits (`orbitPosition` runs
 * +X → +Z; a three.js turn about Y by r carries angle a to a − r, so r runs negative), as Earth turns under the ISS.
 */
export function planetSpinAngle(planet: Pick<PlanetSpec, 'rotationPeriodS'>, t: number): number {
  const period = planet.rotationPeriodS ?? TOY_SPIN_PERIOD_S
  return Number.isFinite(period) ? -(t * 2 * Math.PI) / period : 0
}

/**
 * The one frame tree of the system (UNIVERSE-RUNTIME S2: "one source for poses"): the star-centred root, each planet
 * on its orbit, each planet's moon on its orbit round it, and the station on its orbit round its parent. The system
 * layer, the station's window backdrop and the orbit view all place bodies from this tree at the world's clock, so
 * they cannot drift apart; before it each composed `orbitPosition` its own way.
 */
export class UniverseFrames {
  readonly system: Frame = new RootFrame('system')
  readonly station: OrbitFrame | null = null
  private readonly byId = new Map<string, OrbitFrame>()
  private readonly carriedById = new Map<string, CarriedFrame>()
  private readonly bodyById = new Map<string, SpinFrame>()
  private readonly specById = new Map<string, PlanetSpec>()

  /** The planets the tree was built from, in profile order (PLAN S4 H4.6: the Tern's flight frame reads them). */
  readonly planets: readonly PlanetSpec[]
  /** Every body with a ground: the planets, then their moons (`systemBodies`; H4.6b: the Tern lands on each). */
  readonly bodies: readonly PlanetSpec[]

  constructor(planets: readonly PlanetSpec[], station?: StationSpec) {
    this.planets = planets
    this.bodies = systemBodies(planets)
    for (const p of planets) this.addPlanet(p)
    if (station) {
      const parent = this.byId.get(station.parent.id) ?? this.addPlanet(station.parent)
      this.station = new OrbitFrame(station.id, parent, stationOrbit(station), station.attitude, station.capTiltDeg ?? 0)
    }
  }

  private addPlanet(p: PlanetSpec): OrbitFrame {
    const f = new OrbitFrame(p.id, this.system, p.orbit, 'inertial')
    this.specById.set(p.id, p)
    this.byId.set(p.id, f)
    if (p.moon) this.byId.set(p.moon.id, new OrbitFrame(p.moon.id, f, p.moon.orbit, 'inertial'))
    return f
  }

  /** A body's frame (planet or moon), or the station's by its id. */
  frame(id: string): OrbitFrame | undefined {
    return this.station?.id === id ? this.station : this.byId.get(id)
  }

  /** The carried frame `id` (a ship) under `parentId`; made on first ask, the same one after. */
  carry(id: string, parentId: string): CarriedFrame {
    const had = this.carriedById.get(id)
    if (had) return had
    if (id.endsWith(BODY_SUFFIX)) throw new Error(`"${id}": a carried frame may not take a turning frame's name`) // review of A0: it would shadow it
    const parent = this.node(parentId) // a turning surface too (`<planet>:body`, review of A0)
    const f = new CarriedFrame(id, parent)
    this.carriedById.set(id, f)
    return f
  }

  /**
   * A planet's turning surface frame (PLAN shared-frame A0): under the planet's inertial frame, turned by
   * `planetSpinAngle`; made on first ask, the same one after. Its id is `<planet>:body`.
   */
  body(planetId: string): SpinFrame {
    const had = this.bodyById.get(planetId)
    if (had) return had
    const spec = this.specById.get(planetId)
    const parent = this.byId.get(planetId)
    if (!spec || !parent) throw new Error(`no planet "${planetId}" for a body frame (moons have no turning frame yet)`)
    const f = new SpinFrame(`${planetId}${BODY_SUFFIX}`, parent, (t) => planetSpinAngle(spec, t))
    this.bodyById.set(planetId, f)
    return f
  }

  /** Any frame on the tree by id: a body, the station, a carried frame, or a planet's turning frame (`<planet>:body`). */
  node(id: string): Frame {
    const f = this.frame(id) ?? this.carriedById.get(id) ?? (id.endsWith(BODY_SUFFIX) ? this.body(id.slice(0, -BODY_SUFFIX.length)) : undefined)
    if (!f) throw new Error(`no frame "${id}"`)
    return f
  }

  /** World pose (star-centred metres) of a body, the station or a carried frame at universe time `t`. */
  pose(id: string, t: number, out: Pose = makePose()): Pose {
    return worldPose(this.node(id), t, out)
  }
}

/**
 * Every body with a ground, in one order: the planets as the profile lists them, then their moons (H4.6b). A planet's
 * index is the same in both lists, so its surface part keeps its key (`world/surfacePart.ts`).
 */
export function systemBodies(planets: readonly PlanetSpec[]): PlanetSpec[] {
  return [...planets, ...planets.flatMap((p) => (p.moon ? [p.moon] : []))]
}

/** A planet's turning frame's id is the planet's with this suffix (`UniverseFrames.body`). */
export const BODY_SUFFIX = ':body'

const Y_AXIS = new Vector3(0, 1, 0)
const scratchPose = makePose()

/**
 * Unit direction from a planet's centre to the star, in the planet's own turning frame (the one its ground is built in),
 * at universe time t (UNIVERSE-RUNTIME S4: the surface's sun). The planet turns by `rotation.y = planetSpinAngle`, which
 * carries a body vector b to the world as Ry(spin)·b, so the star's world direction comes back with Ry(−spin).
 */
export function starDirectionInBody(frames: UniverseFrames, planet: PlanetSpec, t: number, out = new Vector3()): Vector3 {
  frames.pose(planet.id, t, scratchPose)
  return out.copy(scratchPose.position).negate().normalize().applyAxisAngle(Y_AXIS, -planetSpinAngle(planet, t))
}

export interface StationFrames {
  system: Frame
  planet: OrbitFrame
  /** The parent's moon (Q100), when it has one. */
  moon?: OrbitFrame
  station: OrbitFrame
}

/** The station's branch of the one tree: system → its planet (→ moon) → station. */
export function stationFrames(spec: StationSpec = STATION_A): StationFrames {
  const u = new UniverseFrames([], spec)
  const moonId = spec.parent.moon?.id
  return { system: u.system, planet: u.frame(spec.parent.id)!, moon: moonId ? u.frame(moonId) : undefined, station: u.station! }
}
