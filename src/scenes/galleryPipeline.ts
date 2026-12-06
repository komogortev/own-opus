/**
 * DEV-ONLY render pipeline of the asset gallery (slice asset-quality): the post-processing side of the technique
 * matrix (`docs/research/asset-quality-techniques.md`) and the timer that measures each technique's cost.
 *
 * Contract (agent-conduct R8):
 * - Loaded lazily by the gallery (dynamic import on mount), so its passes stay out of the shipped scenes chunk.
 * - `configure(post)` rebuilds the pass chain. `direct` (no post at all, MSAA on the canvas: what every scene does
 *   today) renders straight to the canvas. Any other choice renders through an `EffectComposer`:
 *   RenderPass (MSAA samples 4 when `aa` is 'msaa', else 0) → AO at half resolution → colour grade (linear) →
 *   OutputPass (sRGB) → FXAA or SMAA (they expect sRGB input).
 * - `render()` draws one frame with the current chain.
 * - `bench(frames)` draws `frames` frames, each wrapped in a GPU timer query (EXT_disjoint_timer_query_webgl2) and a
 *   CPU clock round the submit; it resolves when every query is read. GPU figures are null when the extension is
 *   missing or a disjoint event voided the run. Draw calls and triangles are the whole frame's (every pass), from
 *   `renderer.info` with auto reset off.
 */
