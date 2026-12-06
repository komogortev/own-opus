/** F5 (playtest B3): with his back to a wall the camera pulls in to 0.4 m; his own head must not fill the screen. */
import { Texture, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { subjectFigure } from '@/characters/figure'
import { CharacterPawn } from './CharacterPawn'
import type { CameraMount } from './CameraRig'
import type { KccWalker } from './KccWalker'

const walker = { position: new Vector3(0, 1, 0), up: new Vector3(0, 1, 0), heading: new Vector3(0, 0, -1) } as unknown as KccWalker
const mount = (): CameraMount => ({ position: new Vector3(), target: new Vector3(), up: new Vector3() })

/** The body's opacity with a wall `clear` m behind the look-at point's camera seat. */
function at(clear: number): number {
  const pawn = new CharacterPawn(walker, () => clear + 0.3) // the probe's hit; the camera stops 0.3 short of it
  pawn.cameraMount(mount(), 1 / 60)
  return pawn.bodyOpacity
}

describe('F5 body fade at a close camera', () => {
  it('hidden at 0.4 m clearance, whole at 1.2 m, a ramp between 0.4 and 0.8', () => {
    expect(at(0.4)).toBe(0)
    expect(at(1.2)).toBe(1)
    expect(at(1.0)).toBe(1)
    expect(at(0.6)).toBeCloseTo(0.5, 5)
  })

  it('the figure draws it: gone at 0, see-through between, solid again at 1', () => {
    const f = subjectFigure(new Texture(), 0.9)
    const mats = () => f.group.children.flatMap((g) => g.children).map((m) => (m as unknown as { material: { opacity: number; transparent: boolean } }).material)
    f.setOpacity(0)
    expect(f.group.visible).toBe(false)
    f.setOpacity(0.5)
    expect(f.group.visible).toBe(true)
    expect(mats().every((m) => m.transparent && m.opacity === 0.5)).toBe(true)
    f.setOpacity(1)
    expect(mats().every((m) => !m.transparent && m.opacity === 1)).toBe(true)
    f.dispose()
  })
})
