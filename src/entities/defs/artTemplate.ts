/**
 * Art-template prototypes (2026-12-05, owner: "take the image as art template for a dedicated session pass on look of
 * objects"): four representative objects built to the object style guide (`docs/ART-STYLE-OBJECTS.md`) from the shape
 * kit we have, shown in the asset gallery only. Nothing in the station uses them until the owner picks
 * (`docs/DECISIONS-OPEN.md` Q80–Q86). The references are third-party concept art: these take their rules (materials,
 * function codes, edge treatment, light as line), never their forms one for one.
 *
 *  - **sliding door** in its states (Q28 look, Q21 section codes, Q26 locked): today's look as a def for the
 *    comparison, then open, closed, fire door shut, locked; at the station's door size (2.5 m gap, 3 m leaves). Since
 *    the door roll-out (Q87, Q89) it lives in `doorDress.ts` with its 1920s dress, and is live in the station.
 *  - **quarters storage unit** (room 201): stacked modules, one drawer pulled out.
 *  - **growth tank** (the lab: frozen bodies are resuscitated / thawed in it until functional; the freezer stands next to it, owner 2026-12-05): filled cyan, filled yellow, empty, burst and drained.
 *  - **janitor tug** with its trailer and a floor sign (the underdeck workshop, O98; service traffic).
 *  - **wall module** (refs 12 and 13): panel white, dark seams, a section-coded trim and plate, light as a line.
 *
 * The style guide's rules as code: palette slots `tmpl.*` only (P1); each `tmpl.code.*` has one meaning and the
 * reserved accent is never used (P2 as amended in Q80); edges cut as geometry (chamfered outlines on shells, the
 * look's chamfer on boxes; P4); signage and hazard bands are geometry, a 3 × 5 stencil font of boxes and clipped
 * stripes, never a texture (P4, Q82); every light is a flat unlit line or a flat spill on the floor, no bloom (P4, Q83).
 * Front = local −z, base at y = 0, units m. Every look and size is `[proposal]`.
 */
import type { EntityDef, Part, Vec3 } from '../types'
import type { PropInfo } from './stationProps'
import { BASE, CODES, SMALL, box, cyl, ext, glass, glow, lathe, nd, shell, stencil, warningTriangle, type Opts, type Pt, type SectionCode } from './templateKit'
import { decoDoor, door, doorToday, slabDoor } from './doorDress'

export { CODES, chamferOutline, hazardBand, stencil, type SectionCode } from './templateKit'
export { door, decoDoor, doorToday, type DoorState } from './doorDress'

// ─── 2. Quarters storage unit ───────────────────────────────────────────────────────────────────────────────────────

/**
 * The quarters' storage unit (room 201): a tall locker column and three stacked drawer modules, each a chamfered
 * panel-white shell with a dark reveal round a grey face, a handle slot and a status lamp; the lowest drawer pulled
 * out on its runners. A caution label and the unit's code on the locker.
 */
