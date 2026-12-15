/** E1: the palette's contract (Spec B §3.1 row E1: ramp value identical, 36 slot hexes, accent reserved). */
import { NearestFilter } from 'three'
import { describe, expect, it } from 'vitest'
import { ACCENT, PALETTE, TOON_RAMP_STEPS, createToonRamp, paint } from './palette'

describe('render/palette (E1)', () => {
  it('the ramp is the one 3-step NearestFilter ramp [90, 170, 255], no mipmaps', () => {
    const t = createToonRamp()
    expect([...(t.image.data as Uint8Array)]).toEqual([90, 170, 255])
    expect(TOON_RAMP_STEPS).toEqual([90, 170, 255])
    expect([t.image.width, t.image.height]).toEqual([3, 1])
    expect(t.minFilter).toBe(NearestFilter)
    expect(t.magFilter).toBe(NearestFilter)
    expect(t.generateMipmaps).toBe(false)
  })

  it('each call makes its own texture (owners dispose their own)', () => {
    expect(createToonRamp()).not.toBe(createToonRamp())
  })

  // The Concert scene pass (2026-12-03) re-authored `concert.backdrop` and added the bench and mood slots (excluded); the Zoo pass (2026-12-04) the frame, line, lit button and mood slots (excluded); the Reception pass (2026-12-04) its glasses, plates, cloth, lit button and mood slots (excluded); figures v2 (2026-12-04) the figure slots (excluded). The polish pass (2026-12-04) the sky slots (excluded). The sliding doors (O40, 2026-12-04) the door slots (excluded). The hall garden (O55/O56, 2026-12-05) the stone, water, trunk and canopy slots (excluded); round 2 (O69/O70) the grass and drink-stand slots (excluded). The art-template prototypes (2026-12-05) the tmpl slots (excluded). Interior round 2 (2026-12-05) the park and elevator slots (excluded). Forge F0 (2026-12-06) the forge and yacht slots (excluded). Readouts R1 (2026-12-14) the hud slots (excluded).
  it('the slots hold the 36 distinct hexes of the four source files; accent is reserved', () => {
    const values = Object.entries(PALETTE).filter(([k]) => k !== ACCENT && !/^(prop|gallery|haze|look|grade|figure|sky|door|tmpl|planet|orbit|park|elev|forge|yacht|hud).|^concert\.(bench|mood)|^zoo\.(frame|line|button|mood)|^reception\.(glass|wine|plate|buffetCloth|button|mood)|^opening\.mood|^street\.(stone|water|trunk|canopy|grass|dispenser|juice|cup|reader|menu)/.test(k)).map(([, v]) => v)
    expect(new Set(values).size).toBe(36)
    expect(ACCENT in PALETTE).toBe(true)
  })

  it('paint returns the slot value', () => {
    expect(paint('zoo.glass')).toBe(0x9ad7ff)
    expect(paint('quarters.bed')).toBe(0xe2e8f0)
  })
})
