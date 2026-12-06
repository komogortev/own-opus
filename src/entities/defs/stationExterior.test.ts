/** The station exterior (Q88): valid defs, the style guide's colour rules, and the shape's geometry as checks. */
import { DoubleSide, Euler, LatheGeometry, Mesh, MeshBasicMaterial, Raycaster, Vector2, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { kitGeometry } from '@/entities/kit'
import { createPalette, defaultBehaviours, defProblems, type EntityDef } from '@/entities'
import { ACCENT, PALETTE, paint, type PaletteSlot } from '@/render/palette'
import { DECK_DRUMS, DECK_PITCH, WINDOW, facets, outerApothem, HULL_T, CLAD_T, RING, ARRIVAL_SPOKE, SPOKES, STATION_BODY_M, WINGS } from '@/universe/stationShape'
import { abreastInTube, insideCone, type ApproachCone, type V3 } from '@/universe/stationFit'
import { EXTERIOR, SEGMENT_LEN, SOLAR, WING_LEN, WING_X, coreOutline, dock, exteriorDefs, exteriorPlacements, onBearing, stripsOf } from './stationExterior'
import type { Placement } from '@/entities/types'

const env = { palette: createPalette({ slots: PALETTE }), behaviours: defaultBehaviours(), signals: new Set<string>() }
const DEFS = exteriorDefs()
const byDef = (name: string) => DEFS.find((d) => d.def === name)!
const slots = (d: EntityDef) => new Set(d.parts.map((p) => p.slot))

/** Share of a lathe's vertices whose normal points away from the axis or away from the profile's middle in y. */
function outwardShare(prim: Parameters<typeof kitGeometry>[0]): number {
  const g = kitGeometry(prim)
  const pos = g.getAttribute('position')
  const nor = g.getAttribute('normal')
  const v = new Vector3()
  const m = new Vector3()
  let out = 0
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    m.fromBufferAttribute(nor, i)
    if (m.x * v.x + m.z * v.z > 1e-6 || (Math.abs(m.y) > 0.9 && Math.sign(m.y) === Math.sign(v.y - 0.5))) out++
  }
  g.dispose()
  return out / pos.count
}

