/**
 * The painted sky (INBOX 9d40b8e6; track P spec P3): a dome in the backdrop pass, drawn first and behind everything
 * (the planet, the star and the starfield draw over it), seen through the station's glass. No textures: the shader
 * paints a banded gradient from the lighter band at the planet's horizon (P6) up to the zenith, and two octaves of value
 * noise thresholded into flat two-tone clouds (P4: hard-edged, anti-aliased by the noise's own derivative), carried
 * by a wind that advances in the render loop.
 *
 * "Vertical" is the local vertical of an orbiting station: away from the planet's centre. Day and night follow the
 * station over the planet's day or night side (the sun's direction against that vertical); at night the gradient sinks
 * and the stars come back. The palette is per mood family, blended over 1.5 s like the grade (`grade.ts`).
 * Colours `[proposal]`: tuned by eye in the pane.
 *
 * Vacuum (owner 2026-12-05: "Station is in vacuum. The atmosphere should belong to the planet if the planet is
 * configured to have one"): the dome is off unless built with `atmosphere: true`, so round the station there is only
 * space (the backdrop's black, the starfield, the star and the planet). The mood blend still runs, for a sky that has one.
 */
import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector2, Vector3 } from 'three'
import type { MoodId } from './episodeMood'
import { paint } from './palette'

export interface SkyColors { zenith: number; band: number; cloud: number }

type SkyFamily = 'street' | 'opening' | 'zoo' | 'reception' | 'concert' | 'confirm'
const fam = (f: SkyFamily): SkyColors => ({ zenith: paint(`sky.${f}.zenith`), band: paint(`sky.${f}.band`), cloud: paint(`sky.${f}.cloud`) })

/** The sky each mood paints (day colours; night darkens them in the shader). */
export function skyForMood(id: MoodId): SkyColors {
  switch (id) {
    case 'street':
      return fam('street')
    case 'opening.wake':
    case 'opening.lab':
      return fam('opening')
    case 'zoo.exhibit':
      return fam('zoo')
    case 'reception.evening':
      return fam('reception')
    case 'concert.house':
    case 'concert.defy':
      return fam('concert')
    case 'concert.confirm':
      return fam('confirm')
  }
}

/** The day share (0 night .. 1 day) from the station's vertical and the direction to the star (both unit). */
export function dayShare(up: Vector3, toStar: Vector3): number {
  const x = Math.min(1, Math.max(0, (up.dot(toStar) + 0.15) / 0.4))
  return x * x * (3 - 2 * x)
}

/** Cloud drift, sky-plane units per second `[proposal]`. */
export const SKY_WIND = [0.018, 0.007] as const
export const SKY_BLEND_S = 1.5
/** Dome radius, m: inside the backdrop camera's far plane, outside its near. Depth is neither tested nor written. */
const DOME_R = 1000

const VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`

const FRAG = /* glsl */ `
  uniform vec3 zenith;
  uniform vec3 band;
  uniform vec3 cloud;
  uniform vec3 up;
  uniform float day;
  uniform float time;
  uniform vec2 wind;
  varying vec3 vDir;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    vec3 d = normalize(vDir);
    float h = dot(d, up);
    // Painted bands, band → zenith in five flat steps (P4), wider near the horizon.
    float q = floor(pow(clamp(h, 0.0, 1.0), 0.55) * 5.0) / 4.0;
    vec3 sky = mix(band, zenith, clamp(q, 0.0, 1.0));
    // Past the horizon (beyond the planet's limb) the band falls off to the zenith colour.
    if (h < 0.0) sky = mix(band, zenith, clamp(-h * 3.0, 0.0, 1.0));
    // Clouds on a sky plane above the station, two octaves, two flat tones.
    vec3 e1 = normalize(cross(up, abs(up.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 e2 = cross(up, e1);
    vec2 uv = vec2(dot(d, e1), dot(d, e2)) / (max(h, 0.0) + 0.25);
    float n = 0.65 * vnoise(uv * 1.6 + wind * time) + 0.35 * vnoise(uv * 3.3 - wind.yx * time * 1.6);
    float fade = smoothstep(0.02, 0.15, h) * (1.0 - smoothstep(0.6, 0.95, h));
    float aa = fwidth(n);
    float c1 = smoothstep(0.56 - aa, 0.56 + aa, n) * fade;
    float c2 = smoothstep(0.67 - aa, 0.67 + aa, n) * fade;
    sky = mix(sky, cloud * 0.8, c1);
    sky = mix(sky, cloud, c2);
    // Night: the gradient sinks, the band keeps a faint glow (the lit limb behind the planet).
    sky *= mix(vec3(0.14, 0.15, 0.2) + 0.1 * (1.0 - clamp(h * 4.0, 0.0, 1.0)), vec3(1.0), day);
    gl_FragColor = vec4(sky, 1.0);
    #include <colorspace_fragment>
  }`

export class PaintedSky {
  readonly mesh: Mesh
  readonly material: ShaderMaterial
  private from: SkyColors = skyForMood('street')
  private to: SkyColors = skyForMood('street')
  private t = 1
  private readonly a = new Color()
  private readonly b = new Color()

  constructor(opts: { atmosphere?: boolean } = {}) {
    this.material = new ShaderMaterial({
      uniforms: {
        zenith: { value: new Color() },
        band: { value: new Color() },
        cloud: { value: new Color() },
        up: { value: new Vector3(0, 1, 0) },
        day: { value: 1 },
        time: { value: 0 },
        wind: { value: new Vector2(...SKY_WIND) },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: BackSide,
      depthTest: false,
      depthWrite: false,
    })
    this.mesh = new Mesh(new SphereGeometry(DOME_R, 48, 24), this.material)
    this.mesh.name = 'sky:painted'
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -1000
    this.mesh.visible = opts.atmosphere === true // vacuum: no sky dome, no clouds
    this.apply()
  }

  /** Blend to the mood's sky over `SKY_BLEND_S`. */
  set(id: MoodId): void {
    this.from = this.current()
    this.to = skyForMood(id)
    this.t = 0
  }

  /** The colours on screen now (hex). */
  current(): SkyColors {
    const s = this.t * this.t * (3 - 2 * this.t)
    const mixHex = (x: number, y: number) => this.a.setHex(x).lerp(this.b.setHex(y), s).getHex()
    return this.t >= 1 ? this.to : { zenith: mixHex(this.from.zenith, this.to.zenith), band: mixHex(this.from.band, this.to.band), cloud: mixHex(this.from.cloud, this.to.cloud) }
  }

  /** Once per frame: `up` = away from the planet's centre, `day` from `dayShare`, both in the backdrop's frame. */
  update(dt: number, up: Vector3, day: number): void {
    const u = this.material.uniforms
    u.time.value += dt
    u.up.value.copy(up)
    u.day.value = day
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / SKY_BLEND_S)
      this.apply()
    }
  }

  private apply(): void {
    const c = this.current()
    const u = this.material.uniforms
    ;(u.zenith.value as Color).setHex(c.zenith)
    ;(u.band.value as Color).setHex(c.band)
    ;(u.cloud.value as Color).setHex(c.cloud)
  }

  dispose(): void {
    this.mesh.geometry.dispose()
    this.material.dispose()
  }
}
