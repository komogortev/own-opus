/** Right-button focus (owner 2026-12-07: "right click while in character should zoom in onto whatever mouse points as focus effect"). */
import { PerspectiveCamera } from 'three'
import { describe, expect, it } from 'vitest'
import { CameraRig, FOCUS_ZOOM, type CameraMount, type Slottable } from './CameraRig'

const holder = (slotId: string): Slottable => ({
  slotId,
  cameraMount: (out: CameraMount) => (out.position.set(0, 0, 5), out.target.set(0, 0, 0), out.up.set(0, 1, 0), out),
  applyInput: () => {},
  look: () => {},
  zoom: () => {},
})

const run = (rig: CameraRig, s: number) => {
  for (let t = 0; t < s; t += 1 / 60) rig.update(1 / 60)
}

describe('CameraRig right-button focus', () => {
  it('narrows the view onto the cursor while held and clears it after release', () => {
    const cam = new PerspectiveCamera(60, 2)
    const rig = new CameraRig(cam, holder('character'), 0)
    run(rig, 0.2)
    expect(cam.view?.enabled ?? false).toBe(false) // known negative: no focus, no offset
    rig.focus(true, 0, 0)
    run(rig, 1)
    expect(rig.focusLevel).toBeCloseTo(FOCUS_ZOOM, 2)
    const w = 1 / rig.focusLevel
    expect(cam.view!.width / cam.view!.fullWidth).toBeCloseTo(w, 5)
    expect(cam.view!.offsetX / cam.view!.fullWidth).toBeCloseTo(0.5 - w / 2, 5) // centred on the view's middle
    rig.focus(true, 1, 1) // the top-right corner: the window stays inside the view
    run(rig, 0.1)
    expect(cam.view!.offsetX + cam.view!.width).toBeCloseTo(cam.view!.fullWidth, 5)
    expect(cam.view!.offsetY).toBe(0)
    expect(cam.aspect).toBe(2) // held: the aspect is the view's, not the offset frame's
    rig.focus(false, 0, 0)
    run(rig, 1)
    expect(rig.focusLevel).toBe(1)
    expect(cam.view?.enabled ?? false).toBe(false)
    expect(cam.aspect).toBe(2) // released: no skew (owner 2026-12-07: "restoring back from zoom seems to skew the render")
    expect(cam.projectionMatrix.equals(new PerspectiveCamera(60, 2).projectionMatrix)).toBe(true)
  })

  it('any holder focuses: the player capability "available at all times" (owner 2026-12-07)', () => {
    const cam = new PerspectiveCamera(60, 2)
    const rig = new CameraRig(cam, holder('ship'), 0)
    rig.focus(true, 0, 0)
    run(rig, 1)
    expect(rig.focusLevel).toBeCloseTo(FOCUS_ZOOM, 2)
    expect(cam.view?.enabled).toBe(true)
  })
})
