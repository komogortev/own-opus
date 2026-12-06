/**
 * Colour grade per episode (INBOX 7c3e51a2; owner 2026-12-04, grade picks G1 for every episode). One full-screen pass
 * on top of the P1 ramps and the mood's lights: the frame is drawn into an sRGB8 MSAA target, then a 3D LUT built in code
 * (a `Data3DTexture` filled from parameters: no texture files, the 2026-11-30 rule holds) maps each colour.
 *
 * The grade works in display (sRGB) values, as a colourist would: black lift, saturation round luma, contrast round
 * mid-grey, a shadow/highlight split tone (tints normalised to luma 1, so they shift hue, not brightness), then a gain.
 * The grade follows the episode mood (`episodeMood.ts`) and eases with it; the LUT is rebuilt only while easing.
 * Values `[proposal]`: tuned by eye in the pane, the owner's walk-through decides. P2: the reserved amber accent must
 * stay readable under every grade.
 */
import {
  Color,
  Data3DTexture,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  SRGBColorSpace,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'
import type { MoodId } from './episodeMood'
import { paint } from './palette'

export interface GradeParams {
  /** Added to black (display values), per channel. */
  lift: readonly [number, number, number]
  saturation: number
  contrast: number
  /** Split-tone colours (hex) and how strongly they apply (0 = none). */
  shadow: number
  high: number
  split: number
  /** Multiplied in, per channel. */
  gain: readonly [number, number, number]
  /** Mid-tone gamma, applied last (> 1 lifts the mids, < 1 sinks them). */
  gamma: number
}

export const IDENTITY_GRADE: GradeParams = { lift: [0, 0, 0], saturation: 1, contrast: 1, shadow: 0x808080, high: 0x808080, split: 0, gain: [1, 1, 1], gamma: 1 }

/** The grade each mood carries (G1 picks). `street` (the roam) is neutral. */
export function gradeForMood(id: MoodId): GradeParams {
  switch (id) {
    case 'street':
      return IDENTITY_GRADE
    case 'opening.lab':
      // The room comes up after his first answer: the same cold, a touch less drained.
      return { lift: [0, 0.004, 0.008], saturation: 0.78, contrast: 1.04, shadow: paint('grade.opening.shadow'), high: paint('grade.opening.high'), split: 0.3, gain: [0.98, 1, 1.02], gamma: 1.03 }
    case 'opening.wake':
      // Cold and clinical: teal shadows, saturation −30 %.
      return { lift: [0, 0.006, 0.01], saturation: 0.7, contrast: 1.05, shadow: paint('grade.opening.shadow'), high: paint('grade.opening.high'), split: 0.35, gain: [0.97, 1, 1.03], gamma: 1 }
    case 'zoo.exhibit':
      // Under glass: a faint cyan-green, saturation −10 %.
      return { lift: [0, 0, 0], saturation: 0.9, contrast: 1.02, shadow: paint('grade.zoo.shadow'), high: paint('grade.zoo.high'), split: 0.18, gain: [0.98, 1.01, 1], gamma: 1 }
    case 'reception.evening':
      // Warm amber, lifted blacks, saturation +10 %.
      return { lift: [0.04, 0.03, 0.015], saturation: 1.1, contrast: 0.97, shadow: paint('grade.reception.shadow'), high: paint('grade.reception.high'), split: 0.25, gain: [1.03, 1, 0.94], gamma: 1.05 }
    case 'concert.house':
      // Deep blue house, the light on him stays warm.
      return { lift: [0, 0, 0.008], saturation: 0.85, contrast: 1.12, shadow: paint('grade.concert.shadow'), high: paint('grade.concert.high'), split: 0.4, gain: [0.96, 0.98, 1.04], gamma: 0.95 }
    case 'concert.confirm':
      // The golden lift.
      return { lift: [0.035, 0.025, 0.01], saturation: 1.05, contrast: 1, shadow: paint('grade.confirm.shadow'), high: paint('grade.confirm.high'), split: 0.3, gain: [1.04, 1, 0.92], gamma: 1.05 }
    case 'concert.defy':
      // Cold and drained.
      return { lift: [0, 0, 0], saturation: 0.6, contrast: 1.1, shadow: paint('grade.defy.shadow'), high: paint('grade.defy.high'), split: 0.35, gain: [0.95, 0.98, 1.04], gamma: 0.95 }
  }
}

const ca = new Color()
const cb = new Color()
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mix3 = (a: readonly number[], b: readonly number[], t: number) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)] as const

