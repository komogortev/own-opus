/**
 * The berthed Tern's coat (owner 2026-12-08: "also can we paint instance? say purple" → "instance of tern I meant,
 * outside hull"): the shell's outward faces purple, its inward faces and every other part the palette's. Known
 * negative: the unpainted bake has no purple at all.
 */
import { describe, expect, it } from 'vitest'
import { Color, Vector3 } from 'three'
import { bake, slotColor } from '@/entities/mountAsset'
import type { EntityDef } from '@/entities/types'
import { YACHT_TERN_DRAFT } from '@/entities/defs/yachtTernDraft'
import { TERN_PAINT } from './ternBerth'

const DEF = YACHT_TERN_DRAFT[0]!
const PURPLE = new Color(TERN_PAINT.colour).getHex()
const BONE = slotColor('yacht.hull').getHex()

/** Per triangle of one part's bake: its colour and its outward-ness (normal · the part's offset from the centre line). */
function faces(name: string, paint = TERN_PAINT) {
  const part = DEF.parts.find((p) => p.name === name)!
  const one: EntityDef = { ...DEF, parts: [part] }
  const g = bake(one, paint)[0]!.geometry
  const pos = g.getAttribute('position')
  const col = g.getAttribute('color')
  const out: { hex: number; n: Vector3; c: Vector3 }[] = []
  for (let t = 0; t + 2 < pos.count; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(pos, t + k))
    const n = b!.clone().sub(a!).cross(c!.clone().sub(a!)).normalize()
    out.push({ hex: new Color(col.getX(t), col.getY(t), col.getZ(t)).getHex(), n, c: a!.clone().add(b!).add(c!).divideScalar(3) })
  }
  g.dispose()
  return out
}

describe('the berthed Tern’s coat: outside hull purple', () => {
  it('a starboard side panel: purple outside (facing +x), bone inside (facing −x)', () => {
    const f = faces('p1_sideRa')
    const big = f.filter((t) => Math.abs(t.n.x) > 0.5)
    expect(big.filter((t) => t.n.x > 0).every((t) => t.hex === PURPLE)).toBe(true)
    expect(big.filter((t) => t.n.x < 0).every((t) => t.hex === BONE)).toBe(true)
    expect(big.some((t) => t.hex === PURPLE) && big.some((t) => t.hex === BONE)).toBe(true)
  })

  it('the keel panel: purple underneath, bone on the cabin side', () => {
    const f = faces('p2_bottom').filter((t) => Math.abs(t.n.y) > 0.5)
    expect(f.filter((t) => t.n.y < 0).every((t) => t.hex === PURPLE)).toBe(true)
    expect(f.filter((t) => t.n.y > 0).every((t) => t.hex === BONE)).toBe(true)
  })

  it('the stern cap’s aft face is purple', () => {
    const f = faces('sternCap').filter((t) => t.n.z > 0.5)
    expect(f.length).toBeGreaterThan(0)
    expect(f.every((t) => t.hex === PURPLE)).toBe(true)
  })

  it('decks and masts keep the bone white', () => {
    for (const name of ['deck1', 'mastLo0']) expect(faces(name).every((t) => t.hex !== PURPLE)).toBe(true)
  })

  it('KNOWN NEGATIVE: no coat, no purple anywhere', () => {
    const all = bake(DEF)
    for (const g of all) {
      const col = g.geometry.getAttribute('color')
      for (let i = 0; i < col.count; i++) expect(new Color(col.getX(i), col.getY(i), col.getZ(i)).getHex() === PURPLE).toBe(false)
      g.geometry.dispose()
    }
  })
})
