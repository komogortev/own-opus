/**
 * Black, sun-glinting solar cells (owner 2026-12-08: "can we make solar panels at least black if not black reflective
 * to sun?"). The cells take a near-black slot and the `gloss` shader (a specular highlight in the star's key light
 * colour); every other part keeps the toon look. Known positive: main's cells were panel grey, toon.
 */
import { describe, expect, it } from 'vitest'
import { Color, Mesh, MeshPhongMaterial, MeshToonMaterial, Scene } from 'three'
import { EntityWorld, createPalette } from '@/entities'
import { PALETTE, TOON_RAMP_STEPS, createToonRamp } from '@/render/palette'
import { SHADER_VARIANTS } from '@/entities/types'
import { ringSolar } from './stationExterior'

const lum = (hex: number) => {
  const c = new Color(hex) // linear
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
}

describe('solar cells: black, glinting toward the sun', () => {
  it('every cell blanket is the near-black cell slot on the gloss shader; frames and backs stay toon', () => {
    const parts = ringSolar().parts
    const cells = parts.filter((p) => /^panel.*Cells$/.test(p.name))
    expect(cells.length).toBeGreaterThan(0)
    for (const p of cells) {
      expect(p.slot).toBe('tmpl.ext.solarCell')
      expect(p.shader).toBe('gloss')
    }
    for (const p of parts.filter((p) => !/Cells$/.test(p.name))) expect(p.shader ?? 'toon').toBe('toon')
    expect(lum(PALETTE['tmpl.ext.solarCell'])).toBeLessThan(0.01)
    // KNOWN POSITIVE: the grey they were
    expect(lum(PALETTE['tmpl.panelB'])).toBeGreaterThan(0.4)
  })

  it('the gloss shader is a known variant and draws as Phong with the star key light as its highlight', () => {
    expect(SHADER_VARIANTS as readonly string[]).toContain('gloss')
    const scene = new Scene()
    const ramp = createToonRamp(TOON_RAMP_STEPS)
    const world = new EntityWorld({ scene, palette: createPalette({ slots: PALETTE, ramp }), defs: [ringSolar()] })
    world.build([{ id: 'solar', def: 'ext.ring.solar', at: [0, 0, 0] }])
    const mats: unknown[] = []
    scene.traverse((o) => {
      if ((o as Mesh).isMesh) mats.push((o as Mesh).material)
    })
    const phong = mats.filter((m): m is MeshPhongMaterial => m instanceof MeshPhongMaterial)
    expect(phong.length).toBeGreaterThan(0)
    for (const m of phong) {
      expect(m.specular.getHex()).toBe(new Color(PALETTE['tmpl.ext.light.key']).getHex())
      expect(m.shininess).toBeGreaterThanOrEqual(40)
    }
    // known negative: the frames and masts are still toon
    expect(mats.some((m) => m instanceof MeshToonMaterial)).toBe(true)
    world.dispose()
    ramp.dispose()
  })
})
