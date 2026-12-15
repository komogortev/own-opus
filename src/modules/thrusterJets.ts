/**
 * The Tern's thruster jets (owner 2026-12-14): six groups on her hull's faces, each firing opposite the push it gives
 * (W the aft group, S the fore, D the port side's, A the starboard's, Shift the downward jets, C and V's pull to the
 * planet the upward-facing ones; the autopilot whichever match its push, so an oblique push lights two or three and
 * their exhaust, summed, points straight back along it). With no command, the dampers braking her fire against her
 * motion (`brakePush`). Landed, a push the ground ignores (no lift) lights nothing. They read the push
 * (`BenchPilot.lastThrust`), never her speed: coasting with no key and no autopilot nothing fires (W held at the cap, or
 * the autopilot holding its course, stays lit: the commanded push, the owner's choice). The same in air and in space; always on (not behind Z); frozen while paused.
 *
 * Exhaust: puffs released at a firing group's nozzle, fixed in what she steers by (the gauge's frame: `motionInCraft`
 * is her velocity against it), fading to nothing over `JETS.lifeS`; no push, no new puffs. Puffs are kept as offsets
 * from her (float32 stays fine far from the station), each falling back by her motion against that frame.
 *
 * The levelling assist turns her, it gives no push: no jets for it [known limit: the turn has no visible cause].
 */
import { AdditiveBlending, type Box3, BufferAttribute, BufferGeometry, ConeGeometry, Group, Mesh, MeshBasicMaterial, Points, PointsMaterial, Quaternion, Vector3, type Object3D } from 'three'
import { paint } from '@/render/palette'
import type { StationLayer } from '@/station/StationLayer'
import type { BenchPilot } from '@/forge/pilot'
import { worldPause } from '@/universe/pause'
import { hullPoints } from '@/vehicles/vesselHull'

/** Exhaust life, s (owner's range 0.5–1.5 s); puffs per second per group at full push; the most alive at once [proposal]. */
/** `minPower`: a group under it stays dark (her hull's turn leaves ~1e-12 on the others; seen on screen) [proposal]. */
export const JETS = { lifeS: 0.8, puffsPerS: 60, maxPuffs: 400, flameM: 2.2, puffPx: 5, minPower: 0.01 }

export type JetId = 'aft' | 'fore' | 'port' | 'starboard' | 'down' | 'up'

/** A group: where its exhaust blows (hull axes: forward −Z, right +X, up +Y), and which face of the hull it sits on. */
export interface JetGroup {
  id: JetId
  nozzle: Vector3
}

export const JET_GROUPS: readonly JetGroup[] = [
  { id: 'aft', nozzle: new Vector3(0, 0, 1) },
  { id: 'fore', nozzle: new Vector3(0, 0, -1) },
  { id: 'port', nozzle: new Vector3(-1, 0, 0) },
  { id: 'starboard', nozzle: new Vector3(1, 0, 0) },
  { id: 'down', nozzle: new Vector3(0, -1, 0) },
  { id: 'up', nozzle: new Vector3(0, 1, 0) },
]

/** How hard a group fires for a push (hull axes, length ≤ 1): its exhaust against the push, 0..1. */
export function jetPower(push: Vector3, g: JetGroup): number {
  const p = Math.min(1, -push.dot(g.nozzle))
  return p < JETS.minPower ? 0 : p
}

/** Damper braking: full above `fullMs` of her motion against what she steers by, none under `minMs` [proposal]. */
export const BRAKE = { fullMs: 2, minMs: 0.05 }

/**
 * The dampers' push (owner 2026-12-15: "Commanded push plus damper braking"): with no command the ship steers her
 * velocity to what she steers by (`Ship` mode 'damp': he let go, or the autopilot's stop), so its push is against her
 * motion; `vRel` that motion in hull axes. Null when the dampers are not braking.
 */
export function brakePush(mode: string, vRel: Vector3, out = new Vector3()): Vector3 | null {
  const v = vRel.length()
  if (mode !== 'damp' || v < BRAKE.minMs) return null
  return out.copy(vRel).multiplyScalar(-Math.min(1, v / BRAKE.fullMs) / v)
}

/** The jets' step: her steps are real seconds, the universe's time is them × the pace; capped at the puffs' life (a
 * skip, a stall, the orbit view's gap). */
export function jetDt(universeDt: number, scale: number): number {
  return scale > 0 && universeDt > 0 ? Math.min(JETS.lifeS, universeDt / scale) : 0
}

