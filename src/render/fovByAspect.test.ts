import { describe, expect, it } from 'vitest'
import { PerspectiveCamera } from 'three'
import { PORTRAIT_MAX_VFOV, baseFov, fitCamera, horizontalFov, setBaseFov, verticalFovForAspect } from './fovByAspect'

describe('verticalFovForAspect', () => {
  it('landscape and square keep the design fov', () => {
    expect(verticalFovForAspect(65, 16 / 9)).toBe(65)
    expect(verticalFovForAspect(65, 1)).toBe(65)
  })
  it('portrait keeps the design fov across (horizontal = 65° on a 375×812 phone, vertical 108.1°)', () => {
    const a = 375 / 812
    const v = verticalFovForAspect(65, a)
    expect(v).toBeCloseTo(108.12, 1)
    expect(horizontalFov(v, a)).toBeCloseTo(65, 6)
    expect(horizontalFov(65, a)).toBeLessThan(34) // what the plain 65° vertical gave: the slit
  })
  it('a very tall screen caps the vertical fov', () => {
    expect(verticalFovForAspect(65, 0.2)).toBe(PORTRAIT_MAX_VFOV)
  })
  it('degenerate aspects fall back to the design fov', () => {
    expect(verticalFovForAspect(65, 0)).toBe(65)
    expect(verticalFovForAspect(65, Number.NaN)).toBe(65)
  })
})

describe('fitCamera / setBaseFov', () => {
  it('fits portrait, returns to the design fov in landscape (no drift over resizes)', () => {
    const cam = new PerspectiveCamera(65, 1, 0.1, 100)
    fitCamera(cam, 375, 812)
    expect(cam.fov).toBeCloseTo(108.12, 1)
    expect(cam.aspect).toBeCloseTo(375 / 812, 9)
    fitCamera(cam, 375, 812) // a second fit must not compound
    expect(cam.fov).toBeCloseTo(108.12, 1)
    fitCamera(cam, 1600, 900)
    expect(cam.fov).toBe(65)
    expect(baseFov(cam)).toBe(65)
  })
  it('the projection follows the fitted fov', () => {
    const cam = new PerspectiveCamera(65, 1, 0.1, 100)
    fitCamera(cam, 375, 812)
    const yScale = cam.projectionMatrix.elements[5] // 1 / tan(vfov / 2)
    expect(yScale).toBeCloseTo(1 / Math.tan((cam.fov * Math.PI) / 360), 6)
  })
  it('setBaseFov changes the lens and keeps portrait fitting', () => {
    const cam = new PerspectiveCamera(65, 1, 0.1, 100)
    fitCamera(cam, 375, 812)
    setBaseFov(cam, 60)
    expect(horizontalFov(cam.fov, cam.aspect)).toBeCloseTo(60, 6)
    fitCamera(cam, 1920, 1080)
    expect(cam.fov).toBe(60)
  })
})