describe('station exterior (Q88)', () => {
  it('every def passes the Spec B rules, names are unique, the build is deterministic', () => {
    for (const d of DEFS) expect(defProblems(d, env), d.def).toEqual([])
    expect(new Set(DEFS.map((d) => d.def)).size).toBe(DEFS.length)
    expect(exteriorDefs()).toEqual(DEFS)
    expect(exteriorPlacements()).toEqual(exteriorPlacements())
  })

  it('paints from tmpl.* slots only, never the accent; fire orange nowhere (no fire kit outside)', () => {
    for (const d of DEFS) for (const p of d.parts) {
      expect(p.slot.startsWith('tmpl.'), `${d.def}/${p.name}`).toBe(true)
      expect(p.slot).not.toBe(ACCENT)
      expect(paint(p.slot as PaletteSlot)).not.toBe(PALETTE[ACCENT])
      expect(p.slot, `${d.def}/${p.name}`).not.toBe('tmpl.code.fire')
    }
  })

  it('every light is an unlit part, and red light only on a locked collar', () => {
    for (const d of DEFS) for (const p of d.parts) {
      if (p.slot.startsWith('tmpl.glow.')) expect(p.shader, `${d.def}/${p.name}`).toBe('unlit')
      if (p.shader === 'unlit') expect(p.slot.startsWith('tmpl.glow.'), `${d.def}/${p.name}`).toBe(true)
    }
    const red = (d: EntityDef) => d.parts.filter((p) => p.slot === 'tmpl.glow.red').map((p) => p.name)
    for (const d of DEFS.filter((x) => !x.def.startsWith('ext.dock.'))) expect(red(d), d.def).toEqual([])
    // known positive and negative: a locked collar has 4 red lamps, the built (ready) docks none
    expect(red(dock(1, 'locked'))).toEqual(['ALamp0', 'ALamp1', 'ALamp2', 'ALamp3'])
    expect(red(byDef('ext.dock.1'))).toEqual([])
    expect(byDef('ext.dock.1').parts.filter((p) => p.slot === 'tmpl.glow.green')).toHaveLength(4)
  })

  it('registers: the core is panel white with dark reveals at the strips and cyan dashes; the ring dark modules and caution trusses', () => {
    const tower = byDef('ext.core.tower')
    const skin = byDef('ext.core.skin')
    expect(tower.parts.find((p) => p.name === 'tower')!.slot).toBe('tmpl.metal') // Q150: grey under the plates (`corePlating`)
    expect(skin.parts.filter((p) => p.name.startsWith('clad')).every((p) => p.slot === 'tmpl.panel')).toBe(true)
    // 3 deck strips (deck 1 in the wide drum, decks 2–3 in the narrow one) × 16 facets
    expect(skin.parts.filter((p) => p.name.startsWith('revealLo')).length).toBe(3 * 16)
    expect(skin.parts.filter((p) => p.name.startsWith('dash') && p.slot === 'tmpl.glow.cyan').length).toBe(3 * 16 * 5)
    // no lit band where nobody lives: the tower has no light at all
    expect(tower.parts.filter((p) => p.shader === 'unlit')).toEqual([])
    for (const d of [tower, skin]) expect(slots(d).has('tmpl.code.caution')).toBe(false)
    const seg = byDef('ext.ring.segment')
    expect(seg.parts.find((p) => p.name === 'module')!.slot).toBe('tmpl.ext.module')
    expect(seg.parts.filter((p) => p.slot === 'tmpl.code.caution').length).toBeGreaterThan(40)
    expect(slots(seg).has('tmpl.panel')).toBe(false)
  })

  it('one station: every lit strip outside is a deck window strip, on the hull facets; the arrival spoke runs at deck 0', () => {
    const strips = DECK_DRUMS.flatMap((d) => stripsOf(d))
    expect(strips).toEqual([1, 2, 3].map((d) => [d * DECK_PITCH + WINDOW.sill, d * DECK_PITCH + WINDOW.head]))
    const skin = byDef('ext.core.skin')
    DECK_DRUMS.forEach((drum, i) => {
      const a = drum.apothem + HULL_T + CLAD_T / 2
      for (const f of facets(a)) {
        const clad = skin.parts.find((p) => p.name === `clad${i}-${f.k}-0`)!
        // centred on the facet's middle, turned to its tangent
        expect(Math.hypot(clad.at[0] - f.mid[0], clad.at[2] - f.mid[1])).toBeLessThan(1e-9)
        expect(clad.rot![1]).toBeCloseTo(f.rotY, 12)
        // the cladding's runs leave every strip of this drum open
        const runs = skin.parts.filter((p) => p.name.startsWith(`clad${i}-${f.k}-`)).map((p) => [p.at[1], p.at[1] + p.size[1]])
        for (const [s0, s1] of stripsOf(drum)) for (const [y0, y1] of runs) expect(y1 <= s0 + 1e-9 || y0 >= s1 - 1e-9).toBe(true)
      }
    })
    // the arrival spoke is at deck 0 (floor 0 inside the tube) and faces the dock door's side (−z)
    expect(EXTERIOR.spokes).toContain(ARRIVAL_SPOKE)
    expect(onBearing(ARRIVAL_SPOKE, 1, 0).at[2]).toBeCloseTo(-1, 12)
    const tube = byDef('ext.spoke').parts.find((p) => p.name === 'tube')!
    expect(RING.y - tube.size[0] / 2).toBeGreaterThanOrEqual(0)
    expect(RING.y + tube.size[0] / 2).toBeLessThan(DECK_PITCH - 0.4) // under deck 1's slab
  })

  it('every dock has one collar from the ring kit (Q115), with four lamps, and its number in stencil', () => {
    for (const n of [1, 2, 3, 4]) {
      const d = byDef(`ext.dock.${n}`)
      const faces = d.parts.filter((p) => p.prim.kind === 'ring')
      expect(faces.map((p) => p.name), d.def).toEqual(['AFace'])
      expect(d.parts.filter((p) => p.name.startsWith('ALamp')), d.def).toHaveLength(4)
      expect(d.parts.filter((p) => p.name.startsWith('num')).length, d.def).toBeGreaterThan(20)
      expect(d.parts.filter((p) => p.name.endsWith('Sphere') && p.prim.kind === 'cap'), d.def).toHaveLength(4)
    }
  })

  it('every turned part winds outward (bottom-first profiles; top-first self-shadows under the T2 key)', () => {
    for (const d of DEFS) for (const p of d.parts) if (p.prim.kind === 'lathe') expect(outwardShare(p.prim), `${d.def}/${p.name}`).toBeGreaterThan(0.6)
    // known negative: the band profile run top first winds inward and must score low
    expect(outwardShare({ kind: 'lathe', sides: 16, profile: [[0.47, 1], [0.5, 1], [0.5, 0], [0.47, 0]] })).toBeLessThan(0.4)
  })

  it('cost rule: the set keeps to the style guide shell library, at most 8 distinct lathe / extrude geometries (each one a batch)', () => {
    const keys = new Set(DEFS.flatMap((d) => d.parts).filter((p) => p.prim.kind === 'lathe' || p.prim.kind === 'extrude').map((p) => JSON.stringify(p.prim)))
    expect(keys.size).toBeLessThanOrEqual(8)
  })

  it('solar (Q117, Q121, Q151): 4 mounts on the ring, 1 a quadrant at 45°, each 2 parallel wings of 2 body lengths', () => {
    expect(byDef('ext.core.tower').parts.filter((p) => /array|panel|mast/i.test(p.name))).toEqual([])
    const { r, segments } = EXTERIOR.ring
    const mounts = exteriorPlacements().filter((p) => p.def === 'ext.ring.solar')
    expect(mounts).toHaveLength(4)
    const step = (2 * Math.PI) / segments
    for (let q = 0; q < 4; q++) {
      const inQuadrant = mounts.filter((w) => {
        const a = (Math.atan2(w.at[0], w.at[2]) + 2 * Math.PI) % (2 * Math.PI)
        return a > (q * Math.PI) / 2 && a < ((q + 1) * Math.PI) / 2
      })
      expect(inQuadrant, `quadrant ${q}`).toHaveLength(1)
    }
    for (const [k, w] of mounts.entries()) {
      const theta = Math.atan2(w.at[0], w.at[2])
      expect(Math.hypot(w.at[0], w.at[2]), w.id).toBeCloseTo(r, 6)
      expect(Math.cos(theta - WINGS[k]!)).toBeCloseTo(1, 9)
      expect(Math.round(theta / step) * step - theta).toBeCloseTo(0, 6)
    }
    expect(STATION_BODY_M).toBe(418)
    expect(SOLAR.sections).toBe(48)
    expect(WING_LEN / STATION_BODY_M).toBeGreaterThan(1.95) // "fine in length": unchanged
    expect(WING_LEN / STATION_BODY_M).toBeLessThanOrEqual(2)
    const solar = byDef('ext.ring.solar')
    const frames = solar.parts.filter((p) => p.name.endsWith('Frame'))
    expect(frames).toHaveLength(4 * SOLAR.sections) // 2 wings × 2 blankets a section
    expect(solar.parts.filter((p) => p.name === 'mount')).toHaveLength(1)
    // "they should go parallel": both masts run straight out (−z), side by side
    const masts = solar.parts.filter((p) => /^mast[AB]$/.test(p.name))
    expect(masts).toHaveLength(2)
    expect(masts.map((m) => m.at[0])).toEqual([-WING_X, WING_X])
    expect(masts.every((m) => !m.rot && m.size[2] > 800)).toBe(true)
  })

  it(`Q151 "not have gap between them": the two wings' inner blankets meet on the mount's middle (KNOWN POSITIVE: Q121's wings were 22.5° apart)`, () => {
    const frames = byDef('ext.ring.solar').parts.filter((p) => p.name.endsWith('Frame'))
    const edges = (re: RegExp) => frames.filter((p) => re.test(p.name)).map((p) => [p.at[0] - p.size[0] / 2, p.at[0] + p.size[0] / 2] as const)
    const innerA = edges(/^panelAE\d+Frame$/) // wing A's blanket toward the middle
    const innerB = edges(/^panelBW\d+Frame$/)
    expect(innerA.length).toBe(SOLAR.sections)
    const gap = Math.min(...innerB.map(([x0]) => x0)) - Math.max(...innerA.map(([, x1]) => x1))
    expect(gap).toBeCloseTo(0, 6)
    // the same measure on Q121's layout: two wings at 33.75° and 56.25° on the ring, their nearest blanket edges at the root
    const { r } = EXTERIOR.ring
    const q121Gap = 2 * r * Math.sin(Math.PI / 16) - 2 * (SOLAR.panel[0] + 1.2)
    expect(q121Gap).toBeGreaterThan(50)
    // ends lined up: both wings' sections at the same z (parallel rows, not staggered)
    const zA = frames.filter((p) => /^panelAE/.test(p.name)).map((p) => p.at[2])
    const zB = frames.filter((p) => /^panelBW/.test(p.name)).map((p) => p.at[2])
    expect(zA).toEqual(zB)
  })

  it('the core outline (the hull stop of the orbit view) is hit at the deck drum, inside the ring, at deck height', () => {
    const hull = new Mesh(new LatheGeometry(coreOutline().map(([r, y]) => new Vector2(r, y)), 16), new MeshBasicMaterial({ side: DoubleSide }))
    hull.updateMatrixWorld()
    const hitAt = (y: number) => {
      const ray = new Raycaster(new Vector3(900, y, 0), new Vector3(-1, 0, 0))
      const h = ray.intersectObject(hull, false)[0]
      return h ? 900 - h.distance : null
    }
    const deck = hitAt(6)! // deck 1, level with the ring
    expect(deck).toBeGreaterThan(outerApothem(DECK_DRUMS[0].apothem) - 1)
    expect(deck).toBeLessThan(EXTERIOR.ring.r - EXTERIOR.ring.module[2] / 2) // KNOWN POSITIVE: the ring would stop it at ~289
    expect(hitAt(20)!).toBeLessThan(deck) // the narrow drum
    expect(hitAt(60)).toBeNull() // above the cap
  })

  it('shape: segments close the ring at its vertices; spokes span core to ring; docks sit on the ring\'s outer face', () => {
    const { r, segments, module, y } = EXTERIOR.ring
    const pl = exteriorPlacements()
    const segs = pl.filter((p) => p.def === 'ext.ring.segment')
    expect(segs).toHaveLength(segments)
    // a segment's +x end lands where the next one's −x end starts (polygon vertex), both on the vertex radius
    const end = (k: number, sx: number) => {
      const p = segs[k]!
      const yaw = p.yaw!
      return new Vector3((sx * SEGMENT_LEN) / 2, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), yaw).add(new Vector3(...p.at))
    }
    for (let k = 0; k < segments; k++) {
      // the next segment's −x end meets this one's +x end, or the previous one's (the winding decides which)
      const a = end(k, 1)
      const next = end((k + 1) % segments, -1)
      const prev = end((k + segments - 1) % segments, -1)
      expect(Math.min(a.distanceTo(next), a.distanceTo(prev)), `segment ${k}`).toBeLessThan(1e-6)
      expect(Math.hypot(a.x, a.z)).toBeCloseTo(r / Math.cos(Math.PI / segments), 6)
    }
    // local −z points outward at every bearing
    for (const th of [0, 1, 2.5, 4]) {
      const { at, yaw } = onBearing(th, r, 0)
      const out = new Vector3(0, 0, -1).applyAxisAngle(new Vector3(0, 1, 0), yaw)
      expect(out.dot(new Vector3(at[0], 0, at[2]).normalize())).toBeCloseTo(1, 9)
    }
    const spoke = byDef('ext.spoke').parts.find((p) => p.name === 'tube')!
    const coreFace = outerApothem(DECK_DRUMS[0]!.apothem)
    // the tube's far end (its unit +y, turned by its rot and scaled), not just its length: it must point outward
    const tip = new Vector3(0, spoke.size[1], 0).applyEuler(new Euler(...spoke.rot!)).add(new Vector3(...spoke.at))
    expect(-spoke.at[2]).toBeLessThanOrEqual(coreFace)
    expect(-tip.z).toBeGreaterThanOrEqual(r - module[2] / 2)
    expect(-tip.z).toBeLessThan(r)
    for (const p of pl.filter((x) => x.def.startsWith('ext.dock.'))) {
      expect(Math.hypot(p.at[0], p.at[2])).toBeCloseTo(r + module[2] / 2, 6)
      expect(p.at[1]).toBe(y - module[1] / 2)
    }
  })

  it('Q115: every dock\'s collar sits on its spoke\'s axis, so spoke → ring → hall → arm → collar is one line', () => {
    const pl = exteriorPlacements()
    const onAxis = (docks: Placement[]) =>
      docks.map((p) => {
        const c = collarOf(p)
        // the nearest spoke's line: its bearing, at the ring's height
        const s = SPOKES.reduce((a, b) => (Math.cos(Math.atan2(c[0], c[2]) - b) > Math.cos(Math.atan2(c[0], c[2]) - a) ? b : a))
        const lateral = Math.abs(c[0] * Math.cos(s) - c[2] * Math.sin(s))
        return Math.max(lateral, Math.abs(c[1] - RING.y))
      })
    for (const miss of onAxis(pl.filter((p) => p.def.startsWith('ext.dock.')))) expect(miss).toBeLessThan(1e-6)
    // KNOWN POSITIVE: main a5ad9ab's docks at the 45° bearings, collar A at x −7, 6.5 m up
    const old = [0.25, 0.75, 1.25, 1.75].map((f, k) => ({ id: `old${k}`, def: 'ext.dock.1', ...onBearing(f * Math.PI, EXTERIOR.ring.r + EXTERIOR.ring.module[2] / 2, EXTERIOR.ring.y - EXTERIOR.ring.module[1] / 2) }))
    for (const miss of onAxis(old)) expect(miss).toBeGreaterThan(100)
  })

  it('Q116: 4 abreast through every passage tube (spokes, docking arms, the collar\'s port)', () => {
    const wall = 0.3
    const tube = (d: EntityDef, name: string) => d.parts.find((p) => p.name === name)!.size[0]
    expect(abreastInTube(tube(byDef('ext.spoke'), 'tube') / 2 - wall)).toBeGreaterThanOrEqual(4)
    for (const n of [1, 2, 3, 4]) {
      const d = byDef(`ext.dock.${n}`)
      expect(abreastInTube(tube(d, 'AArm') / 2 - wall), d.def).toBeGreaterThanOrEqual(4)
      expect(abreastInTube(tube(d, 'APort') / 2), d.def).toBeGreaterThanOrEqual(4)
    }
    // KNOWN POSITIVE: main a5ad9ab's 4.2 m arm passes only 3; a real 0.8 m hatch passes no walker
    expect(abreastInTube(4.2 / 2 - wall)).toBe(3)
    expect(abreastInTube(0.4)).toBe(0)
  })

  it('Q119 detail list: yellow handrails on spokes, arms and halls; a docking target per collar; radiators; antennas; quilted skins', () => {
    const named = (d: EntityDef, re: RegExp) => d.parts.filter((p) => re.test(p.name))
    for (const r of named(byDef('ext.spoke'), /^rail[WE]$/)) expect(r.slot).toBe('tmpl.code.caution')
    expect(named(byDef('ext.spoke'), /^rail[WE]$/)).toHaveLength(2)
    for (const n of [1, 2, 3, 4]) {
      const d = byDef(`ext.dock.${n}`)
      expect(named(d, /^ARail[WE]$|^hallRail$/).map((p) => p.slot), d.def).toEqual(['tmpl.code.caution', 'tmpl.code.caution', 'tmpl.code.caution'])
      expect(named(d, /^ATarget/), d.def).toHaveLength(4)
      expect(named(d, /^AApproach/).every((p) => p.shader === 'unlit'), d.def).toBe(true)
      expect(named(d, /^quilt/).length, d.def).toBeGreaterThan(8)
    }
    expect(named(byDef('ext.core.tower'), /^radiator\d$/).map((p) => p.slot)).toEqual(Array(4).fill('tmpl.metal')) // Q122 restyle
    expect(named(byDef('ext.ring.segment'), /^quilt/).length).toBeGreaterThan(8)
    expect(exteriorPlacements().filter((p) => p.def === 'ext.ring.antenna')).toHaveLength(2)
    expect(byDef('ext.ring.antenna').parts.find((p) => p.name === 'dish')!.prim.kind).toBe('cap')
  })

  it('Q117 keep-out: no solar panel inside any dock\'s approach cone (30°, 20 m at the collar, out to 3 km)', () => {
    const pl = exteriorPlacements()
    const cones = pl.filter((p) => p.def.startsWith('ext.dock.')).map(coneOf)
    expect(cones).toHaveLength(4)
    const inside = (wings: Placement[]) => panelCorners(wings).filter((q) => cones.some((c) => insideCone(c, q))).length
    expect(inside(pl.filter((p) => p.def === 'ext.ring.solar'))).toBe(0)
    // KNOWN POSITIVE: the same wing one ring segment (11.25°) off dock 1's axis is in its cone (main's 24-wing layout
    // put wings there and failed this from 28°)
    const { r, segments, y, module } = EXTERIOR.ring
    const near = [{ id: 'near', def: 'ext.ring.solar', ...onBearing((2 * Math.PI) / segments, r, y - module[1] / 2) }]
    expect(inside(near)).toBeGreaterThan(0)
  })
})

/** Local point → station frame for a placement turned by `yaw` about +y and moved to `at`. */
function place(at: V3, yaw: number, p: V3): V3 {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return [at[0] + p[0] * c + p[2] * s, at[1] + p[1], at[2] - p[0] * s + p[2] * c]
}

function collarOf(p: Placement): V3 {
  return place(p.at as V3, p.yaw ?? 0, byDef(p.def).anchors!.collarA as V3)
}

function coneOf(p: Placement): ApproachCone {
  return { apex: collarOf(p), axis: place([0, 0, 0], p.yaw ?? 0, [0, 0, -1]), halfAngle: Math.PI / 6, r0: 20, length: 3000 }
}

/** Every solar panel frame's corners and middle in the station frame. */
function panelCorners(wings: Placement[]): V3[] {
  const frames = byDef('ext.ring.solar').parts.filter((q) => q.name.endsWith('Frame'))
  return wings.flatMap((w) =>
    frames.flatMap((q) => [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dz]) => place(w.at as V3, w.yaw ?? 0, [q.at[0] + (dx! * q.size[0]) / 2, q.at[1], q.at[2] + (dz! * q.size[2]) / 2]))),
  )
}
