/**
 * Episode mood (ART-PROFILE P2 temperature/saturation, P3 haze, P6 the lit figure against a lighter band; owner
 * 2026-12-03: mood follows the episode). The station's interior lights are shared by every place, so a mood is a set
 * of values for them, eased over seconds: the hemisphere (sky/ground colour, intensity), the ambient, the sun's
 * intensity and colour, one spotlight, and linear haze.
 *
 * The Concert (scene pass 2026-12-03, owner pick L-A): house lights down with one light on him, then the verdict's light
 * (confirm: the house warms back up; defy: the hall stays cold, the light on him fades). The Zoo (scene pass
 * 2026-12-04, owner pick L-A): the exhibit, the inside of the glass lit cool and even from above while the hall
 * outside dims and warms a step. `street` is whatever the station had before (captured at construction), so other
 * episodes look as they did. The one spotlight is re-aimed per episode family (`concert.*`, `zoo.*`, `reception.*`, `opening.*`) when a mood of
 * that family is set; `street` keeps the last aim, so a light fades out where it was.
 *
 * Cost: no draw calls. The spotlight is always in the scene (intensity 0 outside the Concert) and the fog always set
 * (pushed out to 1e6 m), so a mood change never changes a shader's light count or fog define: nothing recompiles.
 */
import { Color, Fog, SpotLight, type AmbientLight, type DirectionalLight, type HemisphereLight, type Scene } from 'three'
import { paint } from './palette'

export type MoodId = 'street' | 'concert.house' | 'concert.confirm' | 'concert.defy' | 'zoo.exhibit' | 'reception.evening' | 'opening.wake' | 'opening.lab'

export interface MoodValues {
  sky: number
  ground: number
  hemi: number
  ambient: number
  sun: number
  sunColor: number
  /** Spotlight intensity (no decay: 0 = off). */
  spot: number
  spotColor: number
  /** Fog near / far, m. */
  fogNear: number
  fogFar: number
  /** Haze colour. */
  haze: number
}

const CONCERT_LIGHT = { spotColor: paint('concert.mood.spot'), haze: paint('concert.mood.haze') }

/** Fog distances that draw no fog. */
export const NO_FOG = { near: 1e6, far: 2e6 } as const

/** The confirm mood's sun (and so the key light's share), re-tuned after the T2 key light (R3 fix 6). */
export const CONFIRM_SUN = 0.5