export function storageUnit(): EntityDef {
  const D = 0.7
  const fz = -D / 2
  const parts: Part[] = [box('plinth', [0, 0, 0.02], [1.56, 0.1, D - 0.08], 'tmpl.recess')]
  // the locker column, x −0.78 … −0.22
  parts.push(shell('lockerShell', [-0.5, 0.1, 0], [0.56, 1.9, D], 0.07, 'tmpl.panel'))
  parts.push(box('lockerReveal', [-0.5, 0.18, fz - 0.004], [0.46, 1.74, 0.008], 'tmpl.recess', nd))
  parts.push(box('lockerDoor', [-0.5, 0.21, fz - 0.012], [0.42, 1.68, 0.014], 'tmpl.panelB', nd))
  parts.push(box('lockerHandle', [-0.34, 0.95, fz - 0.024], [0.03, 0.3, 0.012], 'tmpl.recess', nd))
  parts.push(box('lockerLamp', [-0.34, 1.32, fz - 0.024], [0.03, 0.08, 0.008], 'tmpl.glow.green', glow))
  parts.push(box('label', [-0.58, 1.5, fz - 0.024], [0.16, 0.2, 0.008], 'tmpl.code.caution', nd))
  parts.push(...stencil('code', 'A1', [-0.58, 1.55, fz - 0.028], 0.08, 'tmpl.code.glyph'))
  // three drawer modules, x −0.2 … 0.78, stacked from y 0.1
  const mods = [0.62, 0.62, 0.66]
  let y = 0.1
  mods.forEach((h, i) => {
    const pulled = i === 0 ? -0.34 : 0
    parts.push(shell(`mod${i}`, [0.29, y, 0], [0.98, h - 0.02, D], 0.06, 'tmpl.panel'))
    parts.push(box(`mod${i}Reveal`, [0.29, y + 0.06, fz - 0.004], [0.86, h - 0.14, 0.008], 'tmpl.recess', nd))
    if (pulled) {
      // the open drawer: a grey tray with a dark inside, on two runners
      parts.push(box(`drawer${i}Tray`, [0.29, y + 0.08, fz + pulled / 2], [0.8, 0.26, -pulled + 0.02], 'tmpl.panelB', nd))
      parts.push(box(`drawer${i}Inside`, [0.29, y + 0.3, fz + pulled / 2], [0.72, 0.05, -pulled - 0.04], 'tmpl.recess', nd))
      parts.push(...[-0.42, 0.42].map((dx, k) => box(`drawer${i}Runner${k}`, [0.29 + dx, y + 0.12, fz + pulled / 2 + 0.02], [0.03, 0.04, -pulled], 'tmpl.metal', nd)))
    }
    parts.push(shell(`drawer${i}Face`, [0.29, y + 0.08, fz - 0.014 + pulled], [0.82, h - 0.18, 0.02], 0.04, 'tmpl.panelB', nd))
    parts.push(box(`drawer${i}Handle`, [0.29, y + h - 0.2, fz - 0.03 + pulled], [0.4, 0.035, 0.012], 'tmpl.recess', nd))
    parts.push(box(`drawer${i}Lamp`, [0.68, y + h - 0.2, fz - 0.03 + pulled], [0.06, 0.035, 0.008], i === 0 ? 'tmpl.glow.green' : 'tmpl.glow.red', glow))
    y += h
  })
  // vent slots on the locker's flank (detail as geometry)
  for (let k = 0; k < 4; k++) parts.push(box(`vent${k}`, [-0.785, 0.4 + k * 0.06, 0.05], [0.008, 0.025, 0.3], 'tmpl.recess', nd))
  return { def: 'tmpl.storage', parts, ...BASE }
}

// ─── 3. Growth tank ─────────────────────────────────────────────────────────────────────────────────────────────────

export type TankState = 'cyan' | 'yellow' | 'empty' | 'burst'

/**
 * The lab's growth tank: a panel-white base and cap turned on 16 facets, a glass drum, the fluid inside, a dark
 * control spine on the front with a fire-orange warning triangle (the one fire-code use outside a fire door: a
 * hazard to life, style guide §2), a green or red lamp, a cyan power line, a red feed line at the back.
 * `burst`: no fluid, the lamp red, a flat yellow-green spill on the floor with the red line through it.
 */
