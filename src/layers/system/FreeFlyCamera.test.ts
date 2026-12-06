// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { Euler, PerspectiveCamera } from 'three'
import { FreeFlyCamera } from './FreeFlyCamera'

function setup() {
  const cam = new PerspectiveCamera()
  cam.position.set(0, 0, 0)
  cam.lookAt(1, -0.3, -1) // some heading and a downward pitch
  const dom = document.createElement('div')
  const fly = new FreeFlyCamera(cam, dom, 10)
  const hold = (code: string, secs: number) => {
    dom.dispatchEvent(new KeyboardEvent('keydown', { code }))
    for (let i = 0; i < secs * 60; i++) fly.update(1 / 60)
    dom.dispatchEvent(new KeyboardEvent('keyup', { code }))
  }
  return { cam, dom, fly, hold }
}
const roll = (cam: PerspectiveCamera) => new Euler().setFromQuaternion(cam.quaternion, 'YXZ').z

describe('fly camera profiles', () => {
  it('starts on the level profile', () => {
    expect(setup().fly.profile).toBe('level')
  })

  it('level: Q/E move straight down/up along world Y and never rotate the view', () => {
    const { cam, hold } = setup()
    const q0 = cam.quaternion.clone()
    hold('KeyE', 1)
    expect(cam.position.y).toBeCloseTo(10, 6)
    expect(Math.hypot(cam.position.x, cam.position.z)).toBeLessThan(1e-9)
    hold('KeyQ', 1)
    expect(cam.position.y).toBeCloseTo(0, 6)
    expect(cam.quaternion.angleTo(q0)).toBeLessThan(1e-6)
    expect(Math.abs(roll(cam))).toBeLessThan(1e-9)
  })

  it('free: Q rolls the view (negative control for the level profile)', () => {
    const { cam, dom, fly, hold } = setup()
    dom.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' }))
    expect(fly.profile).toBe('free')
    const y0 = cam.position.y
    hold('KeyQ', 0.5)
    expect(Math.abs(roll(cam))).toBeGreaterThan(0.3)
    expect(cam.position.y).toBeCloseTo(y0, 9)
  })

  it('free → level drops the roll and keeps the heading', () => {
    const { cam, dom, fly, hold } = setup()
    const yaw0 = new Euler().setFromQuaternion(cam.quaternion, 'YXZ').y
    fly.setProfile('free')
    hold('KeyQ', 0.5)
    dom.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' }))
    expect(fly.profile).toBe('level')
    fly.update(1 / 60)
    expect(Math.abs(roll(cam))).toBeLessThan(1e-9)
    // Rolling about the view axis of a pitched camera shifts YXZ yaw a little; it stays near.
    expect(Math.abs(new Euler().setFromQuaternion(cam.quaternion, 'YXZ').y - yaw0)).toBeLessThan(0.3)
  })
})
