/**
 * asset-quality: the prop look's contract (`propLook.ts`). Known positives first (agent-conduct R2): the shader hooks
 * must find every chunk they patch in three's toon shader, so a three upgrade that renames one fails here instead of
 * silently dropping the look. The EntityWorld side (chamfered boxes, batches unchanged) is tested in
 * `entities/defs/stationProps.test.ts` (render ranks below entities).
 */
import { BoxGeometry, MeshToonMaterial, ShaderLib, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { PROP_LOOK, PROP_LOOK_OFF, PROP_LOOK_T2, chamferBoxGeometry, lookIsOff, lookKey, patchPropMaterial } from './propLook'

const HOOKS = ['#include <common>', '#include <beginnormal_vertex>', '#include <begin_vertex>', '#include <opaque_fragment>']

function compile(mat: MeshToonMaterial) {
  const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: ShaderLib.toon.vertexShader, fragmentShader: ShaderLib.toon.fragmentShader }
  mat.onBeforeCompile(shader as never, undefined as never)
  return shader
}

describe('render/propLook (asset-quality)', () => {
  it('chamfered unit box: 44 triangles, vertices on the unit box corners, offsets only along face tangents', () => {
    const g = chamferBoxGeometry()
    const pos = g.getAttribute('position')
    const off = g.getAttribute('chamfer')
    const nor = g.getAttribute('normal')
    expect(pos.count).toBe(44 * 3)
    const box = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    box.computeBoundingBox()
    g.computeBoundingBox()
    expect(g.boundingBox!.min.toArray()).toEqual(box.boundingBox!.min.toArray())
    expect(g.boundingBox!.max.toArray()).toEqual(box.boundingBox!.max.toArray())
    for (let i = 0; i < pos.count; i++) {
      for (const [k, c] of [pos.getX(i), pos.getY(i) - 0.5, pos.getZ(i)].entries()) expect(Math.abs(c), `vertex ${i} axis ${k}`).toBeCloseTo(0.5)
      // the offset points inward, and is zero along the face normal for the 6 faces (axis-aligned normals)
      const n = new Vector3(nor.getX(i), nor.getY(i), nor.getZ(i))
      const o = new Vector3(off.getX(i), off.getY(i), off.getZ(i))
      const axisAligned = [n.x, n.y, n.z].filter((v) => Math.abs(v) > 1e-6).length === 1
      if (axisAligned) expect(Math.abs(o.dot(n))).toBeLessThan(1e-6)
    }
  })

  it('every triangle winds outward once the chamfer is applied (front faces face out)', () => {
    const g = chamferBoxGeometry()
    const pos = g.getAttribute('position')
    const off = g.getAttribute('chamfer')
    const nor = g.getAttribute('normal')
    const w = 0.1
    const at = (i: number) => new Vector3(pos.getX(i) + off.getX(i) * w, pos.getY(i) + off.getY(i) * w, pos.getZ(i) + off.getZ(i) * w)
    for (let t = 0; t < pos.count; t += 3) {
      const [a, b, c] = [at(t), at(t + 1), at(t + 2)]
      const cross = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a))
      expect(cross.length(), `triangle ${t / 3} has area`).toBeGreaterThan(1e-6)
      expect(cross.dot(new Vector3(nor.getX(t), nor.getY(t), nor.getZ(t))), `triangle ${t / 3}`).toBeGreaterThan(0)
    }
  })

  it("the hooks exist in three's toon shader (known positive for the patch)", () => {
    for (const h of HOOKS) expect(ShaderLib.toon.vertexShader.includes(h) || ShaderLib.toon.fragmentShader.includes(h), h).toBe(true)
  })

  it('the patch injects chamfer, contact and rim code; off leaves the material untouched', () => {
    const on = new MeshToonMaterial()
    patchPropMaterial(on, PROP_LOOK, { chamfered: true })
    const s = compile(on)
    expect(s.vertexShader).toContain('#define PL_CHAMFER')
    expect(s.vertexShader).toContain('transformed += chamfer * plW / plScale')
    expect(s.vertexShader).toContain('objectNormal *= plScale')
    expect(s.fragmentShader).toContain('#define PL_CONTACT')
    expect(s.fragmentShader).toContain('#define PL_RIM')
    expect(s.fragmentShader).toContain('outgoingLight *= plAo')
    expect(s.fragmentShader.indexOf('outgoingLight += plRimColor')).toBeLessThan(s.fragmentShader.indexOf('#include <opaque_fragment>'))
    expect((on as unknown as { flatShading: boolean }).flatShading).toBe(true)

    const cyl = new MeshToonMaterial()
    patchPropMaterial(cyl, PROP_LOOK, { chamfered: false })
    expect(compile(cyl).vertexShader).not.toContain('#define PL_CHAMFER')
    expect(cyl.customProgramCacheKey()).not.toBe(on.customProgramCacheKey())

    const off = new MeshToonMaterial()
    const before = off.onBeforeCompile
    patchPropMaterial(off, PROP_LOOK_OFF, { chamfered: true })
    expect(lookIsOff(PROP_LOOK_OFF)).toBe(true)
    expect(off.onBeforeCompile).toBe(before)
  })

  it('T2: corner AO is injected only for batched parts (`ao`), and swaps the contact band out', () => {
    const batched = new MeshToonMaterial()
    patchPropMaterial(batched, PROP_LOOK_T2, { chamfered: true, ao: true })
    const s = compile(batched)
    expect(s.vertexShader).toContain('#define PL_AO')
    expect(s.vertexShader).toContain('attribute vec4 plAoLo')
    expect(s.vertexShader).toContain('vPlAoHi = plAoHi')
    expect(s.fragmentShader).toContain('uniform float plAoRadius')
    expect(s.fragmentShader.indexOf('outgoingLight *= max( max( plCm.x')).toBeGreaterThan(-1)
    expect(s.fragmentShader.indexOf('outgoingLight *= max( max( plCm.x')).toBeLessThan(s.fragmentShader.indexOf('#include <opaque_fragment>'))
    expect(s.fragmentShader).not.toContain('#define PL_CONTACT')

    const unique = new MeshToonMaterial()
    patchPropMaterial(unique, PROP_LOOK_T2, { chamfered: true })
    expect(compile(unique).vertexShader).not.toContain('#define PL_AO')
    expect(unique.customProgramCacheKey()).not.toBe(batched.customProgramCacheKey())

    // the T1 look never asks for the attributes, even on a batch
    const t1 = new MeshToonMaterial()
    patchPropMaterial(t1, PROP_LOOK, { chamfered: true, ao: true })
    expect(compile(t1).vertexShader).not.toContain('#define PL_AO')
    expect(lookKey(PROP_LOOK_T2)).not.toBe(lookKey(PROP_LOOK))
  })
})