export function growthTank(state: TankState): EntityDef {
  const D = 1.5
  const R = D / 2
  const spine = -R + 0.02
  const fault = state === 'burst'
  const parts: Part[] = [
    lathe('base', 16, [[0, 0], [0.5, 0], [0.5, 0.6], [0.44, 1], [0, 1]], [0, 0, 0], [D, 0.24, D], 'tmpl.panel'),
    { name: 'baseRing', prim: { kind: 'ring', sides: 16, inner: 0.43, outer: 0.5 }, at: [0, 0.241, 0], size: [D * 0.92, 0.01, D * 0.92], slot: 'tmpl.recess', collide: false },
    cyl('drum', 20, [0, 0.24, 0], [D * 0.86, 1.48, D * 0.86], 'tmpl.glass', glass(fault ? 0.22 : 0.32)),
    lathe('cap', 16, [[0, 0], [0.5, 0], [0.5, 0.72], [0.45, 1], [0.2, 1], [0.2, 0.62], [0, 0.62]], [0, 1.72, 0], [D, 0.32, D], 'tmpl.panel'),
    cyl('capHole', 12, [0, 1.9, 0], [D * 0.38, 0.02, D * 0.38], 'tmpl.recess', nd),
    // two red ticks on the cap rim (the template's cap markings)
    ...[-0.5, 0.5].map((a, k) => box(`capTick${k}`, [Math.sin(a) * (R + 0.005), 1.9, -Math.cos(a) * (R + 0.005)], [0.12, 0.04, 0.02], 'tmpl.tube.red', { ...nd, rot: [0, -a, 0] })),
    // the control spine: a dark column standing through base and cap on the front
    box('spine', [0, 0.08, spine], [0.46, 2.0, 0.26], 'tmpl.recess'),
    shell('spineFace', [0, 0.5, spine - 0.135], [0.34, 1.1, 0.02], 0.05, 'tmpl.panelB', nd),
    box('spineDoorSeam', [0, 0.56, spine - 0.15], [0.012, 0.5, 0.008], 'tmpl.recess', nd),
    ...warningTriangle('warn', [0, 1.12, spine - 0.146], 0.2, 'tmpl.code.fire', 'tmpl.recess'),
    box('lamp', [0.11, 1.46, spine - 0.146], [0.05, 0.05, 0.01], fault ? 'tmpl.glow.red' : 'tmpl.glow.green', glow),
    box('powerLine', [-0.2, 0.3, spine - 0.135], [0.025, 1.5, 0.01], fault ? 'tmpl.glow.red' : 'tmpl.glow.cyan', glow),
    box('spineFoot', [0, 0.08, spine - 0.13], [0.3, 0.08, 0.02], 'tmpl.code.caution', nd),
    // the feed line at the back, cap to base
    cyl('feed', 8, [0.25, 0.24, R * 0.86], [0.06, 1.48, 0.06], 'tmpl.tube.red', nd),
  ]
  if (state === 'cyan' || state === 'yellow') parts.push(cyl('fluid', 20, [0, 0.26, 0], [D * 0.82, 1.36, D * 0.82], state === 'cyan' ? 'tmpl.fluid.cyan' : 'tmpl.fluid.yellow', glass(0.6)))
  if (state === 'empty') parts.push(cyl('residue', 20, [0, 0.26, 0], [D * 0.82, 0.03, D * 0.82], 'tmpl.fluid.yellow', glass(0.5)))
  if (fault) {
    // the spill: a flat puddle on the floor in front (an outline in x–z), and the feed line torn out across it
    const puddle: Pt[] = [[-0.5, 0.08], [-0.2, 0], [0.25, 0.04], [0.5, 0.3], [0.38, 0.7], [0.05, 1], [-0.32, 0.82], [-0.46, 0.45]]
    parts.push(ext('spill', puddle, [0.15, 0.006, -R + 0.1], [1.9, 1.6, 0.012], 'tmpl.fluid.yellow', { ...nd, rot: [-Math.PI / 2, 0, 0] }))
    parts.push(box('torn', [0.35, 0.01, -R - 0.5], [0.04, 0.03, 1.0], 'tmpl.tube.red', { ...nd, rot: [0, 0.5, 0] }))
    parts.push(...[[-0.4, -1.0, 0.3], [0.6, -1.2, -0.6], [-0.1, -1.4, 1.1]].map(([x, z, a], k) => box(`shard${k}`, [x!, 0.012, z!], [0.14, 0.012, 0.08], 'tmpl.glass', { ...glass(0.5), rot: [0, a!, 0] })))
  }
  return { def: `tmpl.tank.${state}`, parts, ...BASE }
}

// ─── 4. Janitor tug, trailer and floor sign ────────────────────────────────────────────────────────────────────────

/** A wheel on the x axis: a dark tyre, a grey hub; `x` is its outer face, `out` = −1 left, 1 right. */
const wheel = (name: string, x: number, z: number, r: number, wd: number, out: -1 | 1): Part[] => {
  const rot: Vec3 = [0, 0, out > 0 ? Math.PI / 2 : -Math.PI / 2] // the cylinder's +y turns to −x (right) or +x (left)
  return [cyl(`${name}Tyre`, 12, [x, r, z], [r * 2, wd, r * 2], 'tmpl.recess', { rot }), cyl(`${name}Hub`, 8, [x + out * 0.005, r, z], [r * 1.1, wd + 0.01, r * 1.1], 'tmpl.metal', { ...nd, rot })]
}

