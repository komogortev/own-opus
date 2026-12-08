/**
 * L59 (2026-12-06): x-ray fades door leaves drawn unlit (the yacht's iris discs) as well as toon parts; every other
 * unlit part keeps glowing (L22). Known negative first: an unlit part outside a leaf is left alone under x-ray.
 */
import { describe, expect, it } from 'vitest'
import { xrayMaterial } from './xray'

describe('x-ray material rule (L22, L59)', () => {
  it('known negative: unlit outside a door leaf, glass and lines stay as drawn with x-ray on', () => {
    expect(xrayMaterial('unlit', false, true)).toBeNull()
    expect(xrayMaterial('glass', false, true)).toBeNull()
    expect(xrayMaterial('lines', false, true)).toBeNull()
    expect(xrayMaterial('glass', true, true)).toBeNull()
  })

  it('an unlit door leaf fades with x-ray on and glows solid again with it off', () => {
    expect(xrayMaterial('unlit', true, true)).toBe('xrayUnlit')
    expect(xrayMaterial('unlit', true, false)).toBe('unlit')
  })

  it('toon parts fade in or out of a leaf, as L22 has it', () => {
    for (const leaf of [false, true]) {
      expect(xrayMaterial('toon', leaf, true)).toBe('xray')
      expect(xrayMaterial('toon', leaf, false)).toBe('toon')
    }
  })
})
