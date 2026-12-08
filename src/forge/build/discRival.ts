/**
 * PARKED 2026-12-06 (owner: yachts are now shaped live on the bench; rival models paused). Kept loadable as
 * `__forge.builders.disc()`; no further work until the owner reopens the rivals.
 *
 * The disc family's base (Forge F0, 2026-12-06) [proposal]: the first hero build, superseded as Tern by owner L8-L11
 * (Tern is now the faceted hull, `build/tern.ts`) and kept for F1's rivals; not saved to a def file yet
 * (`__forge.load(__forge.builders.disc())`). F1 note (orchestrator): make the film opaque toon merged with the hull,
 * its sheen from the ramp, not unlit. Rules, not forms (`docs/forge/yacht-refs.md`):
 *  - hull rule: a 24 m tapered spar, widest just aft of amidships, a flat chamfered transom with a lit edge line, a low
 *    cabin at the mast step, the mast through the hull above and below, one glowing lens per flank, warm deck strips
 *    in dark channels, a dark keel band. Toon, panel white over dark recesses.
 *  - disc rule: a 1 km disc in the plane z = 0, a bronze hub ring round a hole, the hull hung at the rim, a bright rim
 *    line with segmented ticks, a two-tone film (unlit), thin structure lines on it.
 *  - rigging: straight lines converging on the bow and the stern, all in one `LineSegments`.
 * Draws per LOD: toon + unlit + lines = 3.
 */
import type { EntityDef, Part, Vec3 } from '@/entities/types'
import { strut } from '../shapes'
import type { ForgeAsset, LineSet } from '../source'

const PI = Math.PI
const r4 = (x: number) => Math.round(x * 1e4) / 1e4 || 0
const r2 = (x: number) => Math.round(x * 100) / 100 || 0
const deg = (d: number) => (d * PI) / 180

/** Hull: length (z), width (x), height (y), axis height, m. */
const L = 24
const W = 3.2
const H = 2.6
const Y = 6
const Z0 = -L / 2 // the transom
/** The spar's profile (radius in the unit cell, t from transom 0 to bow 1): flat transom, chamfer, widest at t 0.44. */
const PROFILE: [number, number][] = [[0, 0], [0.27, 0], [0.31, 0.025], [0.41, 0.2], [0.5, 0.44], [0.47, 0.66], [0.36, 0.84], [0.17, 0.96], [0, 1]]
const SIDES = 10

/** Sail: radius, hub hole radius, rim inner edge (unit cell), the rim's lowest point (= the masthead), centre height. */
const R = 500
const HOLE = 0.042
const RIM_IN = 0.497
const RIM_Y = 62
const CY = RIM_Y + R

const NOTE = '[proposal] Forge F0 2026-12-06: original disc-sail yacht (hull rule + disc rule, docs/forge/yacht-refs.md), cheap-to-render gate'
const def = (name: string, parts: Part[]): EntityDef => ({ def: name, collider: { mode: 'none' }, instancing: 'unique', note: NOTE, parts })

/** The profile's radius at t (linear between points, as the lathe draws it). */
function rOf(t: number): number {
  for (let i = 1; i < PROFILE.length; i++) {
    const [ra, ta] = PROFILE[i - 1]!
    const [rb, tb] = PROFILE[i]!
    if (t <= tb && tb > ta) return ra + ((rb - ra) * (t - ta)) / (tb - ta)
  }
  return 0
}

/**
 * A point on the hull: t along it, φ round it (0 = keel, 180 = deck ridge; the lathe's vertices sit at multiples of
 * 360 / SIDES), `out` m off the surface, radially.
 */
function hullPt(t: number, phiDeg: number, out = 0): Vec3 {
  const p = deg(phiDeg)
  const r = rOf(t)
  return [r4(W * r * Math.sin(p) + out * Math.sin(p)), r4(Y - H * r * Math.cos(p) - out * Math.cos(p)), r4(Z0 + L * t)]
}

/** A polyline of struts through hull points. */
function run(name: string, ts: number[], phi: number, out: number, dia: number, slot: string, unlit = false): Part[] {
  return ts.slice(1).map((t, i) => strut(`${name}${i}`, hullPt(ts[i]!, phi, out), hullPt(t, phi, out), dia, slot, 6, unlit ? { shader: 'unlit' } : {}))
}

/** A point on the sail plane: θ from the bottom of the disc, radius m, z m off the film. */
const sailPt = (thetaDeg: number, radius: number, z = 0): Vec3 => [r4(radius * Math.sin(deg(thetaDeg))), r4(CY - radius * Math.cos(deg(thetaDeg))), z]

/**
 * A ring in the sail plane (the ring kit lies in xz; a quarter turn about x stands it in xy), `turn` rad about its own
 * axis. The kit stops at 16 sides, so a round band is two 16-gons a half step apart: unlit in one slot, the overlap
 * cannot show, and the edge stays within 2.4 m of the circle on a 500 m radius.
 */
