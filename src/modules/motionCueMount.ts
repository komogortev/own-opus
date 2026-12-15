/**
 * The motion cue (`motionCue.ts`, readouts R2) at the Tern's helm in the station scene: her velocity relative to what
 * she steers by (`BenchPilot.motionInCraft`), her gauge's share, air within the ground's reach of a body that has it.
 * Off the helm (on foot, ashore) it draws nothing.
 */
import { Vector3, type PerspectiveCamera } from 'three'
import type { BenchPilot } from '@/forge/pilot'
import type { StationLayer } from '@/station/StationLayer'
import { MotionCue, type CueInput } from './motionCue'

/** Bodies with no air [proposal]: the Moon (H4.6b). The world has no atmosphere data yet. */
const AIRLESS = new Set(['moon'])

const _v = new Vector3()
const _up = new Vector3()
const _o = new Vector3()
const _f = new Vector3()

/** The cue's input from her pilot, or a stopped input with none. */
export function cueInput(p: BenchPilot | undefined, eye: Vector3, forward: Vector3 | null = null): CueInput {
  if (!p) return { eye, vRel: null, share: 0, air: false, up: null, floor: Infinity, forward }
  const vRel = p.motionInCraft(_v)
  const id = p.ship.frame?.id
  const air = p.steeredBy === 'ground' && !!id && !AIRLESS.has(id)
  const up = p.upInCraft(_up)
  // her height is from her keel; the eye (the chase camera) sits above or below her by its offset along the vertical.
  // A flat cut at the ground under her: a hill rising inside the field's box is not seen [known limit].
  const floor = up && p.ship.ground ? p.ship.altitude + _o.copy(eye).sub(p.craft.position).dot(up) : Infinity
  return { eye, vRel, share: p.gaugeFill(), air, up, floor, forward }
}

/** Mount the cue in the outside pass; returns the dispose. */
export function mountMotionCue(layer: StationLayer, pilot: () => BenchPilot | undefined): () => void {
  const cue = new MotionCue()
  layer.outside.scene.add(cue.object)
  const f = (dt: number, eye: PerspectiveCamera) => cue.update(dt, cueInput(pilot(), eye.position, eye.getWorldDirection(_f)))
  layer.beforeOutside.add(f)
  return () => {
    layer.beforeOutside.delete(f)
    cue.dispose()
  }
}