/** The Concert's moods over the station's own values `[proposal]`: tuned by eye in the pane. */
export function moodValues(id: MoodId, street: MoodValues): MoodValues {
  switch (id) {
    case 'street':
      return street
    case 'concert.house':
      return { ...CONCERT_LIGHT, sky: paint('concert.mood.houseSky'), ground: paint('concert.mood.houseGround'), hemi: 0.45, ambient: 0.08, sun: 0.25, sunColor: paint('concert.mood.sun'), spot: 5, fogNear: 14, fogFar: 62 }
    case 'concert.confirm':
      // R3 fix 6: sun 0.9 → 0.5. Tuned before the T2 key light, which follows the sun (`stationShadow.ts` tie): the frame
      // from the stage measured 68.8 mean luma with the key against 61.3 without it; at 0.5 it reads 61.5
      // (`episodeMood.confirm.test.ts` holds the table).
      // Polish pass P4 (2026-12-04): a golden evening, so it cannot be mistaken for the Zoo's (cool white spot, grey haze,
      // far): amber spot, sun and haze, the haze closer, the fill lower. From the stage start, looking over the house, with
      // the episode grade on: mean luma 72.5 → 64.1 (`docs/polish/confirm-{before,after}.jpg`). The sun stays (fix 6).
      return { sky: paint('concert.mood.goldSky'), ground: paint('concert.mood.goldGround'), hemi: 0.75, ambient: 0.14, sun: CONFIRM_SUN, sunColor: paint('concert.mood.goldSun'), spot: 3.5, spotColor: paint('concert.mood.goldSpot'), fogNear: 16, fogFar: 70, haze: paint('concert.mood.goldHaze') }
    case 'concert.defy':
      return { ...CONCERT_LIGHT, sky: paint('concert.mood.coldSky'), ground: paint('concert.mood.houseGround'), hemi: 0.4, ambient: 0.06, sun: 0.2, sunColor: paint('concert.mood.sun'), spot: 1.2, fogNear: 10, fogFar: 50 }
    case 'zoo.exhibit':
      // The sun stays at 0.95: the key light follows it (T2), and his shadow on the lit floor has to hold.
      return { sky: paint('zoo.mood.sky'), ground: paint('zoo.mood.ground'), hemi: 0.42, ambient: 0.08, sun: 0.95, sunColor: paint('zoo.mood.sun'), spot: 3.2, spotColor: paint('zoo.mood.spot'), fogNear: 24, fogFar: 95, haze: paint('zoo.mood.haze') }
    case 'reception.evening':
      // The evening in his honour (Reception pass L-A, 2026-12-04): the hall lower and warm, the light on the buffet and
      // the aisle, a light haze so the room ends sooner than the concourse. The sun stays high enough for the key light (T2).
      return { sky: paint('reception.mood.sky'), ground: paint('reception.mood.ground'), hemi: 0.5, ambient: 0.1, sun: 0.75, sunColor: paint('reception.mood.sun'), spot: 2.6, spotColor: paint('reception.mood.spot'), fogNear: 18, fogFar: 75, haze: paint('reception.mood.haze') }
    case 'opening.wake':
      // Eyes opening (Opening pass L-A, 2026-12-04): the station dim and cool, one white light straight down on the bed,
      // close haze so the station behind the lab's glass is gone and the lab is the whole world.
      return { ...OPENING_LIGHT, hemi: 0.3, ambient: 0.05, sun: 0.35, spot: 3.2, fogNear: 4, fogFar: 16 }
    case 'opening.lab':
      // After his first answer the room comes up; the haze still closes the lab until it lets him go (back to `street`).
      return { ...OPENING_LIGHT, hemi: 0.6, ambient: 0.12, sun: 0.7, spot: 1.8, fogNear: 7, fogFar: 26 }
  }
}

const OPENING_LIGHT = {
  sky: paint('opening.mood.sky'),
  ground: paint('opening.mood.ground'),
  sunColor: paint('opening.mood.sun'),
  spotColor: paint('opening.mood.spot'),
  haze: paint('opening.mood.haze'),
}

const ca = new Color()
const cb = new Color()
const mixColor = (a: number, b: number, t: number) => ca.set(a).lerp(cb.set(b), t).getHex()
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Values between two moods at `t` ∈ [0, 1]. */
export function lerpMood(a: MoodValues, b: MoodValues, t: number): MoodValues {
  return {
    sky: mixColor(a.sky, b.sky, t),
    ground: mixColor(a.ground, b.ground, t),
    hemi: mix(a.hemi, b.hemi, t),
    ambient: mix(a.ambient, b.ambient, t),
    sun: mix(a.sun, b.sun, t),
    sunColor: mixColor(a.sunColor, b.sunColor, t),
    spot: mix(a.spot, b.spot, t),
    // A light that is off has no colour to ease from: it takes the colour it is easing to.
    spotColor: a.spot <= 0 ? b.spotColor : b.spot <= 0 ? a.spotColor : mixColor(a.spotColor, b.spotColor, t),
    // Haze eases in log space: 1e6 m to 60 m in a straight line would sit at "none" until the last instant.
    fogNear: Math.exp(mix(Math.log(a.fogNear), Math.log(b.fogNear), t)),
    fogFar: Math.exp(mix(Math.log(a.fogFar), Math.log(b.fogFar), t)),
    // Haze that draws nothing (street) has no colour either.
    // (A tolerance: a fade interrupted mid-way is eased in log space and can sit a hair under NO_FOG.near.)
    haze: a.fogNear >= NO_FOG.near * 0.999 ? b.haze : b.fogNear >= NO_FOG.near * 0.999 ? a.haze : mixColor(a.haze, b.haze, t),
  }
}

export interface MoodLights {
  hemi: HemisphereLight
  ambient: AmbientLight
  sun: DirectionalLight
}

