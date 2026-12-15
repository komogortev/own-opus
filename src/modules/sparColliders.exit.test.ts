/**
 * The Tern's spars are solid ashore (owner 2026-12-14, flying the readouts dev server, main + R5 + R6 WIP: "attempting to climb the sales to the entry
 * door, I figured they are non-objects, they are passable through. Add colliders to them"). "Sales" are her sail
 * spars: the parts of the `sails` pose set (`mastUp0/1`, `mastLo0/1`, `mastFinger0_*`, `mastFinger1_*`,
 * `mastFingerLo0_*`, `mastFingerLo1_*`), 0.6–1 m thick, 10–45 m long, folded forward past her bow; rev 47 marks them
 * `collide: false`, so her landed walk boxes (`ternDeckBoxes`) left them out. Each becomes an oriented box
 * (`ternSparBoxes`) at the sails' current pose, where it runs outside her hull (its root runs inside, along her decks).
 *
 * The scene (his screenshot): she rests nose down on the ground, `TILT_DEG` about her right, her lowest spar's tip
 * `TIP_M` above it. Where her lowest spar runs `CROSS_M` over the ground he walks at it across her (along her right),
 * from either side, on the world's surface with its own walker (toy and pseudo-real).
 *
 * Gates:
 * - He does not get through: his feet stay on the side he started from (her def x keeps its sign), both sides.
 * - KNOWN POSITIVE (her decks only, the build before): he walks through.
 * - Report only: walking up her lowest spar from its tip at `TILT_DEG` and at 55°, the height he gains (the walker's
 *   climb limit is `WALKER_PROFILE.slopeClimbDeg`).
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import { WALKER_PROFILE } from '@/layers/surface/SphereWalker'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { loadHeightmaps } from '@/universe/heightmaps'
import { PSEUDO_REAL, TOY, type ScaleProfile } from '@/universe/profiles'
import { YACHT_TERN_DRAFT, YACHT_TERN_DRAFT_DOORS, YACHT_TERN_DRAFT_POSES } from '@/entities/defs/yachtTernDraft'
import { pose, type PoseSet } from '@/entities/pose'
import { partObb, ternDeckBoxes, ternLandedSkip, ternSparBoxes, TERN_SPARS } from '@/station/ternWalk'

const DT = 1 / 60
const DEF = YACHT_TERN_DRAFT[0]!
const TILT_DEG = 30
const TIP_M = 0.3
const CROSS_M = 1.0
const START_M = 3

type V3 = [number, number, number]

/** A land site: a direction whose ground stands ≥ 5 m above the sea, with the ground within 1 m over 60 m around. */
function landSite(s: SurfaceLayer): Vector3 {
  const d = s.desc
  for (let lat = -60; lat <= 60; lat += 7) {
    for (let lon = 0; lon < 360; lon += 11) {
      const la = (lat * Math.PI) / 180
      const lo = (lon * Math.PI) / 180
      const dir = new Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo))
      const h0 = d.surfaceRadiusAt(dir) - d.radius
      if (h0 < 5) continue
      const t1 = new Vector3(0, 1, 0).cross(dir).normalize()
      const t2 = dir.clone().cross(t1)
      let flat = true
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const p = dir.clone().multiplyScalar(d.radius).addScaledVector(t1, 60 * a).addScaledVector(t2, 60 * b).normalize()
        if (Math.abs(d.surfaceRadiusAt(p) - d.radius - h0) > 1) flat = false
      }
      if (flat) return dir
    }
  }
  throw new Error('no flat land site')
}

/** The spars' axes in def metres (the def pose: the sails folded): each part's two ends. */
function sparSegments(): { name: string; a: Vector3; b: Vector3 }[] {
  return DEF.parts
    .filter((p) => TERN_SPARS.includes(p.name))
    .map((p) => {
      const o = partObb(p)
      const ax = new Vector3(0, 1, 0).applyQuaternion(o.quat).multiplyScalar(o.half.y)
      return { name: p.name, a: o.center.clone().sub(ax), b: o.center.clone().add(ax) }
    })
}