import { Color, ShaderMaterial, Vector2, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { FXAAPass } from 'three/examples/jsm/postprocessing/FXAAPass.js'
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js'
import { SSAOPass } from 'three/examples/jsm/postprocessing/SSAOPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import type { Pass } from 'three/examples/jsm/postprocessing/Pass.js'
import { paint } from '@/render/palette'

export interface PostChoice {
  aa: 'msaa' | 'none' | 'fxaa' | 'smaa'
  ao: 'none' | 'ssao' | 'gtao'
  grade: boolean
}


export interface BenchRow {
  frames: number
  /** Median GPU time per frame, ms (null: no timer). */
  gpuMs: number | null
  gpuP90: number | null
  /** Median CPU time of the render submit per frame, ms (blocks of 10 frames, each block's mean). */
  cpuMs: number
  calls: number
  triangles: number
  width: number
  height: number
}

/** A cheap grade in linear light: saturation, contrast round mid-grey, a cool-shadow / warm-highlight split tone. */
function gradeShader() {
  const lumN = (c: Color) => c.clone().multiplyScalar(1 / (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b))
  return new ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      shadowTint: { value: lumN(new Color(paint('grade.shadow'))) },
      highTint: { value: lumN(new Color(paint('grade.highlight'))) },
      amount: { value: 0.22 },
      saturation: { value: 0.9 },
      contrast: { value: 1.12 },
    },
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse; uniform vec3 shadowTint; uniform vec3 highTint;
      uniform float amount; uniform float saturation; uniform float contrast;
      varying vec2 vUv;
      void main() {
        vec4 c = texture2D( tDiffuse, vUv );
        float l = dot( c.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
        vec3 col = mix( vec3( l ), c.rgb, saturation );
        col = max( ( col - 0.18 ) * contrast + 0.18, 0.0 );
        vec3 tint = mix( shadowTint, highTint, smoothstep( 0.02, 0.45, l ) );
        col *= mix( vec3( 1.0 ), tint, amount );
        gl_FragColor = vec4( col, c.a );
      }`,
  })
}

/** Half-resolution AO: the composer sizes passes at full size; this halves what it asks for. */
function halfRes<T extends Pass>(p: T): T {
  const set = p.setSize.bind(p)
  p.setSize = (w: number, h: number) => set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)))
  return p
}

export class GalleryPipeline {
  private composer: EffectComposer | null = null
  private post: PostChoice
  private readonly size = new Vector2()

  /** `direct`: the choice that renders straight to the canvas (the gallery's `POST_DIRECT`), the starting state. */
  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
    direct: PostChoice,
  ) {
    this.post = direct
  }

  get choice(): PostChoice {
    return this.post
  }

  configure(post: PostChoice): void {
    this.post = post
    this.disposeComposer()
    if (post.aa === 'msaa' && post.ao === 'none' && !post.grade) return
    this.renderer.getSize(this.size)
    const composer = new EffectComposer(this.renderer)
    composer.renderTarget1.samples = composer.renderTarget2.samples = post.aa === 'msaa' ? 4 : 0
    composer.addPass(new RenderPass(this.scene, this.camera))
    const w = this.size.x
    const h = this.size.y
    if (post.ao === 'ssao') {
      const p = halfRes(new SSAOPass(this.scene, this.camera, w, h, 16))
      p.kernelRadius = 0.35
      p.minDistance = 0.002
      p.maxDistance = 0.03
      composer.addPass(p)
    } else if (post.ao === 'gtao') {
      const p = halfRes(new GTAOPass(this.scene, this.camera, w, h))
      p.blendIntensity = 0.8
      composer.addPass(p)
    }
    if (post.grade) composer.addPass(new ShaderPass(gradeShader()))
    composer.addPass(new OutputPass())
    if (post.aa === 'fxaa') composer.addPass(new FXAAPass())
    else if (post.aa === 'smaa') composer.addPass(new SMAAPass())
    composer.setSize(w, h)
    this.composer = composer
  }

  setSize(w: number, h: number): void {
    this.renderer.setSize(w, h, false)
    this.composer?.setSize(w, h)
  }

  render(): void {
    if (this.composer) this.composer.render()
    else this.renderer.render(this.scene, this.camera)
  }

  async bench(frames: number): Promise<BenchRow> {
    const r = this.renderer
    const gl = r.getContext() as WebGL2RenderingContext
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
    const queries: WebGLQuery[] = []
    const cpu: number[] = []
    // warm-up: compile programs, allocate targets, let the GPU clock up
    for (let i = 0; i < 20; i++) this.render()
    gl.finish()
    r.info.autoReset = false
    let calls = 0
    let triangles = 0
    // CPU: timed per block of 10 frames (performance.now is coarse, ~0.1 ms), the block's mean per frame
    const BLOCK = 10
    for (let i = 0; i < frames; i += BLOCK) {
      const t0 = performance.now()
      for (let k = 0; k < BLOCK; k++) {
        r.info.reset()
        let q: WebGLQuery | null = null
        if (ext) {
          q = gl.createQuery()!
          gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
        }
        this.render()
        if (ext && q) {
          gl.endQuery(ext.TIME_ELAPSED_EXT)
          queries.push(q)
        }
        calls = r.info.render.calls
        triangles = r.info.render.triangles
      }
      cpu.push((performance.now() - t0) / BLOCK)
      // let the browser breathe so queries resolve and the GPU does not queue the whole run
      await new Promise((res) => setTimeout(res, 0))
    }
    r.info.autoReset = true
    let gpu: number[] | null = null
    if (ext) {
      const deadline = performance.now() + 5000
      while (queries.some((q) => !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) && performance.now() < deadline) {
        await new Promise((res) => setTimeout(res, 16))
      }
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT) as boolean
      if (!disjoint && queries.every((q) => gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))) {
        gpu = queries.map((q) => (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6)
      }
      for (const q of queries) gl.deleteQuery(q)
    }
    const med = (xs: number[], p = 0.5) => {
      const s = [...xs].sort((a, b) => a - b)
      return +s[Math.min(s.length - 1, Math.floor(s.length * p))]!.toFixed(3)
    }
    r.getSize(this.size)
    return {
      frames,
      gpuMs: gpu ? med(gpu) : null,
      gpuP90: gpu ? med(gpu, 0.9) : null,
      cpuMs: med(cpu),
      calls,
      triangles,
      width: this.size.x,
      height: this.size.y,
    }
  }

  private disposeComposer(): void {
    if (!this.composer) return
    for (const p of this.composer.passes) p.dispose()
    this.composer.dispose()
    this.composer = null
  }

  dispose(): void {
    this.disposeComposer()
  }
}
