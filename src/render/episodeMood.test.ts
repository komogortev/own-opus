/** Concert scene pass (L-A): the mood rig eases the station's own lights; `street` gives back exactly what was there. */
import { AmbientLight, DirectionalLight, HemisphereLight, Scene } from 'three'
import { describe, expect, it } from 'vitest'
import { MoodRig, NO_FOG, lerpMood, moodValues } from './episodeMood'

function rig() {
  const scene = new Scene()
  const lights = { hemi: new HemisphereLight(0xe8f0ff, 0x2a2e36, 1.0), ambient: new AmbientLight(0xffffff, 0.25), sun: new DirectionalLight(0xfff1d0, 1.4) }
  const mood = new MoodRig(scene, lights, { at: [0, 15, 7], target: [2, 8, 15], angle: 0.3, penumbra: 0.6 })
  return { scene, lights, mood }
}

describe('render/episodeMood (Concert L-A)', () => {
  it('on construction nothing changes: street = the station as it was, the spot dark, no fog in reach', () => {
    const { scene, lights, mood } = rig()
    expect([lights.hemi.intensity, lights.ambient.intensity, lights.sun.intensity, mood.spot.intensity]).toEqual([1, 0.25, 1.4, 0])
    expect(scene.fog).toBe(mood.fog)
    expect(mood.fog.near).toBe(NO_FOG.near)
    expect(mood.spot.castShadow).toBe(false)
  })

  it('house down eases over its ramp; then street brings every value back', () => {
    const { lights, mood } = rig()
    mood.set('concert.house', 2)
    mood.update(1) // halfway: between the two
    expect(lights.hemi.intensity).toBeLessThan(1)
    expect(lights.hemi.intensity).toBeGreaterThan(0.45)
    mood.update(1.5)
    expect(lights.hemi.intensity).toBeCloseTo(0.45)
    expect(mood.spot.intensity).toBe(5)
    expect(mood.fog.far).toBeCloseTo(62)
    mood.set('street', 0)
    expect([lights.hemi.intensity, lights.ambient.intensity, lights.sun.intensity, mood.spot.intensity]).toEqual([1, 0.25, 1.4, 0])
    expect(lights.hemi.color.getHex()).toBe(0xe8f0ff)
    expect(mood.fog.near).toBe(NO_FOG.near)
  })

  it('confirm is warmer and brighter than defy (the verdict reads in the light)', () => {
    const street = moodValues('street', { sky: 0xffffff, ground: 0, hemi: 1, ambient: 0.25, sun: 1.4, sunColor: 0xffffff, spot: 0, spotColor: 0xffffff, fogNear: 1e6, fogFar: 2e6, haze: 0 })
    const c = moodValues('concert.confirm', street)
    const d = moodValues('concert.defy', street)
    expect(c.hemi).toBeGreaterThan(d.hemi)
    expect(c.spot).toBeGreaterThan(d.spot)
    expect(c.sky >> 16).toBeGreaterThan(d.sky >> 16) // more red
    expect(lerpMood(c, d, 0).hemi).toBeCloseTo(c.hemi)
    expect(lerpMood(c, d, 1).fogNear).toBeCloseTo(d.fogNear)
  })

  it('Zoo exhibit (scene pass 2026-12-04, L-A): the spot moves over the core, the hall dims, the sun holds for the key', () => {
    const scene = new Scene()
    const lights = { hemi: new HemisphereLight(0xe8f0ff, 0x2a2e36, 1.0), ambient: new AmbientLight(0xffffff, 0.25), sun: new DirectionalLight(0xfff1d0, 1.4) }
    const concert = { at: [0, 11, 6] as const, target: [0, 7, 9] as const, angle: 0.24, penumbra: 0.6 }
    const zoo = { at: [0, 11.4, 0] as const, target: [0, 6, 0] as const, angle: 1.16, penumbra: 0.25 }
    const mood = new MoodRig(scene, lights, { concert, zoo })
    expect(mood.spot.position.toArray()).toEqual([0, 11, 6]) // the first rig is the initial aim
    mood.set('zoo.exhibit', 0)
    expect(mood.spot.position.toArray()).toEqual([0, 11.4, 0])
    expect(mood.spot.angle).toBeCloseTo(1.16)
    expect(mood.spot.intensity).toBeGreaterThan(0)
    expect(lights.hemi.intensity).toBeLessThan(1)
    expect(lights.sun.intensity).toBeGreaterThanOrEqual(0.9) // the key light follows the sun: his shadow holds
    expect(mood.fog.far).toBeLessThan(NO_FOG.near)
    // Easing back to the street keeps the aim (the light fades where it was), then the Concert re-aims it.
    mood.set('street', 2)
    mood.update(1)
    expect(mood.spot.position.toArray()).toEqual([0, 11.4, 0])
    mood.update(1.5)
    expect([lights.hemi.intensity, mood.spot.intensity]).toEqual([1, 0])
    mood.set('concert.house', 0)
    expect(mood.spot.position.toArray()).toEqual([0, 11, 6])
  })

  it('a spot that is off takes the colour it eases to (no colour drift from black)', () => {
    const street = moodValues('street', { sky: 0xffffff, ground: 0, hemi: 1, ambient: 0.25, sun: 1.4, sunColor: 0xffffff, spot: 0, spotColor: 0x000000, fogNear: 1e6, fogFar: 2e6, haze: 0 })
    const z = moodValues('zoo.exhibit', street)
    expect(lerpMood(street, z, 0.1).spotColor).toBe(z.spotColor)
    expect(lerpMood(street, z, 0.1).haze).toBe(z.haze)
  })

  it('dispose takes the spot and the fog back out', () => {
    const { scene, mood } = rig()
    mood.dispose()
    expect(scene.fog).toBeNull()
    expect(scene.children.includes(mood.spot)).toBe(false)
  })
})