async function crossSpar(profile: ScaleProfile, mode: 'cross' | 'climb', opts: { spars?: boolean; side?: 1 | -1; tiltDeg?: number } = {}) {
  const { spars = true, side = -1, tiltDeg = TILT_DEG } = opts
  const planet = profile.station.parent
  const service = new ManualTileBuildService()
  const s = await SurfaceLayer.create({ service, spec: planet, haze: false })
  const d = s.desc
  const up = landSite(s)
  // her def frame on the ground: +y up, −z (her bow) along a tangent, then nose down about her right
  const fwd = new Vector3(0, 1, 0).cross(up).normalize()
  const right = fwd.clone().cross(up).normalize()
  const level = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, fwd.clone().negate()))
  const q = level.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (-tiltDeg * Math.PI) / 180))
  const pos = up.clone().multiplyScalar(d.surfaceRadiusAt(up))
  const toBody = (p: Vector3) => p.clone().applyQuaternion(q).add(pos)
  const height = (b: Vector3) => b.length() - d.surfaceRadiusAt(b.clone().normalize())
  const segs = sparSegments()
  // lower her until her lowest spar end stands `TIP_M` over the ground
  for (let k = 0; k < 3; k++) {
    const low = Math.min(...segs.flatMap((g) => [height(toBody(g.a)), height(toBody(g.b))]))
    pos.addScaledVector(up, TIP_M - low)
  }
  // the lowest spar: the one with the lowest end; along it, where it runs `CROSS_M` over the ground (def metres)
  const lowest = segs.reduce((m, g) => (Math.min(height(toBody(g.a)), height(toBody(g.b))) < Math.min(height(toBody(m.a)), height(toBody(m.b))) ? g : m))
  const [lo, hi] = height(toBody(lowest.a)) < height(toBody(lowest.b)) ? [lowest.a, lowest.b] : [lowest.b, lowest.a]
  let u0 = 0
  let u1 = 1
  for (let k = 0; k < 40; k++) {
    const m = (u0 + u1) / 2
    if (height(toBody(lo.clone().lerp(hi, m))) < CROSS_M) u0 = m
    else u1 = m
  }
  const crossDef = lo.clone().lerp(hi, u0)
  const pose = { position: pos.toArray(), quaternion: q.toArray() }
  s.physics.addBoxes('tern-decks', ternDeckBoxes(DEF, pose, ternLandedSkip(YACHT_TERN_DRAFT_DOORS)))
  if (spars) s.physics.addBoxes('tern-spars', ternSparBoxes(DEF, pose))
  // his start: `START_M` to one side of the crossing point (across her), heading across; or at the tip, heading up the spar
  const sideways = new Vector3(1, 0, 0).applyQuaternion(q)
  const along = hi.clone().sub(lo).applyQuaternion(q).projectOnPlane(up).normalize()
  const start = mode === 'cross' ? toBody(crossDef).addScaledVector(sideways, side * START_M) : toBody(lo).addScaledVector(along, -0.6)
  const heading = mode === 'cross' ? sideways.clone().multiplyScalar(-side) : along
  s.enter({ simTime: 0, camera: { position: start.toArray() as V3, quaternion: [0, 0, 0, 1] } })
  s.walker.placeAt(start.clone().normalize(), heading)
  const step = async () => {
    s.tick(DT)
    s.frame(DT)
    if (service.pending > 0) await service.flush()
  }
  for (let k = 0; k < 600 && !(s.groundReady && s.walker.grounded && k > 30); k++) await step()
  const inv = q.clone().invert()
  const defOf = (p: Vector3) => p.clone().sub(pos).applyQuaternion(inv)
  const x0 = defOf(s.walker.position).x
  const h0 = height(s.walker.position) - s.walker.footOffset
  s.input.forward = 1
  let far = side < 0 ? -Infinity : Infinity // the farthest he got across, toward the other side
  let climbed = 0
  for (let k = 0; k < 180; k++) {
    await step()
    const x = defOf(s.walker.position).x
    far = side < 0 ? Math.max(far, x) : Math.min(far, x)
    climbed = Math.max(climbed, height(s.walker.position) - s.walker.footOffset - h0)
  }
  s.input.forward = 0
  const r = { spar: lowest.name, crossY: crossDef.y, x0, far, climbed, grounded: s.walker.grounded }
  s.dispose()
  return r
}