/**
 * The janitor tug: a grey chassis on four wheels, caution-yellow nose and tail shells (chamfered), a dark foot well
 * and seat, a steering column, a tool bucket with a mop and a brush, a beacon (dark when parked), headlights (flat
 * unlit), the tug's number on its flank; a flat trailer behind on a tow bar.
 */
export function janitorTug(): EntityDef {
  const W = 0.92
  const parts: Part[] = [
    box('chassis', [0, 0.14, 0], [W - 0.1, 0.22, 1.6], 'tmpl.metal'),
    ...wheel('wFL', -0.5, -0.52, 0.17, 0.14, -1),
    ...wheel('wFR', 0.5, -0.52, 0.17, 0.14, 1),
    ...wheel('wRL', -0.5, 0.5, 0.17, 0.14, -1),
    ...wheel('wRR', 0.5, 0.5, 0.17, 0.14, 1),
    // the nose: a chamfered caution shell with a dark bumper and two flat headlights
    shell('nose', [0, 0.2, -0.62], [W, 0.5, 0.42], 0.12, 'tmpl.code.caution'),
    box('bumper', [0, 0.16, -0.85], [W - 0.08, 0.1, 0.06], 'tmpl.recess', nd),
    ...[-0.3, 0.3].map((x, k) => box(`headlight${k}`, [x, 0.5, -0.836], [0.14, 0.07, 0.01], 'tmpl.glow.spill', glow)),
    // the grey body between, with the foot well and the seat on it
    box('body', [0, 0.36, -0.05], [W - 0.04, 0.2, 0.72], 'tmpl.panelB'),
    box('footWell', [0, 0.56, -0.3], [W - 0.2, 0.01, 0.26], 'tmpl.recess', nd),
    box('seatBase', [0, 0.56, 0.1], [0.5, 0.18, 0.42], 'tmpl.recess'),
    box('seatPad', [0, 0.74, 0.1], [0.46, 0.06, 0.4], 'tmpl.metal', nd),
    box('seatBack', [0, 0.74, 0.3], [0.46, 0.5, 0.08], 'tmpl.recess', { rot: [0.18, 0, 0] }),
    cyl('column', 6, [0, 0.6, -0.42], [0.05, 0.5, 0.05], 'tmpl.recess', { ...nd, rot: [0.45, 0, 0] }),
    { name: 'steer', prim: { kind: 'ring', sides: 8, inner: 0.36, outer: 0.5 }, at: [0, 1.05, -0.2], size: [0.3, 0.02, 0.3], slot: 'tmpl.recess', collide: false, rot: [0.45, 0, 0] },
    // the tail: a chamfered caution shell holding the tool bucket
    shell('tail', [0, 0.2, 0.62], [W, 0.62, 0.36], 0.1, 'tmpl.code.caution'),
    box('bucket', [0.2, 0.82, 0.62], [0.4, 0.38, 0.3], 'tmpl.code.caution'),
    box('bucketIn', [0.2, 1.2, 0.62], [0.34, 0.01, 0.24], 'tmpl.recess', nd),
    cyl('mopStick', 6, [0.12, 0.9, 0.6], [0.035, 1.05, 0.035], 'tmpl.metal', { ...nd, rot: [0.12, 0, -0.08] }),
    box('mopHead', [0.204, 1.939, 0.725], [0.22, 0.05, 0.08], 'tmpl.panelB', { ...nd, rot: [0.12, 0, -0.08] }),
    cyl('brushStick', 6, [0.3, 0.9, 0.64], [0.035, 0.95, 0.035], 'tmpl.code.caution', { ...nd, rot: [0.05, 0, 0.1] }),
    box('brushHead', [0.205, 1.844, 0.687], [0.3, 0.06, 0.08], 'tmpl.recess', { ...nd, rot: [0.05, 0, 0.1] }),
    // the beacon on a short mast: a caution lens, unlit (dark) when parked; lit only when it moves (style guide §5)
    cyl('mast', 6, [-0.3, 0.82, 0.68], [0.03, 0.34, 0.03], 'tmpl.recess', nd),
    cyl('beacon', 8, [-0.3, 1.16, 0.68], [0.1, 0.09, 0.1], 'tmpl.code.caution', nd),
    // the tug's number on both flanks (the template prints model and unit numbers)
    ...stencil('numR', 'T2', [W / 2, 0.3, -0.62], 0.16, 'tmpl.code.glyph', '+x'),
    box('flankStripe', [W / 2 + 0.002, 0.24, 0.05], [0.006, 0.05, 0.7], 'tmpl.recess', nd),
    // the tow bar and the trailer behind: a dark bed, caution edges, small wheels
    box('towBar', [0, 0.22, 1.0], [0.06, 0.05, 0.4], 'tmpl.metal', nd),
    box('trailerBed', [0, 0.18, 1.75], [W - 0.04, 0.08, 1.1], 'tmpl.recess'),
    box('trailerEdgeL', [-(W - 0.04) / 2 + 0.02, 0.26, 1.75], [0.04, 0.05, 1.1], 'tmpl.code.caution', nd),
    box('trailerEdgeR', [(W - 0.04) / 2 - 0.02, 0.26, 1.75], [0.04, 0.05, 1.1], 'tmpl.code.caution', nd),
    box('trailerRib', [0, 0.26, 1.75], [W - 0.12, 0.012, 0.04], 'tmpl.metal', nd),
    ...wheel('tL', -0.47, 1.75, 0.1, 0.08, -1),
    ...wheel('tR', 0.47, 1.75, 0.1, 0.08, 1),
  ]
  return { def: 'tmpl.tug', parts, ...BASE }
}