export function lerpGrade(a: GradeParams, b: GradeParams, t: number): GradeParams {
  // A split of 0 has no colour to ease from.
  const sh = a.split <= 0 ? b.shadow : b.split <= 0 ? a.shadow : ca.setHex(a.shadow).lerp(cb.setHex(b.shadow), t).getHex()
  const hi = a.split <= 0 ? b.high : b.split <= 0 ? a.high : ca.setHex(a.high).lerp(cb.setHex(b.high), t).getHex()
  return {
    lift: mix3(a.lift, b.lift, t),
    saturation: mix(a.saturation, b.saturation, t),
    contrast: mix(a.contrast, b.contrast, t),
    shadow: sh,
    high: hi,
    split: mix(a.split, b.split, t),
    gain: mix3(a.gain, b.gain, t),
    gamma: mix(a.gamma, b.gamma, t),
  }
}

/** A tint normalised to luma 1 (display values), so the split tone shifts hue, not brightness. */
function tint(hex: number): [number, number, number] {
  const c = ca.setHex(hex, 'srgb-linear') // the hex as display values, untouched
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b || 1
  return [c.r / l, c.g / l, c.b / l]
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

/** The grade applied to one display colour (each channel 0..1). */
export function gradeColor(p: GradeParams, r: number, g: number, b: number): [number, number, number] {
  let c = [p.lift[0] + r * (1 - p.lift[0]), p.lift[1] + g * (1 - p.lift[1]), p.lift[2] + b * (1 - p.lift[2])]
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  c = c.map((x) => (l + (x - l) * p.saturation - 0.5) * p.contrast + 0.5)
  if (p.split > 0) {
    const s = tint(p.shadow)
    const h = tint(p.high)
    const k = smoothstep(0.08, 0.7, l)
    c = c.map((x, i) => x * mix(1, mix(s[i], h[i], k), p.split))
  }
  const inv = 1 / p.gamma
  return [clamp01(c[0] * p.gain[0]) ** inv, clamp01(c[1] * p.gain[1]) ** inv, clamp01(c[2] * p.gain[2]) ** inv]
}

/** The blend between two moods' grades, s. */
export const GRADE_BLEND_S = 1.5

/** LUT edge, texels (trilinear filtering fills between). */
export const LUT_SIZE = 17

/** Fill `out` (RGBA8, `size`³ texels, red fastest) with the grade. */
export function fillLut(p: GradeParams, out: Uint8Array, size = LUT_SIZE): Uint8Array {
  const k = 1 / (size - 1)
  let i = 0
  for (let z = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const c = gradeColor(p, x * k, y * k, z * k)
        out[i++] = Math.round(c[0] * 255)
        out[i++] = Math.round(c[1] * 255)
        out[i++] = Math.round(c[2] * 255)
        out[i++] = 255
      }
  return out
}

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`
const FRAG = /* glsl */ `
  precision highp sampler3D;
  uniform sampler2D tScene;
  uniform sampler3D tLut;
  uniform float lutSize;
  varying vec2 vUv;
  vec3 toSRGB(vec3 c) {
    c = clamp(c, 0.0, 1.0);
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  }
  void main() {
    vec3 s = toSRGB(texture2D(tScene, vUv).rgb);
    vec3 uvw = s * ((lutSize - 1.0) / lutSize) + 0.5 / lutSize;
    gl_FragColor = vec4(texture(tLut, uvw).rgb, 1.0);
  }`

/**
 * The grade pass: `begin` points the renderer at its MSAA target (the scene's passes draw there as before),
 * `end` draws the target through the LUT to the canvas. `enabled = false` renders straight to the canvas (the cost
 * baseline). Eased per mood like the lights.
 */
export class GradePass {
  enabled = true
  readonly lut: Data3DTexture
  private readonly data: Uint8Array
  private readonly target: WebGLRenderTarget
  private readonly material: ShaderMaterial
  private readonly quad: Mesh
  private readonly camera = new OrthographicCamera()
  private readonly size = new Vector2()
  private from: GradeParams = IDENTITY_GRADE
  private to: GradeParams = IDENTITY_GRADE
  private t = 1
  private dur = 0
  /** The grade on screen now. */
  current: GradeParams = IDENTITY_GRADE

  /**
   * `target`: 'srgb8' (default) keeps the dark end precise at half the bandwidth of half-float. Measured 2026-12-04 in the
   * pane, Opening, 1024×768, GPU ms of the station frame (median of 150): direct 0.56 → srgb8 ×4 0.98, half ×4 1.01–1.04;
   * with `samples: 0` the pass is free (0.56) but the frame loses its MSAA.
   */
  constructor(opts: { samples?: number; target?: 'half' | 'srgb8' } = {}) {
    const samples = opts.samples ?? 4
    this.data = new Uint8Array(LUT_SIZE ** 3 * 4)
    this.lut = new Data3DTexture(this.data, LUT_SIZE, LUT_SIZE, LUT_SIZE)
    this.lut.format = RGBAFormat
    this.lut.type = UnsignedByteType
    this.lut.minFilter = this.lut.magFilter = LinearFilter
    this.lut.unpackAlignment = 1
    this.rebuild(IDENTITY_GRADE)
    this.target =
      opts.target === 'half'
        ? new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples, depthBuffer: true })
        : new WebGLRenderTarget(1, 1, { type: UnsignedByteType, colorSpace: SRGBColorSpace, samples, depthBuffer: true })
    this.material = new ShaderMaterial({
      uniforms: { tScene: { value: this.target.texture }, tLut: { value: this.lut }, lutSize: { value: LUT_SIZE } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
    })
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.material)
    this.quad.frustumCulled = false
  }

  /** Blend to the grade of `id` over `GRADE_BLEND_S` (track P spec, P2: a mood change swaps LUTs with a 1.5 s blend). */
  set(id: MoodId): void {
    this.from = this.current
    this.to = gradeForMood(id)
    this.t = 0
    this.dur = GRADE_BLEND_S
  }

  update(dt: number): void {
    if (this.t >= 1) return
    this.t = Math.min(1, this.t + dt / this.dur)
    const s = this.t * this.t * (3 - 2 * this.t)
    this.rebuild(this.t >= 1 ? this.to : lerpGrade(this.from, this.to, s))
  }

  private rebuild(p: GradeParams): void {
    this.current = p
    fillLut(p, this.data)
    this.lut.needsUpdate = true
  }

  /** Before the scene's passes: draw into the grade's target (sized to the canvas). */
  begin(renderer: WebGLRenderer): void {
    if (!this.enabled) return
    renderer.getDrawingBufferSize(this.size)
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) this.target.setSize(this.size.x, this.size.y)
    renderer.setRenderTarget(this.target)
  }

  /** After them: the target through the LUT onto the canvas. */
  end(renderer: WebGLRenderer): void {
    if (!this.enabled) return
    renderer.setRenderTarget(null)
    renderer.render(this.quad, this.camera)
  }

  dispose(): void {
    this.target.dispose()
    this.lut.dispose()
    this.material.dispose()
    this.quad.geometry.dispose()
  }
}
