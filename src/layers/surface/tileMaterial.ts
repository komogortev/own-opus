/**
 * Toon material with per-vertex geomorph. The factor is the same formula as `morphFactor`
 * (`prefabs/planet/tiles/quadtree.ts`), computed from the UNMORPHED world position's distance to
 * the focus (the player), so two tiles sharing an edge vertex compute the same factor.
 */
import { MeshToonMaterial, Vector2, Vector3, type DataTexture } from 'three'

/** The toon ramp moved to `render/palette.ts` (E1); this name stays for the surface and station layers that import it. */
export { createToonRamp as createToonGradient } from '@/render/palette'

export interface SharedMorphUniforms {
  uFocus: { value: Vector3 }
  /** 1 = geomorph on, 0 = off (debug / known positive in the browser). */
  uMorphOn: { value: number }
}

export const createSharedMorphUniforms = (): SharedMorphUniforms => ({
  uFocus: { value: new Vector3() },
  uMorphOn: { value: 1 },
})

const MORPH_FACTOR = /* glsl */ `
  vec3 tileWorld0 = (modelMatrix * vec4(position, 1.0)).xyz;
  float tileMorph = uMorphOn * clamp((distance(tileWorld0, uFocus) - uMorphRange.x) / (uMorphRange.y - uMorphRange.x), 0.0, 1.0);
`

export function createTileMaterial(shared: SharedMorphUniforms, range: [number, number], gradientMap: DataTexture): MeshToonMaterial {
  const material = new MeshToonMaterial({ vertexColors: true, gradientMap })
  const uMorphRange = { value: new Vector2(range[0], range[1]) }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFocus = shared.uFocus
    shader.uniforms.uMorphOn = shared.uMorphOn
    shader.uniforms.uMorphRange = uMorphRange
    const src = shader.vertexShader
    shader.vertexShader = src
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uFocus;
uniform float uMorphOn;
uniform vec2 uMorphRange;
attribute vec3 morphPos;
attribute vec3 morphNormal;
attribute vec3 morphColor;`,
      )
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
${MORPH_FACTOR}
#ifdef USE_COLOR
  vColor.rgb = mix(vColor.rgb, morphColor, tileMorph);
#endif`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec3 objectNormal = normalize(mix(vec3(normal), morphNormal, tileMorph));
#ifdef USE_TANGENT
  vec3 objectTangent = vec3(tangent.xyz);
#endif`,
      )
      .replace('#include <begin_vertex>', `vec3 transformed = mix(vec3(position), morphPos, tileMorph);`)
    // A renamed chunk (three upgrade) would make a replace a silent no-op and drop the morph.
    for (const chunk of ['#include <common>', '#include <color_vertex>', '#include <beginnormal_vertex>', '#include <begin_vertex>']) {
      if (!src.includes(chunk)) throw new Error(`tile morph shader: chunk ${chunk} not found`)
    }
  }
  // Every level compiles to the same program; only uniform values differ.
  material.customProgramCacheKey = () => 'surface-tile-morph'
  return material
}