describe("the Tern's spars are solid ashore", () => {
  beforeAll(loadHeightmaps)

  it('the spars are the sails pose set; folded, each piece outside her hull becomes a box (two lie wholly inside her)', () => {
    expect([...TERN_SPARS].sort()).toEqual(['mastFinger0_0', 'mastFinger0_1', 'mastFinger1_0', 'mastFinger1_1', 'mastFingerLo0_0', 'mastFingerLo0_1', 'mastFingerLo1_0', 'mastFingerLo1_1', 'mastLo0', 'mastLo1', 'mastUp0', 'mastUp1'])
    const boxes = ternSparBoxes(DEF, { position: [0, 0, 0], quaternion: [0, 0, 0, 1] })
    expect(boxes).toHaveLength(10) // mastFinger1_0 and mastFingerLo1_0 (22 m from her mast's foot) end inside her
    // none reaches into her hull (her corridors: the first build put mastLo0's root across the radio room)
    expect(Math.max(...boxes.map((b) => b.center[2]! + b.half[1]!))).toBeLessThan(-31)
  })

  it('raised (the sails pose), the spars stand where the pose puts them: the masts up and down, out past her hull', () => {
    const set = YACHT_TERN_DRAFT_POSES[0] as unknown as PoseSet
    const raised = pose(set, DEF.parts, 'raised', 'raised', 1)
    const boxes = ternSparBoxes(DEF, { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }, raised)
    const folded = ternSparBoxes(DEF, { position: [0, 0, 0], quaternion: [0, 0, 0, 1] })
    const top = Math.max(...boxes.map((b) => b.center[1]! + b.half[1]!))
    const bottom = Math.min(...boxes.map((b) => b.center[1]! - b.half[1]!))
    console.info(`[spar raised] ${boxes.length} boxes (folded ${folded.length}); they reach from ${bottom.toFixed(1)} to ${top.toFixed(1)} m in her y`)
    expect(boxes.length).toBeGreaterThan(0)
    // mastUp0 + mastUp1 straight up from y 9.48: 45 + 10.7 m; its box ends near the top
    expect(top).toBeGreaterThan(60)
    expect(bottom).toBeLessThan(-40)
    expect(boxes.map((b) => b.center.join())).not.toEqual(folded.map((b) => b.center.join()))
  })

  for (const [name, profile] of [['toy', TOY], ['pseudo-real', PSEUDO_REAL]] as const) {
    it(`${name}: KNOWN POSITIVE: with her decks only (the build before) he walks through her lowest spar`, async () => {
      const r = await crossSpar(profile, 'cross', { spars: false })
      console.info(`[spar KP] ${name}: ${r.spar} crossed at def y ${r.crossY.toFixed(2)}; his def x from ${r.x0.toFixed(2)} to ${r.far.toFixed(2)} m`)
      expect(r.x0).toBeLessThan(-2)
      expect(r.far).toBeGreaterThan(1)
    }, 600_000)

    for (const side of [-1, 1] as const) {
      it(`${name}: from her ${side < 0 ? 'port' : 'starboard'} side he cannot walk through her lowest spar`, async () => {
        const r = await crossSpar(profile, 'cross', { side })
        console.info(`[spar] ${name} ${side < 0 ? 'port' : 'starboard'}: ${r.spar} at def y ${r.crossY.toFixed(2)}; his def x from ${r.x0.toFixed(2)}, nearest ${r.far.toFixed(2)} m`)
        expect(Math.abs(r.x0)).toBeGreaterThan(2)
        expect(Math.sign(r.far)).toBe(side) // still on his own side
        expect(Math.abs(r.far)).toBeGreaterThan(0.3) // held off by the spar's box (0.4–0.5 m half width), not by luck
      }, 600_000)
    }
  }

  for (const tiltDeg of [TILT_DEG, 55]) {
    it(`toy: report: up her lowest spar from its tip at ${tiltDeg}° (climb limit ${WALKER_PROFILE.slopeClimbDeg}°)`, async () => {
      const r = await crossSpar(TOY, 'climb', { tiltDeg })
      console.info(`[spar climb] toy ${tiltDeg}°: ${r.spar}: 3 s walking up it from its tip, he gained ${r.climbed.toFixed(2)} m (grounded at the end ${r.grounded})`)
      expect(Number.isFinite(r.climbed)).toBe(true)
    }, 600_000)
  }
})