/** The A-frame floor sign: two caution panels leaning together, a dark warning triangle on the front. */
export function floorSign(): EntityDef {
  const H = 0.62
  const lean = 0.2
  // feet apart by the lean so the tops meet at z = 0; +x rotation tips +y toward +z (the front leans back)
  const foot = H * Math.sin(lean)
  const c = Math.cos(lean)
  const sn = Math.sin(lean)
  // a point in the front panel's frame (base centre, front face at z = −0.01) carried onto the leaning panel
  const onFront = ([x, y, z]: Vec3): Vec3 => [x, y * c - z * sn, -foot + y * sn + z * c]
  return {
    def: 'tmpl.floor-sign',
    parts: [
      box('front', [0, 0, -foot], [0.36, H, 0.02], 'tmpl.code.caution', { rot: [lean, 0, 0] }),
      box('back', [0, 0, foot], [0.36, H, 0.02], 'tmpl.code.caution', { rot: [-lean, 0, 0] }),
      box('hinge', [0, H * c - 0.02, 0], [0.37, 0.03, 0.03], 'tmpl.recess', nd),
      ...warningTriangle('warn', [0, 0.2, -0.01], 0.2, 'tmpl.code.hazard', 'tmpl.code.caution').map((p) => ({ ...p, rot: [lean, 0, 0] as Vec3, at: onFront(p.at) })),
    ],
    ...SMALL,
  }
}

// ─── 5. Wall module (refs 12, 13) ───────────────────────────────────────────────────────────────────────────────────

/**
 * A 2 m wall module of the wall-panel kit: a panel-white face split by dark seams into a tall and a low panel, a
 * chamfered corner pilaster, a section-coded trim line at hand height, the code plate, a cyan light line at the
 * skirting with its flat spill on the floor (light as line on a neutral surface, ref 13), and a floor guide line
 * with a chevron in the section's colour (Q21 wayfinding).
 */
