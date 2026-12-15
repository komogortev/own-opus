/**
 * The bodies' night side is dark (owner 2026-12-14, from the helm chase: "How come the rear side of the moon is that
 * bright? Doesn't it have to be darker?").
 *
 * Which lights reach them: the planets and the Moon are drawn in the system layer's own scene (the station's view
 * renders `sys.scene` with `sys.camera`; the orbit view the same), lit by its ambient (0.08) and the sun's point light
 * (3), not by the station's fill (its hemisphere and ambient light only the station's scene). The night side's light
 * came from their toon ramp: three's toon shading looks the sun's N·L up in the ramp on the dark half too, and the
 * shared 3-step ramp `[90, 170, 255]` gave it 90/255 of the sun facing away and 170/255 near the terminator.
 *
 * Fix: the bodies' own ramp (`BODY_RAMP_STEPS`) is black across the dark half, the day half's bands unchanged; the night side keeps the system's ambient,
 * 0.08 against 3.08 by day (2.6 %: the faint fill, standing in for earthshine). The station's ramp is unchanged.
 *
 * Computed from the scene's lights and the mesh's ramp with three's toon formula (not rendered: no WebGL in tests).
 */
import { describe, expect, it } from 'vitest'
import { AmbientLight, HemisphereLight, PointLight, type DataTexture } from 'three'
import { SystemLayer } from './SystemLayer'
import { TOY } from '@/universe/profiles'
import { meshFromBuffers } from '@/prefabs/planet/buildMesh'
import { TOON_RAMP_STEPS, createToonRamp } from '@/render/palette'

/** three's toon irradiance for one light: the ramp (nearest) at N·L · 0.5 + 0.5. */
function toon(ramp: DataTexture, dotNL: number): number {
  const data = ramp.image.data as Uint8Array
  const n = data.length
  const i = Math.min(n - 1, Math.max(0, Math.floor((dotNL * 0.5 + 0.5) * n)))
  return data[i]! / 255
}

function lights() {
  const layer = new SystemLayer({ planets: TOY.planets })
  let ambient = 0
  let hemi = 0
  let sun = 0
  layer.scene.traverse((o) => {
    if (o instanceof AmbientLight) ambient += o.intensity
    if (o instanceof HemisphereLight) hemi += o.intensity
    if (o instanceof PointLight) sun += o.intensity
  })
  layer.dispose()
  return { ambient, hemi, sun }
}

/** Night (N·L ≤ −0.05, the brightest point of it) against day (N·L = 1). */
function nightOverDay(ramp: DataTexture) {
  const { ambient, sun } = lights()
  const day = ambient + sun * toon(ramp, 1)
  let night = 0
  for (let d = -1; d <= -0.05; d += 0.01) night = Math.max(night, ambient + sun * toon(ramp, d))
  return { day, night, ratio: night / day }
}

function bodyRamp(): DataTexture {
  const b = { seed: 1, segments: 1, positions: new Float32Array(9), normals: new Float32Array(9), colors: new Float32Array(9), indices: new Uint32Array([0, 1, 2]) }
  const pm = meshFromBuffers(b)
  const ramp = pm.mesh.material.gradientMap as DataTexture
  const copy = createToonRamp(Array.from(ramp.image.data as Uint8Array))
  pm.dispose()
  return copy
}

describe("the bodies' night side is dark", () => {
  it('the system scene is lit by its ambient and the sun only (no hemisphere fill)', () => {
    const l = lights()
    console.info(`[night lights] system scene: ambient ${l.ambient}, hemisphere ${l.hemi}, sun ${l.sun}`)
    expect(l.hemi).toBe(0)
    expect(l.sun).toBeGreaterThan(0)
  })

  it('KNOWN POSITIVE: on the shared 3-step ramp (the build before) the night side is over 30 % of the day side', () => {
    const r = nightOverDay(createToonRamp())
    console.info(`[night KP] shared ramp: night ${r.night.toFixed(2)} / day ${r.day.toFixed(2)} = ${(100 * r.ratio).toFixed(1)} %`)
    expect(r.ratio).toBeGreaterThan(0.3)
  })

  it("on the bodies' ramp the night side is at most 10 % of the day side", () => {
    const r = nightOverDay(bodyRamp())
    console.info(`[night] bodies' ramp: night ${r.night.toFixed(2)} / day ${r.day.toFixed(2)} = ${(100 * r.ratio).toFixed(1)} %`)
    expect(r.ratio).toBeLessThanOrEqual(0.1)
    expect(r.night).toBeGreaterThan(0) // the faint fill: never pitch black
  })

  it("the day side is lit as before: the bodies' ramp equals the shared one wherever N·L ≥ 0", () => {
    const body = bodyRamp()
    const shared = createToonRamp()
    for (let d = 0; d <= 1; d += 0.01) expect(toon(body, d)).toBe(toon(shared, d))
  })

  it("the station's ramp is unchanged", () => {
    expect([...TOON_RAMP_STEPS]).toEqual([90, 170, 255])
    expect(Array.from(createToonRamp().image.data as Uint8Array)).toEqual([90, 170, 255])
  })
})