/** Where the one spotlight hangs and what it lights (station-local), with its cone. */
export interface SpotRig {
  at: readonly [number, number, number]
  target: readonly [number, number, number]
  /** Half-angle, rad. */
  angle: number
  penumbra: number
}

export class MoodRig {
  readonly spot: SpotLight
  readonly fog: Fog
  /** The mood eased toward. */
  id: MoodId = 'street'
  /** Called on every `set` (the episode music follows the mood: `station/music.ts`). */
  onSet?: (id: MoodId, rampS: number) => void
  private readonly street: MoodValues
  private from: MoodValues
  private to: MoodValues
  private t = 1
  private dur = 0

  /** Where the spot is aimed per mood family (`concert`, `zoo`); the first is the initial aim. */
  private readonly rigs: Readonly<Record<string, SpotRig>>

  constructor(
    private readonly scene: Scene,
    private readonly lights: MoodLights,
    rigs: SpotRig | Readonly<Record<string, SpotRig>>,
  ) {
    this.rigs = 'at' in rigs ? { concert: rigs as SpotRig } : (rigs as Readonly<Record<string, SpotRig>>)
    const rig = Object.values(this.rigs)[0]
    this.street = {
      sky: lights.hemi.color.getHex(),
      ground: lights.hemi.groundColor.getHex(),
      hemi: lights.hemi.intensity,
      ambient: lights.ambient.intensity,
      sun: lights.sun.intensity,
      sunColor: lights.sun.color.getHex(),
      spot: 0,
      spotColor: paint('concert.mood.spot'),
      fogNear: NO_FOG.near,
      fogFar: NO_FOG.far,
      haze: paint('concert.mood.haze'),
    }
    this.from = this.to = this.street
    this.spot = new SpotLight(paint('concert.mood.spot'), 0, 0, rig.angle, rig.penumbra, 0)
    this.spot.name = 'mood:spot'
    this.spot.castShadow = false
    this.aim(rig)
    this.fog = new Fog(paint('concert.mood.haze'), NO_FOG.near, NO_FOG.far)
    scene.fog = this.fog
    scene.add(this.spot, this.spot.target)
    this.apply(this.street)
  }

  /** Hang the spot at `rig` (an angle or penumbra change recompiles nothing: the light count stays). */
  aim(rig: SpotRig): void {
    this.spot.position.set(...rig.at)
    this.spot.target.position.set(...rig.target)
    this.spot.target.updateMatrixWorld()
    this.spot.angle = rig.angle
    this.spot.penumbra = rig.penumbra
  }

  /** Ease to `id` over `rampS` s (0 = at once). A mood of a family with a rig re-aims the spot first. */
  set(id: MoodId, rampS = 2): void {
    const rig = this.rigs[id.split('.')[0]]
    if (rig && id !== 'street') this.aim(rig)
    this.from = this.current()
    this.to = moodValues(id, this.street)
    this.id = id
    this.t = rampS > 0 ? 0 : 1
    this.dur = rampS
    if (rampS <= 0) this.apply(this.to)
    this.onSet?.(id, rampS)
  }

  /** The values on screen now. */
  current(): MoodValues {
    return this.t >= 1 ? this.to : lerpMood(this.from, this.to, smooth(this.t))
  }

  /** Once per rendered frame. */
  update(dt: number): void {
    if (this.t >= 1) return
    this.t = Math.min(1, this.t + dt / this.dur)
    this.apply(this.current())
  }

  private apply(v: MoodValues): void {
    const { hemi, ambient, sun } = this.lights
    hemi.color.set(v.sky)
    hemi.groundColor.set(v.ground)
    hemi.intensity = v.hemi
    ambient.intensity = v.ambient
    sun.intensity = v.sun
    sun.color.set(v.sunColor)
    this.spot.intensity = v.spot
    this.spot.color.set(v.spotColor)
    this.fog.color.set(v.haze)
    this.fog.near = v.fogNear
    this.fog.far = v.fogFar
  }

  dispose(): void {
    this.scene.remove(this.spot, this.spot.target)
    this.spot.dispose()
    if (this.scene.fog === this.fog) this.scene.fog = null
  }
}

const smooth = (t: number) => t * t * (3 - 2 * t)