export function wallModule(code: SectionCode): EntityDef {
  const W = 2
  const H = 3
  const D = 0.3
  const fz = -D / 2
  const parts: Part[] = [
    box('wall', [0, 0, 0], [W, H, D], 'tmpl.panel'),
    shell('pilaster', [W / 2 + 0.12, 0, -0.03], [0.24, H, D + 0.06], 0.07, 'tmpl.panel'),
    box('seamV', [-0.2, 0.2, fz - 0.003], [0.02, H - 0.4, 0.006], 'tmpl.recess', nd),
    box('seamH', [0, 2.2, fz - 0.003], [W, 0.02, 0.006], 'tmpl.recess', nd),
    box('skirt', [0, 0, fz - 0.03], [W, 0.16, 0.06], 'tmpl.recess'),
    box('skirtGlow', [0, 0.17, fz - 0.03], [W - 0.1, 0.025, 0.02], 'tmpl.glow.cyan', glow),
    box('spill', [0, 0, fz - 0.4], [W - 0.1, 0.004, 0.6], 'tmpl.glow.spill', glow),
    box('trim', [0, 1.0, fz - 0.01], [W, 0.1, 0.02], code.slot, nd),
    box('plate', [0.45, 1.5, fz - 0.012], [0.6, 0.46, 0.024], code.slot, nd),
    ...stencil('code', code.label, [0.45, 1.58, fz - 0.024], 0.3, code.glyph),
    // the floor guide: a line along the wall and a chevron, in the section's colour (painted, flat)
    box('guide', [0, 0.001, fz - 0.95], [W, 0.006, 0.06], code.slot, nd),
    ext('chevron', [[-0.5, 0], [0, 0.5], [-0.5, 1], [-0.1, 1], [0.4, 0.5], [-0.1, 0]], [0.6, 0.004, fz - 0.8], [0.3, 0.3, 0.006], code.slot, { ...nd, rot: [-Math.PI / 2, 0, 0] }),
  ]
  return { def: `tmpl.wall.${code.label.toLowerCase()}`, parts, ...BASE }
}

// ─── 6. The 1920s register: a reception counter (owner refs 15–17) ──────────────────────────────────────────────────

/** A racetrack (stadium) plan outline in the extrude cell: a `w` × `d` rectangle with half-round ends, `segs` per end. */
export function racetrack(w: number, d: number, segs = 6): Pt[] {
  const r = Math.min(d / 2, w / 2)
  const pts: Pt[] = []
  for (const [cx, a0] of [[w / 2 - r, -Math.PI / 2], [-(w / 2 - r), Math.PI / 2]] as const) {
    for (let i = 0; i <= segs; i++) {
      const a = a0 + (Math.PI * i) / segs
      pts.push([(cx + r * Math.cos(a)) / w, (d / 2 + r * Math.sin(a)) / d])
    }
  }
  return pts
}

/** A plan-view slab: the outline lies in x–z (front = −z), extruded up from `y` by `h`. */
const plan = (name: string, outline: readonly Pt[], y: number, [w, h, d]: Vec3, slot: string, o: Opts = {}) =>
  ext(name, outline, [0, y + h / 2, d / 2], [w, d, h], slot, { rot: [-Math.PI / 2, 0, 0], ...o })

/**
 * A 1920s reception counter: a racetrack of green marble on a dark plinth, two brass inlay lines round it, a pale
 * stone top over a light line (the period's lit cornice: light as line, style guide §5), a brass stepped emblem on
 * the front; behind it a dark marble screen with brass fluting and a stepped crown; a stone floor border with a
 * brass line round the dark field it stands on. Period vocabulary only (stepped forms, fluting, inlay); nothing
 * taken one for one from the reference.
 */
