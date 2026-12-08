// Mobile M0: the game's renderers take the quality preset's pixel ratio (pixel ratio 1 on a phone at dpr 3).
import { afterEach, describe, expect, it, vi } from 'vitest'

const ratios: number[] = []
vi.mock('three', async (orig) => ({
  ...(await orig<typeof import('three')>()),
  WebGLRenderer: class {
    setPixelRatio(r: number) {
      ratios.push(r)
    }
  },
}))

const { defaultBuilders } = await import('./WorldRuntime')

describe('defaultBuilders.renderer pixel ratio', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    ratios.length = 0
  })
  it('a touch device at dpr 3 renders at pixel ratio 1', () => {
    vi.stubGlobal('devicePixelRatio', 3)
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' }))
    defaultBuilders.renderer('interior')
    expect(ratios).toEqual([1])
  })
  it('a desktop at dpr 3 keeps min(dpr, 2)', () => {
    vi.stubGlobal('devicePixelRatio', 3)
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(hover: hover)' }))
    defaultBuilders.renderer('space')
    expect(ratios).toEqual([2])
  })
})