export interface JetInput {
  /** Her push in hull axes (length ≤ 1), or null: none. */
  push: Vector3 | null
  /** Her velocity against what she steers by, scene axes, m/s. */
  vRel: Vector3
  /** Her place in the scene, m. */
  her: Vector3
  /** Her hull's pose in the scene (her place, her turn). */
  hull: { position: Vector3; quaternion: { x: number; y: number; z: number; w: number } }
  paused: boolean
}

interface Puff {
  /** Its place from her, scene axes, m (review: absolute scene places in float32 broke into 64 m steps far out). */
  at: Vector3
  age: number
}

const _q = new Quaternion()

export class ThrusterJets {
  /** The flames, in her hull's axes: a sibling of her hull that follows it (in it, `hullPoints` could bake a lit flame
   * into her collision hull, review). */
  readonly flames = new Group()
  /** The exhaust: in the scene's axes, placed at her (its points her offsets). */
  readonly exhaust: Points
  private readonly powers = new Map<JetId, number>(JET_GROUPS.map((g) => [g.id, 0]))
  private readonly mounts = new Map<JetId, Vector3>()
  private readonly cones = new Map<JetId, Mesh>()
  private readonly owed = new Map<JetId, number>(JET_GROUPS.map((g) => [g.id, 0]))
  private readonly puffs: Puff[] = []
  private readonly her = new Vector3()
  private readonly pos: BufferAttribute
  private readonly col: BufferAttribute

  constructor(hull: Box3) {
    const c = hull.getCenter(new Vector3())
    const flameMat = new MeshBasicMaterial({ color: paint('yacht.jet'), transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false })
    for (const g of JET_GROUPS) {
      // the face centre the group sits on
      const m = c.clone()
      if (g.nozzle.x) m.x = g.nozzle.x > 0 ? hull.max.x : hull.min.x
      if (g.nozzle.y) m.y = g.nozzle.y > 0 ? hull.max.y : hull.min.y
      if (g.nozzle.z) m.z = g.nozzle.z > 0 ? hull.max.z : hull.min.z
      this.mounts.set(g.id, m)
      // a cone wide at the nozzle, tapering out along the exhaust (ConeGeometry's tip is +Y: its base moved to 0)
      const cone = new Mesh(new ConeGeometry(0.35, 1, 10).translate(0, 0.5, 0), flameMat)
      cone.name = `tern-jet:${g.id}`
      cone.position.copy(m)
      cone.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), g.nozzle)
      cone.visible = false
      this.cones.set(g.id, cone)
      this.flames.add(cone)
    }
    this.flames.name = 'tern-jets'
    const geo = new BufferGeometry()
    this.pos = new BufferAttribute(new Float32Array(JETS.maxPuffs * 3), 3)
    this.col = new BufferAttribute(new Float32Array(JETS.maxPuffs * 4), 4)
    geo.setAttribute('position', this.pos)
    geo.setAttribute('color', this.col)
    geo.setDrawRange(0, 0)
    this.exhaust = new Points(geo, new PointsMaterial({ color: paint('yacht.exhaust'), size: JETS.puffPx, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false }))
    this.exhaust.name = 'tern-exhaust'
    this.exhaust.frustumCulled = false
  }

  power(id: JetId): number {
    return this.powers.get(id)!
  }

  /** A group's place on the hull (hull axes). */
  mount(id: JetId): Vector3 {
    return this.mounts.get(id)!
  }

  /** Puffs alive. */
  live(): number {
    return this.puffs.length
  }

  /** The i-th oldest puff alive: its place (scene) and opacity. */
  particle(i: number): { at: Vector3; alpha: number } | undefined {
    const p = this.puffs[i]
    return p && { at: p.at.clone().add(this.her), alpha: 1 - p.age / JETS.lifeS }
  }

  /** `dt` the simulated time this frame stepped (0 paused): her move and her `vRel` are over the same span. */
  update(dt: number, s: JetInput): void {
    if (s.paused) return // all stands: the flames, the puffs, their fade
    // fixed in what she steers by: from her, each puff falls back by her motion against it
    for (const p of this.puffs) p.at.addScaledVector(s.vRel, -dt), (p.age += dt)
    this.her.copy(s.her)
    this.exhaust.position.copy(s.her)
    while (this.puffs.length && this.puffs[0]!.age >= JETS.lifeS - 1e-9) this.puffs.shift()
    _q.set(s.hull.quaternion.x, s.hull.quaternion.y, s.hull.quaternion.z, s.hull.quaternion.w)
    for (const g of JET_GROUPS) {
      const p = s.push ? jetPower(s.push, g) : 0
      this.powers.set(g.id, p)
      const cone = this.cones.get(g.id)!
      cone.visible = p > 0
      cone.scale.set(1, JETS.flameM * p, 1)
      // puffs owed at this power, released at the nozzle (scene)
      let owe = this.owed.get(g.id)! + (p > 0 ? JETS.puffsPerS * p * dt : 0)
      for (; owe >= 1; owe--) {
        if (this.puffs.length >= JETS.maxPuffs) this.puffs.shift()
        this.puffs.push({ at: this.mounts.get(g.id)!.clone().applyQuaternion(_q).add(s.hull.position).sub(s.her), age: 0 })
      }
      this.owed.set(g.id, p > 0 ? owe : 0)
    }
    this.draw()
  }

  private draw(): void {
    const n = this.puffs.length
    for (let i = 0; i < n; i++) {
      const p = this.puffs[i]!
      this.pos.setXYZ(i, p.at.x, p.at.y, p.at.z)
      this.col.setXYZW(i, 1, 1, 1, 1 - p.age / JETS.lifeS)
    }
    this.pos.needsUpdate = this.col.needsUpdate = true
    this.exhaust.geometry.setDrawRange(0, n)
  }

  dispose(): void {
    this.flames.removeFromParent()
    this.exhaust.removeFromParent()
    this.exhaust.geometry.dispose()
    ;(this.exhaust.material as PointsMaterial).dispose()
    for (const c of this.cones.values()) c.geometry.dispose()
    ;([...this.cones.values()][0]?.material as MeshBasicMaterial | undefined)?.dispose()
  }
}