export function decoCounter(): EntityDef {
  const W = 3.2
  const D = 1.3
  const parts: Part[] = [
    plan('field', racetrack(W + 1.4, D + 1.4), 0, [W + 1.4, 0.008, D + 1.4], 'tmpl.deco.marbleDark', nd),
    plan('fieldLine', racetrack(W + 1.1, D + 1.1), 0.008, [W + 1.1, 0.004, D + 1.1], 'tmpl.deco.brass', nd),
    plan('fieldIn', racetrack(W + 1.04, D + 1.04), 0.008, [W + 1.04, 0.006, D + 1.04], 'tmpl.deco.marbleDark', nd),
    plan('plinth', racetrack(W + 0.08, D + 0.08), 0, [W + 0.08, 0.12, D + 0.08], 'tmpl.deco.marbleDark'),
    plan('body', racetrack(W, D), 0.12, [W, 0.92, D], 'tmpl.deco.marble'),
    ...[0.26, 0.86].map((y, k) => plan(`inlay${k}`, racetrack(W + 0.012, D + 0.012), y, [W + 0.012, 0.025, D + 0.012], 'tmpl.deco.brass', nd)),
    plan('lipGlow', racetrack(W + 0.03, D + 0.03), 1.04, [W + 0.03, 0.025, D + 0.03], 'tmpl.glow.cyan', glow),
    plan('top', racetrack(W + 0.16, D + 0.16), 1.065, [W + 0.16, 0.07, D + 0.16], 'tmpl.deco.stone'),
    // the front emblem: a stepped ziggurat in brass over a fan of three lines
    ext('emblem', [[-0.5, 0], [0.5, 0], [0.5, 0.3], [0.3, 0.3], [0.3, 0.6], [0.1, 0.6], [0.1, 1], [-0.1, 1], [-0.1, 0.6], [-0.3, 0.6], [-0.3, 0.3], [-0.5, 0.3]], [0, 0.42, -D / 2 - 0.006], [0.5, 0.36, 0.012], 'tmpl.deco.brass', nd),
    // the screen behind: dark marble, brass fluting, a stepped crown
    box('screen', [0, 0, D / 2 + 0.9], [2.4, 2.6, 0.2], 'tmpl.deco.marbleDark'),
    box('crown0', [0, 2.6, D / 2 + 0.9], [1.6, 0.25, 0.2], 'tmpl.deco.marbleDark'),
    box('crown1', [0, 2.85, D / 2 + 0.9], [0.9, 0.25, 0.2], 'tmpl.deco.marbleDark'),
    box('crown2', [0, 3.1, D / 2 + 0.9], [0.36, 0.25, 0.2], 'tmpl.deco.marbleDark'),
    ...[[2.4, 2.6], [1.6, 2.85], [0.9, 3.1], [0.36, 3.35]].map(([w, y], k) => box(`crownEdge${k}`, [0, y! - 0.025, D / 2 + 0.79], [w! + 0.02, 0.025, 0.02], 'tmpl.deco.brass', nd)),
  ]
  for (let k = 0; k < 7; k++) {
    const x = (k - 3) * 0.3
    parts.push(box(`flute${k}`, [x, 0.3, D / 2 + 0.79], [0.03, 2.0 + (3 - Math.abs(k - 3)) * 0.12, 0.02], 'tmpl.deco.brass', nd))
  }
  return { def: 'tmpl.deco.counter', parts, ...BASE }
}

// ─── Gallery list ───────────────────────────────────────────────────────────────────────────────────────────────────

