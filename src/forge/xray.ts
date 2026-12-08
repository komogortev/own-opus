/**
 * The bench's see-through view (owner L22; door leaves L59, 2026-12-06): which material a mesh wears.
 * Toon parts fade to the x-ray toon. Door leaves fade whatever they are drawn with (an iris disc is unlit, the yacht's
 * lens slot), so he sees through a shut door. Every other unlit part (strips, beam glass, glints) keeps glowing, and
 * glass and lines are unchanged. The mesh keeps its material across an iris open/close (only the geometry is swapped).
 */
export type XrayKey = 'toon' | 'xray' | 'unlit' | 'xrayUnlit'

/** The material key for a mesh drawn with `shader`, inside a door leaf or not, with x-ray on or off; null = leave it. */
export function xrayMaterial(shader: string | undefined, leaf: boolean, on: boolean): XrayKey | null {
  if (shader === 'toon') return on ? 'xray' : 'toon'
  if (shader === 'unlit' && leaf) return on ? 'xrayUnlit' : 'unlit'
  return null
}