const _push = new Vector3()
const _rel = new Vector3()
const _v = new Vector3()
const _qi = new Quaternion()

/**
 * Her push in hull axes: the commanded one (flight axes, turned back by her hull's turn in the flight frame), but none
 * landed unless it lifts her (as `Ship`: an up part over 0.05, else the ground ignores it); else, given `braking` (she
 * has stepped since the take), the dampers braking her (her motion, craft axes, turned back by her hull's turn there).
 */
function pushOf(p: BenchPilot, group: Object3D, vRel: Vector3, braking: boolean): Vector3 | null {
  if (p.lastThrust.lengthSq() > 1e-12) {
    if (p.ship.mode === 'landed' && p.lastThrust.dot(_v.copy(p.ship.rel).normalize()) <= 0.05) return null
    return _push.copy(p.lastThrust).applyQuaternion(_qi.copy(p.ship.object.quaternion).invert())
  }
  return braking ? brakePush(p.ship.mode, _v.copy(vRel).applyQuaternion(_qi.copy(group.quaternion).invert()), _push) : null
}

/** Mount the jets on the Tern at the helm (`pilot` while he holds it): flames on her hull, exhaust in the outside scene. */
export function mountTernJets(layer: StationLayer, pilot: () => BenchPilot | undefined, pause: { readonly paused: boolean } = worldPause): () => void {
  let jets: ThrusterJets | null = null
  let on: Object3D | null = null
  let simAt = NaN
  let wasHeld = false
  let takeAt = Infinity
  const f = () => {
    const group = layer.outside.tern.loaded?.group
    if (!group) return
    if (on !== group) {
      jets?.dispose()
      jets = new ThrusterJets(hullPoints(group).box) // her visible hull, exact, in her axes (the helm's own)
      layer.outside.scene.add(jets.flames, jets.exhaust)
      on = group
    }
    jets!.flames.position.copy(group.position)
    jets!.flames.quaternion.copy(group.quaternion)
    // the simulated time stepped since the last frame (fixed steps), not the frame's: review, puffs wobbled at 144 Hz
    // and lurched on a slow frame
    const dt = Number.isFinite(simAt) ? jetDt(layer.simTime - simAt, layer.time.scale) : 0
    simAt = layer.simTime
    const p = pilot()
    if (p && !wasHeld) takeAt = layer.simTime // a fresh take: her reference is stale until her first step
    wasHeld = !!p
    const vRel = (p && p.motionInCraft(_rel)) ?? _rel.set(0, 0, 0)
    jets!.update(dt, { push: p ? pushOf(p, group, vRel, layer.simTime > takeAt) : null, vRel, her: group.position, hull: group, paused: pause.paused })
  }
  layer.beforeOutside.add(f)
  return () => {
    layer.beforeOutside.delete(f)
    jets?.dispose()
  }
}