const discRing = (name: string, sides: number, inner: number, outer: number, slot: string, unlit: boolean, turn = 0): Part => ({
  name,
  prim: { kind: 'ring', sides, inner, outer },
  at: [0, CY, 0],
  size: [2 * R, 1, 2 * R],
  rot: [PI / 2, r4(turn), 0],
  slot,
  ...(unlit ? { shader: 'unlit' as const } : {}),
  collide: false,
})

/** A round unlit band: two 16-gons, the second turned half a side. */
const band = (name: string, inner: number, outer: number, slot: string): Part[] => [
  discRing(`${name}A`, 16, inner, outer, slot, true),
  discRing(`${name}B`, 16, inner, outer, slot, true, PI / 16),
]

const hull = (name: string, sides: number, profile: [number, number][]): Part => ({
  name,
  prim: { kind: 'lathe', sides, profile },
  at: [0, Y, Z0],
  size: [W, L, H],
  rot: [PI / 2, 0, 0],
  slot: 'yacht.hull',
  collide: false,
})

/** The lens ("eye") and its dark bezel on one flank, at t 0.68 on the facet between the 72° and 108° vertices. */
function eye(side: 1 | -1, segments: 8 | 20, bezel: boolean): Part[] {
  const t = 0.68
  const x = W * rOf(t) * Math.sin(deg(72))
  const z = Z0 + L * t
  const s = side === 1 ? 'R' : 'L'
  const p = (dx: number): Vec3 => [r4(side * (x + dx)), Y, r4(z)]
  return [
    ...(bezel ? [strut(`bezel${s}`, p(-0.05), p(0.06), 2.15, 'yacht.recess', segments)] : []),
    strut(`lens${s}`, p(-0.05), p(0.1), 1.8, 'yacht.lens', segments, { shader: 'unlit' }),
  ]
}

/** The transom's lit edge: a ring on the flat stern, its outer edge on the chamfer's (r 0.31). */
const transomLine = (sides: number): Part => ({
  name: 'glintTransom',
  prim: { kind: 'ring', sides, inner: 0.4355, outer: 0.5 },
  at: [0, Y, Z0 - 0.02],
  size: [r4(0.62 * W), 1, r4(0.62 * H)],
  rot: [PI / 2, 0, 0],
  slot: 'yacht.glint',
  shader: 'unlit',
  collide: false,
})

const seg = (a: Vec3, b: Vec3) => [...a, ...b].map(r2)

/** Lines from an apex to points. */
const fanFrom = (apex: Vec3, to: Vec3[]) => to.flatMap((p) => seg(apex, p))

const BOW: Vec3 = [0, Y + 0.4, Z0 + L - 0.3]
const STERN: Vec3 = [0, Y + 0.6, Z0 + 0.2]