export const TEMPLATE_PROPS: readonly { info: PropInfo; make: () => EntityDef }[] = [
  { info: { def: 'tmpl.door.today', title: 'Door, today (baseline)', place: 'route', why: 'Today\'s sliding door (doorMesh.ts) as a def: the comparison for the template door.' }, make: doorToday },
  { info: { def: 'tmpl.door.open', title: 'Template door: open (STORE A1)', place: 'route', why: 'Art template: frame in wall, cyan line, access panel, section plate; leaves parked.' }, make: () => door('open') },
  { info: { def: 'tmpl.door.closed', title: 'Template door: closed (HYDRO D4)', place: 'route', why: 'Art template: twin grey leaves, window cut, section foot band (Q21).' }, make: () => door('closed', CODES.hydro) },
  { info: { def: 'tmpl.door.fire', title: 'Template door: fire door shut', place: 'route', why: 'Art template: fire orange only here, hazard bands, FIRE / DOOR, red line.' }, make: () => door('fire', CODES.atmos) },
  { info: { def: 'tmpl.door.locked', title: 'Template door: locked (MED B2)', place: 'route', why: 'Art template: red lamp, red line, alarm bar (Q26 key cards).' }, make: () => door('locked', CODES.med) },
  { info: { def: 'tmpl.deco.door.open', title: '1920s door: open', place: 'gate', why: 'Q89: the territory dress on the same slider; stone surround, fluted marble pilasters, stepped crown.' }, make: () => decoDoor('open') },
  { info: { def: 'tmpl.deco.door.closed', title: '1920s door: closed', place: 'gate', why: 'Q89: green marble leaves, brass inlay frame, stepped window, lit cornice (cyan).' }, make: () => decoDoor('closed') },
  { info: { def: 'tmpl.deco.door.fire', title: '1920s door: fire door shut', place: 'gate', why: 'Safety keeps its meaning in the dressing: fire leaves, hazard bands, FIRE / DOOR, red cornice.' }, make: () => decoDoor('fire') },
  { info: { def: 'tmpl.slab.door.glass.closed', title: 'Slab door (Q130): public, closed', place: 'route', why: 'Q130 "A, all doors": smoked glass leaves, cool-white strip on head and meeting edges, status pillar.' }, make: () => slabDoor('closed', 'glass') },
  { info: { def: 'tmpl.slab.door.deco.closed', title: 'Slab door (Q130): territory, closed', place: 'route', why: 'Warm-white strip and one brass line under it: the Q89 cue without the period frame.' }, make: () => slabDoor('closed', 'deco') },
  { info: { def: 'tmpl.slab.door.station.open', title: 'Slab door (Q130): technical, open (STORE A1)', place: 'route', why: 'Cyan strip, section plate on the head (Q85), leaves parked.' }, make: () => slabDoor('open', 'station') },
  { info: { def: 'tmpl.slab.door.deco.locked', title: 'Slab door (Q130): locked', place: 'route', why: 'Alarm keeps its meaning: red strips, red lamp, dark red leaves (office 3).' }, make: () => slabDoor('locked', 'deco') },
  { info: { def: 'tmpl.deco.door.locked', title: '1920s door: locked', place: 'gate', why: 'Alarm keeps its meaning: red lamp, red cornice, alarm bar (office 3).' }, make: () => decoDoor('locked') },
  { info: { def: 'tmpl.storage', title: 'Template storage unit (room 201)', place: 'quarters', why: 'Art template: chamfered modules, dark reveals, status lamps; today\'s equivalent: the wardrobe.' }, make: storageUnit },
  { info: { def: 'tmpl.tank.cyan', title: 'Template growth tank: filled cyan', place: 'lab', why: 'Art template: the lab tank, where frozen bodies are thawed until functional; the freezer stands beside it.' }, make: () => growthTank('cyan') },
  { info: { def: 'tmpl.tank.yellow', title: 'Template growth tank: filled yellow', place: 'lab', why: 'Art template: growth fluid state.' }, make: () => growthTank('yellow') },
  { info: { def: 'tmpl.tank.empty', title: 'Template growth tank: empty', place: 'lab', why: 'Art template: drained state.' }, make: () => growthTank('empty') },
  { info: { def: 'tmpl.tank.burst', title: 'Template growth tank: burst', place: 'lab', why: 'Art template: fault state, the spill on the floor.' }, make: () => growthTank('burst') },
  { info: { def: 'tmpl.tug', title: 'Template janitor tug + trailer', place: 'route', why: 'Art template: the workshop\'s service tug (O98); caution yellow over grey.' }, make: janitorTug },
  { info: { def: 'tmpl.floor-sign', title: 'Template floor sign', place: 'route', why: 'Art template: the tug kit\'s A-frame sign.' }, make: floorSign },
  { info: { def: 'tmpl.wall.l3', title: 'Template wall module: ATMOS L3', place: 'route', why: 'Wall-panel kit (ref 12): life support code, light as line (ref 13).' }, make: () => wallModule(CODES.atmos) },
  { info: { def: 'tmpl.wall.a1', title: 'Template wall module: STORE A1', place: 'route', why: 'Wall-panel kit: the workshop / store code with the floor guide (Q21, Q40).' }, make: () => wallModule(CODES.store) },
  { info: { def: 'tmpl.deco.counter', title: '1920s register: reception counter', place: 'gate', why: 'Owner 2026-12-05 "art style of 20s": front-of-house (lobby by the elevator, reception), Q86.' }, make: decoCounter },
]
