/**
 * Sounds on use (owner L67, 2026-12-06): which declared cue a click hits, and the sounds themselves.
 *
 * The bench bakes the parts into one mesh per shader, so a three.js raycast cannot say which part it hit. A click is
 * therefore picked against every LOD0 part's own box (`partBox`, the walk colliders' boxes): the nearest box along the
 * ray is what the click hit, and it fires a cue only if that part is one of the cue's. A part in front (a wall, a
 * desk top) takes the click, except under x-ray (`seeThrough`), where only the cues' own parts are picked: the faded hull
 * no longer stands in front of the radio he sees through it. Boxes containing the ray's start are skipped (a hull shell round the camera), and so
 * are parts over 40 m (the mast). Headless, so its proof runs in vitest.
 *
 * E (owner L70: E is use) picks without a ray: the nearest part of a 'use' cue within reach of his eyes and in front
 * of him (within USE_CONE of his heading) — the chase camera's centre ray points past his shoulder, not at his hands.
 *
 * Sounds are WebAudio synths, no audio files (as `episodes/beep.ts`): `static` is band-passed white noise with
 * random crackle pops and a fade; `tone` a plain high sine (the owner's 'just high pitch tone'); `siren` a tone
 * rising and falling once. Each lasts the cue's seconds. One AudioContext, made on the first click (the user
 * gesture the browser wants); silent where WebAudio is missing (tests).
 */
import { Box3, Matrix4, Ray, Vector3 } from 'three'
import type { EntityDef } from '@/entities/types'
import type { Cue } from './source'
import { partBox } from './yard'

/** On foot, a click uses a part within this many metres of his eyes [proposal]. */
export const CUE_REACH = 2.5
/** E uses a part within this angle (rad) of his heading [proposal]. */
export const USE_CONE = Math.PI / 3

export interface CueHit {
  cue: Cue
  part: string
  /** The hit point (def space). */
  point: Vector3
}

const cueOf = (cues: readonly Cue[], part: string) => cues.find((c) => c.parts.some((p) => part.startsWith(p)))

/**
 * The cue a click along `ray` (def space) fires, or null: the nearest part box the ray enters, if it belongs to a cue.
 * With `eye` (walk mode) the hit must lie within the cue's reach of it; without (inspect) any distance counts.
 * `seeThrough` (x-ray on): other parts do not block.
 */
export function pickCue(def: EntityDef, cues: readonly Cue[], ray: Ray, eye?: Vector3, seeThrough = false): CueHit | null {
  if (!cues.length) return null
  let best: { t: number; part: string } | null = null
  const local = new Ray()
  const inv = new Matrix4()
  const hit = new Vector3()
  for (const p of def.parts) {
    if (Math.max(...p.size.map(Math.abs)) > 40) continue
    if (seeThrough && !cueOf(cues, p.name)) continue
    const b = partBox(p)
    inv.compose(b.center, b.quat, new Vector3(1, 1, 1)).invert()
    local.copy(ray).applyMatrix4(inv)
    const h = b.half
    const o = local.origin
    if (Math.abs(o.x) <= h.x && Math.abs(o.y) <= h.y && Math.abs(o.z) <= h.z) continue
    if (!local.intersectBox(new Box3(new Vector3(-h.x, -h.y, -h.z), h.clone()), hit)) continue
    // the local frame has no scale, so local distance is world distance
    const t = hit.distanceTo(o)
    if (!best || t < best.t) best = { t, part: p.name }
  }
  if (!best) return null
  const cue = cueOf(cues, best.part)
  if (!cue) return null
  const point = ray.at(best.t, new Vector3())
  if (eye && point.distanceTo(eye) > (cue.reach ?? CUE_REACH)) return null
  return { cue, part: best.part, point }
}

/**
 * E's pick: the nearest box centre of a 'use' cue's part within reach of `eye` and within USE_CONE of `heading`
 * (horizontal), or null.
 */
export function pickNear(def: EntityDef, cues: readonly Cue[], eye: Vector3, heading: Vector3): CueHit | null {
  const use = cues.filter((c) => c.on === 'use')
  const h = new Vector3(heading.x, 0, heading.z).normalize()
  let best: CueHit | null = null
  let bestD = Infinity
  for (const p of def.parts) {
    const cue = cueOf(use, p.name)
    if (!cue) continue
    const c = partBox(p).center
    const d = c.distanceTo(eye)
    if (d > (cue.reach ?? CUE_REACH) || d >= bestD) continue
    const flat = new Vector3(c.x - eye.x, 0, c.z - eye.z)
    if (flat.lengthSq() > 1e-6 && flat.normalize().angleTo(h) > USE_CONE) continue
    best = { cue, part: p.name, point: c }
    bestD = d
  }
  return best
}

let ctx: AudioContext | null = null

/** Play a cue's sound now. Returns whether anything played (false without WebAudio). */
export function playCue(cue: Cue): boolean {
  const AC = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext
  if (!AC) return false
  ctx ??= new AC()
  if (ctx.state === 'suspended') void ctx.resume()
  if (cue.sound === 'static') radioStatic(ctx, cue.seconds)
  else tone(ctx, cue.seconds, cue.sound === 'siren')
  return true
}

/** Radio static: band-passed noise with crackle pops, a fast attack and a fade over its last third. */
function radioStatic(ac: AudioContext, seconds: number, gain = 0.22): void {
  const n = Math.max(1, Math.floor(ac.sampleRate * seconds))
  const buf = ac.createBuffer(1, n, ac.sampleRate)
  const d = buf.getChannelData(0)
  let pop = 0
  for (let i = 0; i < n; i++) {
    if (Math.random() < 40 / ac.sampleRate) pop = 0.6 + Math.random() * 0.4 // ~40 crackles a second
    d[i] = (Math.random() * 2 - 1) * (0.35 + pop)
    pop *= 0.995
  }
  const src = ac.createBufferSource()
  src.buffer = buf
  const band = ac.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 1800
  band.Q.value = 0.7
  const g = ac.createGain()
  const t = ac.currentTime
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.02)
  g.gain.setValueAtTime(gain, t + seconds * 0.66)
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
  src.connect(band).connect(g).connect(ac.destination)
  src.start(t)
  src.stop(t + seconds)
}

/** A high sine (`tone`, 1.4 kHz), or a siren sweeping 650 Hz → 1.3 kHz → 650 Hz over its length; soft ends. */
function tone(ac: AudioContext, seconds: number, siren: boolean, gain = 0.14): void {
  const t = ac.currentTime
  const osc = ac.createOscillator()
  osc.type = siren ? 'triangle' : 'sine'
  if (siren) {
    osc.frequency.setValueAtTime(650, t)
    osc.frequency.linearRampToValueAtTime(1300, t + seconds / 2)
    osc.frequency.linearRampToValueAtTime(650, t + seconds)
  } else osc.frequency.value = 1400
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.03)
  g.gain.setValueAtTime(gain, t + seconds * 0.8)
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
  osc.connect(g).connect(ac.destination)
  osc.start(t)
  osc.stop(t + seconds)
}
