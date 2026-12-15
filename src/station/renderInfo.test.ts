/**
 * R3 fix 5: `renderer.info` counted only the interior render: three's auto reset zeroes it at every `render()`, so
 * the backdrop pass drawn first was lost from the HUD and `station.info()`. One reset per frame, before the backdrop.
 * Headless: `StationLayer.render` on a renderer double whose `render()` follows three's WebGLInfo rule.
 */
import { describe, expect, it } from 'vitest'
import type { WebGLRenderer } from 'three'
import { StationLayer } from './StationLayer'

function rendererDouble(callsPerPass: Map<unknown, number>) {
  const info = {
    autoReset: true,
    render: { calls: 0, triangles: 0, frame: 0 },
    reset() {
      this.render.calls = 0
      this.render.triangles = 0
    },
  }
  return {
    info,
    autoClear: true,
    clear() {},
    clearDepth() {},
    shadowMap: { enabled: true },
    render(scene: unknown) {
      if (info.autoReset) info.reset() // three: WebGLRenderer.render → `if (info.autoReset) info.reset()`
      info.render.calls += callsPerPass.get(scene) ?? 0
    },
  }
}

describe('renderer.info over the station frame (R3 fix 5)', () => {
  it('counts the backdrop pass and the interior pass, once per frame', () => {
    const backdrop = { name: 'backdrop' }
    const scene = { name: 'interior' }
    const quad = { name: 'grade quad' }
    const r = rendererDouble(new Map<unknown, number>([[backdrop, 7], [scene, 40], [quad, 1]]))
    // The episode grade (polish pass 2026-12-04) draws its LUT quad last: it counts in the same frame.
    const grade = { begin() {}, end: (rr: { render(s: unknown): void }) => rr.render(quad) }
    const layer = { backdrop, backdropCamera: {}, scene, camera: {}, grade, shadow: { prepare() {}, classify() {} }, outside: { render: () => false }, beforeOutside: new Set() } // on the decks the outside pass draws nothing
    const render = StationLayer.prototype.render
    render.call(layer as unknown as StationLayer, r as unknown as WebGLRenderer)
    expect(r.info.render.calls).toBe(48)
    render.call(layer as unknown as StationLayer, r as unknown as WebGLRenderer)
    expect(r.info.render.calls).toBe(48) // reset per frame, not summed across frames
  })
})