function lod0(): { def: EntityDef; lines: LineSet[] } {
  const ticks: Part[] = []
  for (let k = 0; k < 48; k++) {
    if ((k * 7) % 5 === 0) continue // gaps: the ticks read as segments, not a dashed circle
    const th = k * 7.5
    const d = (4 / 498.5) * (180 / PI)
    ticks.push(strut(`tick${k}`, sailPt(th - d, 498.5), sailPt(th + d, 498.5), 2.6, 'yacht.glint', 6, { shader: 'unlit' }))
  }
  const parts: Part[] = [
    hull('hull', SIDES, PROFILE),
    ...run('keel', [0.04, 0.25, 0.44, 0.7, 0.88], 0, 0, 0.34, 'yacht.recess'),
    ...run('chanAftL', [0.07, 0.22, 0.4], 216, -0.05, 0.36, 'yacht.recess'),
    ...run('chanAftR', [0.07, 0.22, 0.4], 144, -0.05, 0.36, 'yacht.recess'),
    ...run('chanForeL', [0.56, 0.7, 0.82], 216, -0.05, 0.36, 'yacht.recess'),
    ...run('chanForeR', [0.56, 0.7, 0.82], 144, -0.05, 0.36, 'yacht.recess'),
    ...run('stripAftL', [0.07, 0.22, 0.4], 216, 0.06, 0.18, 'yacht.strip', true),
    ...run('stripAftR', [0.07, 0.22, 0.4], 144, 0.06, 0.18, 'yacht.strip', true),
    ...run('stripForeL', [0.56, 0.7, 0.82], 216, 0.06, 0.18, 'yacht.strip', true),
    ...run('stripForeR', [0.56, 0.7, 0.82], 144, 0.06, 0.18, 'yacht.strip', true),
    { name: 'cabin', prim: { kind: 'box' }, at: [0, 6.75, -1.1], size: [1.9, 0.9, 4.2], slot: 'yacht.hull', collide: false },
    { name: 'cabinBand', prim: { kind: 'box' }, at: [0, 7.22, -1.3], size: [1.96, 0.26, 3.4], slot: 'yacht.recess', collide: false },
    { name: 'cabinPanes', prim: { kind: 'box' }, at: [0, 7.3, -1.3], size: [1.98, 0.1, 2.8], slot: 'yacht.glint', shader: 'unlit', collide: false },
    strut('mast', [0, 0.6, 0], [0, RIM_Y, 0], 0.5, 'yacht.hull', 8),
    strut('mastStep', [0, 7.5, 0], [0, 8.1, 0], 0.9, 'yacht.recess', 8),
    ...eye(1, 20, true),
    ...eye(-1, 20, true),
    transomLine(SIDES),
    ...band('sailInner', HOLE, 0.3, 'yacht.film.deep'),
    ...band('sailOuter', 0.3, RIM_IN, 'yacht.film'),
    { name: 'hubRing', prim: { kind: 'lathe', sides: 16, profile: [[0.455, 0], [0.5, 0], [0.5, 1], [0.455, 1], [0.455, 0]] }, at: [0, CY, -1], size: [92, 2, 92], rot: [PI / 2, 0, 0], slot: 'yacht.hub', collide: false },
    ...band('glintRim', RIM_IN, 0.5, 'yacht.rim'),
    ...ticks,
  ]
  const rimPts = (n: number, off: number) => Array.from({ length: n }, (_, k) => sailPt(off + (k * 360) / n, R * RIM_IN))
  const hubPts = (z: number, off: number) => Array.from({ length: 4 }, (_, k) => sailPt(off + k * 90, 46, z))
  const radials: number[] = []
  const bandSeg: number[] = []
  for (const z of [0.5, -0.5]) {
    for (let k = 0; k < 24; k++) radials.push(...seg(sailPt(k * 15, R * HOLE, z), sailPt(k * 15, R * RIM_IN, z)))
    for (let k = 0; k < 48; k++) bandSeg.push(...seg(sailPt(k * 7.5, 0.3 * 2 * R, z), sailPt((k + 1) * 7.5, 0.3 * 2 * R, z)))
  }
  return {
    def: def('yacht.disc', parts),
    lines: [
      { name: 'rigBow', slot: 'yacht.rig', seg: [...fanFrom(BOW, rimPts(12, 0)), ...fanFrom(BOW, hubPts(1, 45))] },
      { name: 'rigStern', slot: 'yacht.rig', seg: [...fanFrom(STERN, rimPts(12, 15)), ...fanFrom(STERN, hubPts(-1, 0))] },
      { name: 'seamRadial', slot: 'yacht.seam', seg: radials },
      { name: 'seamBand', slot: 'yacht.seam', seg: bandSeg },
    ],
  }
}

function lod1(): { def: EntityDef; lines: LineSet[] } {
  const rim = (n: number, off: number) => Array.from({ length: n }, (_, k) => sailPt(off + (k * 360) / n, R * 0.494))
  return {
    def: def('yacht.disc.lod1', [
      hull('hull', 6, [[0, 0], [0.31, 0], [0.5, 0.44], [0.36, 0.84], [0, 1]]),
      strut('mast', [0, 0.6, 0], [0, RIM_Y, 0], 0.6, 'yacht.hull', 6),
      ...eye(1, 8, false),
      ...eye(-1, 8, false),
      transomLine(6),
      discRing('sail', 16, HOLE, 0.494, 'yacht.film', true),
      discRing('glintRim', 16, 0.494, 0.5, 'yacht.rim', true),
    ]),
    lines: [
      { name: 'rigBow', slot: 'yacht.rig', seg: fanFrom(BOW, rim(6, 0)) },
      { name: 'rigStern', slot: 'yacht.rig', seg: fanFrom(STERN, rim(6, 30)) },
    ],
  }
}

function lod2(): { def: EntityDef; lines: LineSet[] } {
  const rim: number[] = []
  for (let k = 0; k < 16; k++) rim.push(...seg(sailPt(k * 22.5, R), sailPt((k + 1) * 22.5, R)))
  return {
    def: def('yacht.disc.lod2', [
      hull('hull', 4, [[0, 0], [0.4, 0.15], [0.5, 0.5], [0.3, 0.9], [0, 1]]),
      { name: 'sail', prim: { kind: 'ring', sides: 4, inner: 0, outer: 0.5 }, at: [0, CY, 0], size: [2 * R, 1, 2 * R], rot: [PI / 2, 0, 0], slot: 'yacht.film', shader: 'unlit', collide: false },
    ]),
    lines: [
      { name: 'glintRim', slot: 'yacht.rim', seg: rim },
      { name: 'mast', slot: 'yacht.rig', seg: seg([0, 0.6, 0], [0, RIM_Y, 0]) },
    ],
  }
}

/** The hero yacht, whole: three LODs, hand-over at 2.5 km and 10 km, family disc. */
export function buildDiscRival(): ForgeAsset {
  const lods = [lod0(), lod1(), lod2()]
  return { name: 'YACHT_DISC', lods: lods.map((l) => l.def), lodDistances: [2500, 10000], family: 'disc', lines: lods.map((l) => l.lines) }
}
