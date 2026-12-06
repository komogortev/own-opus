/** Art-template prototypes: valid defs, and the object style guide's colour rules as checks (`docs/ART-STYLE-OBJECTS.md`). */
import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { kitGeometry } from '@/entities/kit'
import { createPalette, defaultBehaviours, defProblems, type EntityDef } from '@/entities'
import { ACCENT, PALETTE, paint, type PaletteSlot } from '@/render/palette'
import { PLACE_HAZE } from '@/render/haze'
import { CODES, TEMPLATE_PROPS, chamferOutline, hazardBand, stencil } from './artTemplate'

const env = { palette: createPalette({ slots: PALETTE }), behaviours: defaultBehaviours(), signals: new Set<string>() }
const DEFS: EntityDef[] = TEMPLATE_PROPS.map((p) => p.make())
const ALL = DEFS.filter((d) => d.def !== 'tmpl.door.today')
const uses = (d: EntityDef, slot: string) => d.parts.some((p) => p.slot === slot)

describe('art-template prototypes', () => {
  it('every def passes the Spec B rules and its gallery info names it and a known place', () => {
    TEMPLATE_PROPS.forEach(({ info }, i) => {
      expect(DEFS[i]!.def).toBe(info.def)
      expect(PLACE_HAZE[info.place]).toBeDefined()
      expect(defProblems(DEFS[i]!, env), info.def).toEqual([])
    })
    expect(new Set(DEFS.map((d) => d.def)).size).toBe(DEFS.length)
  })

  it('is deterministic', () => {
    for (const { make } of TEMPLATE_PROPS) expect(make()).toEqual(make())
  })

  it('paints from tmpl.* slots only, never the reserved accent slot or hue (P1, P2)', () => {
    for (const d of ALL) for (const p of d.parts) {
      expect(p.slot.startsWith('tmpl.'), `${d.def}/${p.name}`).toBe(true)
      expect(p.slot).not.toBe(ACCENT)
      expect(paint(p.slot as PaletteSlot)).not.toBe(PALETTE[ACCENT])
    }
  })

  it('one meaning per code: fire orange only on the fire door and the tank\'s hazard-to-life triangle', () => {
    const fireUsers = ALL.filter((d) => uses(d, 'tmpl.code.fire')).map((d) => d.def)
    const alarmDoor = (def: string) => /^tmpl\.(deco\.)?door\.(fire|locked)$|^tmpl\.slab\.door\.\w+\.(fire|locked)$/.test(def)
    for (const def of fireUsers) expect(alarmDoor(def) || def.startsWith('tmpl.tank.'), def).toBe(true)
    // on a door (either dress), fire orange is the alarm threshold or the fire leaf, never a section colour
    for (const d of ALL.filter((x) => /^tmpl\.(deco\.|slab\.)?door\./.test(x.def) && !x.def.endsWith('.fire'))) {
      for (const p of d.parts.filter((q) => q.slot === 'tmpl.code.fire')) expect(p.name, d.def).toBe('thresholdEdge')
    }
  })

  it('red light means alarm, locked or fault; a normal state shows no red line (cyan / green instead)', () => {
    // the storage unit's closed drawers show a red lamp: locked (style guide §2c), not an exception to the rule
    const red = (d: EntityDef) => d.parts.filter((p) => p.slot === 'tmpl.glow.red' && p.name !== 'drawer1Lamp' && p.name !== 'drawer2Lamp')
    for (const def of ['tmpl.door.open', 'tmpl.door.closed', 'tmpl.deco.door.open', 'tmpl.deco.door.closed', 'tmpl.tank.cyan', 'tmpl.tank.yellow', 'tmpl.tank.empty']) expect(red(ALL.find((d) => d.def === def)!), def).toEqual([])
    for (const def of ['tmpl.door.fire', 'tmpl.door.locked', 'tmpl.deco.door.fire', 'tmpl.deco.door.locked', 'tmpl.tank.burst']) expect(red(ALL.find((d) => d.def === def)!).length, def).toBeGreaterThan(0)
  })

  it('the slab door (Q130): boxes only, red only in alarm, the dress shows in its light (cyan / warm / white), brass one line, the station dress its section plate', () => {
    const slab = ALL.filter((d) => d.def.startsWith('tmpl.slab.door.'))
    expect(slab.map((d) => d.def)).toEqual(['tmpl.slab.door.glass.closed', 'tmpl.slab.door.deco.closed', 'tmpl.slab.door.station.open', 'tmpl.slab.door.deco.locked'])
    const light = { station: 'tmpl.glow.cyan', deco: 'tmpl.glow.warm', glass: 'tmpl.glow.white' } as const
    for (const d of slab) {
      const [, , , dress, state] = d.def.split('.') as [string, string, string, keyof typeof light, string]
      for (const p of d.parts) expect(p.prim.kind, `${d.def}/${p.name}`).toBe('box')
      const strip = d.parts.find((p) => p.name === 'headStrip')!
      expect(strip.slot, d.def).toBe(state === 'locked' ? 'tmpl.glow.red' : light[dress])
      const reds = d.parts.filter((p) => p.slot === 'tmpl.glow.red')
      if (state === 'locked') expect(reds.length, d.def).toBeGreaterThan(0)
      else expect(reds, d.def).toEqual([])
      const brass = d.parts.filter((p) => p.slot === 'tmpl.deco.brass')
      expect(brass.length, d.def).toBe(dress === 'deco' ? 1 : 0)
      for (const p of brass) expect(Math.min(p.size[0], p.size[1]), `${d.def}/${p.name}`).toBeLessThanOrEqual(0.03)
      expect(d.parts.some((p) => p.name === 'codePlate'), d.def).toBe(dress === 'station')
    }
  })

  it('every light is a flat unlit part (no light without shader unlit, no unlit part outside the glow slots)', () => {
    for (const d of ALL) for (const p of d.parts) {
      if (p.slot.startsWith('tmpl.glow.')) expect(p.shader, `${d.def}/${p.name}`).toBe('unlit')
      if (p.shader === 'unlit') expect(p.slot.startsWith('tmpl.glow.'), `${d.def}/${p.name}`).toBe(true)
    }
  })

  it('section codes: each door and wall prints its code on a plate of the code\'s colour', () => {
    expect(new Set(Object.values(CODES).map((c) => c.slot)).size).toBe(Object.keys(CODES).length)
    for (const d of ALL.filter((x) => x.def.startsWith('tmpl.door.') || x.def.startsWith('tmpl.wall.'))) {
      const plate = d.parts.find((p) => p.name === 'codePlate' || p.name === 'plate')!
      expect(plate, d.def).toBeDefined()
      expect(Object.values(CODES).some((c) => c.slot === plate.slot), d.def).toBe(true)
    }
  })

  it('the 1920s door (Q89): deco materials, brass only as lines, no section code; the safety codes as on the station door', () => {
    const deco = ALL.filter((d) => d.def.startsWith('tmpl.deco.door.'))
    expect(deco.map((d) => d.def)).toEqual(['tmpl.deco.door.open', 'tmpl.deco.door.closed', 'tmpl.deco.door.fire', 'tmpl.deco.door.locked'])
    const codeSlots = new Set(Object.values(CODES).map((c) => c.slot as string))
    for (const d of deco) {
      // no section plate or band: the register shows no function codes but the safety ones (style guide §1)
      expect(d.parts.some((p) => p.name === 'codePlate' || p.name.startsWith('foot')), d.def).toBe(false)
      expect(d.parts.filter((p) => codeSlots.has(p.slot) && !(d.def.endsWith('.fire') && p.slot === 'tmpl.code.caution')), d.def).toEqual([])
      // brass is a line: no brass part wider than 3 cm on both of its face's sides
      for (const p of d.parts.filter((q) => q.slot === 'tmpl.deco.brass')) expect(Math.min(p.size[0], p.size[1]), `${d.def}/${p.name}`).toBeLessThanOrEqual(0.03)
      // the frame is the deco dress (stone surround, marble pilasters), whatever the state
      expect(uses(d, 'tmpl.deco.stone') && uses(d, 'tmpl.deco.marbleDark'), d.def).toBe(true)
      // the crown stays under the pavilion's 4 m roof
      for (const p of d.parts) expect(p.at[1] + p.size[1], `${d.def}/${p.name}`).toBeLessThanOrEqual(3.95)
    }
    // the leaves: green marble shut, fire orange as a fire door
    expect(ALL.find((d) => d.def === 'tmpl.deco.door.closed')!.parts.find((p) => p.name === 'leafL')!.slot).toBe('tmpl.deco.marble')
    expect(ALL.find((d) => d.def === 'tmpl.deco.door.fire')!.parts.find((p) => p.name === 'leafL')!.slot).toBe('tmpl.code.fire')
  })

  it('every turned part winds outward (a top-first profile self-shadows under the T2 key)', () => {
    const v = new Vector3()
    const m = new Vector3()
    for (const d of ALL) for (const p of d.parts) {
      if (p.prim.kind !== 'lathe') continue
      const g = kitGeometry(p.prim)
      const pos = g.getAttribute('position')
      const nor = g.getAttribute('normal')
      // outward = the normal points away from the axis or along y away from the profile's middle
      let out = 0
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i)
        m.fromBufferAttribute(nor, i)
        if (m.x * v.x + m.z * v.z > 1e-6 || (Math.abs(m.y) > 0.9 && Math.sign(m.y) === Math.sign(v.y - 0.5))) out++
      }
      expect(out / pos.count, `${d.def}/${p.name}`).toBeGreaterThan(0.6)
      g.dispose()
    }
  })

  it('helpers: the chamfer outline stays in the cell; stencil merges runs; hazard stripes stay inside their band', () => {
    for (const [x, y] of chamferOutline(0.3, 2, 0.5)) {
      expect(Math.abs(x)).toBeLessThanOrEqual(0.5)
      expect(y >= 0 && y <= 1).toBe(true)
    }
    // 'A1': A = 1 + 2 + 1 + 2 + 2 runs, 1 = 1 + 1 + 1 + 1 + 1 → 13 boxes
    expect(stencil('t', 'A1', [0, 0, 0], 0.5, 'tmpl.code.glyph')).toHaveLength(13)
    expect(() => stencil('t', 'Q', [0, 0, 0], 0.5, 'tmpl.code.glyph')).toThrow(/no glyph/)
    const band = hazardBand('h', [0, 0, 0], 1, 0.3, 'tmpl.code.caution')
    expect(band.length).toBeGreaterThan(4)
    const stripes = band.slice(1)
    // one outline for every stripe (one batch), each whole inside the band
    expect(new Set(stripes.map((p) => JSON.stringify(p.prim))).size).toBe(1)
    for (const p of stripes) {
      expect(p.at[0] - p.size[0] / 2).toBeGreaterThanOrEqual(-0.5 - 1e-9)
      expect(p.at[0] + p.size[0] / 2).toBeLessThanOrEqual(0.5 + 1e-9)
    }
    // layered in front of the face at z = 0 (−z is out): base wholly in front, stripes wholly in front of the base
    const back = (p: (typeof band)[number]) => p.at[2] + p.size[2] / 2
    const front = (p: (typeof band)[number]) => p.at[2] - p.size[2] / 2
    expect(back(band[0]!)).toBeLessThanOrEqual(1e-9)
    for (const p of stripes) expect(back(p)).toBeLessThanOrEqual(front(band[0]!) + 1e-9)
  })
})
