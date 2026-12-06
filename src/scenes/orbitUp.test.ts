/**
 * Q118: the orbit view's up follows the station's zenith. OrbitControls caches its up at construction
 * (`setControlsUp` contract); known positive first: changing `camera.up` alone leaves the cache on the old up.
 */
import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { setControlsUp } from './StationOrbit'

const cachedUp = (c: OrbitControls) => new Vector3(0, 1, 0).applyQuaternion((c as unknown as { _quatInverse: import('three').Quaternion })._quatInverse)

describe('orbit view up (Q118)', () => {
  const zenith = new Vector3(1, 2, -0.5).normalize()

  it('KNOWN POSITIVE: setting camera.up alone leaves the controls orbiting the old up', () => {
    const cam = new PerspectiveCamera()
    const c = new OrbitControls(cam)
    cam.up.copy(zenith)
    expect(cachedUp(c).distanceTo(zenith)).toBeGreaterThan(0.5)
  })

  it('setControlsUp moves the cache and the camera together, and update() keeps the camera where it was', () => {
    const cam = new PerspectiveCamera()
    const c = new OrbitControls(cam)
    cam.position.set(30, 10, 20)
    setControlsUp(c, zenith)
    expect(cachedUp(c).distanceTo(zenith)).toBeLessThan(1e-9)
    expect(cam.up.distanceTo(zenith)).toBeLessThan(1e-9)
    const before = cam.position.clone()
    c.update()
    expect(cam.position.distanceTo(before)).toBeLessThan(1e-6)
    // the camera's screen-up leans toward the zenith (the view is not rolled)
    const screenUp = new Vector3(0, 1, 0).applyQuaternion(cam.quaternion)
    expect(screenUp.dot(zenith)).toBeGreaterThan(0)
  })
})
