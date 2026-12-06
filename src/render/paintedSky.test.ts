/** Painted sky (polish pass 2026-12-04, P3): palette per mood family, day/night by the orbit, a 1.5 s blend. */
import { Color, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import type { MoodId } from './episodeMood'
import { PaintedSky, SKY_BLEND_S, dayShare, skyForMood } from './paintedSky'

const ALL: MoodId[] = ['street', 'opening.wake', 'opening.lab', 'zoo.exhibit', 'reception.evening', 'concert.house', 'concert.confirm', 'concert.defy']
const lum = (hex: number) => {
  const c = new Color(hex)
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
}

describe('render/paintedSky', () => {
  it('six mood families, each its own sky; the band is lighter than the zenith (P6)', () => {
    const keys = new Set(ALL.map((id) => JSON.stringify(skyForMood(id))))
    expect(keys.size).toBe(6) // opening ×2 and concert house/defy share
    for (const id of ALL) expect(lum(skyForMood(id).band)).toBeGreaterThan(lum(skyForMood(id).zenith))
  })

  it('the Concert house sky is darker than the roam, confirm warms it back', () => {
    expect(lum(skyForMood('concert.house').band)).toBeLessThan(lum(skyForMood('street').band))
    const c = new Color(skyForMood('concert.confirm').band)
    expect(c.r).toBeGreaterThan(c.b)
  })

  it('day over the sunlit side, night over the dark side, a dusk between', () => {
    const up = new Vector3(0, 1, 0)
    expect(dayShare(up, new Vector3(0, 1, 0))).toBe(1)
    expect(dayShare(up, new Vector3(0, -1, 0))).toBe(0)
    const dusk = dayShare(up, new Vector3(1, 0.05, 0).normalize())
    expect(dusk).toBeGreaterThan(0)
    expect(dusk).toBeLessThan(1)
  })

  it('a mood change blends the sky over 1.5 s; the wind moves the clouds with time', () => {
    const sky = new PaintedSky()
    const up = new Vector3(0, 1, 0)
    sky.set('reception.evening')
    expect(sky.current()).toEqual(skyForMood('street')) // nothing jumps
    sky.update(SKY_BLEND_S / 2, up, 1)
    expect(sky.current().band).not.toBe(skyForMood('street').band)
    expect(sky.current().band).not.toBe(skyForMood('reception.evening').band)
    sky.update(SKY_BLEND_S / 2, up, 1)
    expect(sky.current()).toEqual(skyForMood('reception.evening'))
    expect(sky.material.uniforms.time.value).toBeCloseTo(SKY_BLEND_S)
    expect(sky.material.depthTest || sky.material.depthWrite).toBe(false) // behind everything, costs no depth
    sky.dispose()
  })
  it('vacuum by default: no dome and no clouds round the station; a sky with an atmosphere shows (known positive)', () => {
    expect(new PaintedSky().mesh.visible).toBe(false)
    expect(new PaintedSky({ atmosphere: true }).mesh.visible).toBe(true)
  })
})
