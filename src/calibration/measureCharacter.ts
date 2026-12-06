/**
 * Character + on-foot camera measurements. Scripted inputs only; every number comes from stepping
 * the real classes (SphereWalker on Rapier, SurfaceLayer's chase camera).
 */
import { Vector3 } from 'three'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import { DT, makeWalkerRig, type WalkerOverrides } from './adapters/walkerAdapter'
import type { Measurement } from './harness'
import { FEEL } from '@/universe/feel'

export interface CharacterOptions {
  walker?: WalkerOverrides
  /** Shift multiplier; default = `FEEL.runBoost` (SurfaceModule.runBoost starts from it). */
  runBoost?: number
}

const steady = (speeds: number[]) => speeds.reduce((a, b) => a + b, 0) / Math.max(1, speeds.length)

export async function measureLocomotion(o: CharacterOptions = {}): Promise<Measurement[]> {
  const out: Measurement[] = []
  const rig = await makeWalkerRig([], o.walker)
  const prof = rig.walker.profile
  out.push({ id: 'char.height', value: 2 * (prof.capsuleHalfHeight + prof.capsuleRadius) })

  // Jog: from rest, forward held 3 s.
  const speeds: number[] = []
  for (let i = 0; i < 180; i++) {
    rig.step({ forward: 1 })
    speeds.push(rig.speed())
  }
  const vJog = steady(speeds.slice(-60))
  out.push({ id: 'char.run', value: vJog })
  const iAcc = speeds.findIndex((v) => v >= 0.9 * vJog)
  out.push({ id: 'char.accel', value: (iAcc + 1) * DT, note: iAcc === 0 ? 'full speed in one step: no acceleration model' : undefined })

  // Stop: not measured since 2026-12-05 (char.stop retired): his body stops in one step on release.

  // Sprint.
  const boost = o.runBoost ?? FEEL.runBoost
  {
    const sp: number[] = []
    for (let i = 0; i < 120; i++) {
      rig.step({ forward: 1, boost })
      sp.push(rig.speed())
    }
    out.push({ id: 'char.sprint', value: steady(sp.slice(-60)), note: `Shift ×${boost}` })
  }

  // Jump, standing still.
  for (let i = 0; i < 60; i++) rig.step({})
  const base = rig.altitude()
  rig.step({ jump: true })
  const alts: number[] = [rig.altitude()]
  let landed = -1
  for (let i = 0; i < 240; i++) {
    rig.step({})
    alts.push(rig.altitude())
    if (rig.walker.grounded && i > 2) {
      landed = i + 2 // steps including the jump step
      break
    }
  }
  const apex = Math.max(...alts)
  out.push({ id: 'char.jumpH', value: apex - base })
  out.push({ id: 'char.air', value: landed < 0 ? null : landed * DT })
  // g from the second difference of altitude over the free-flight middle of the arc.
  const g: number[] = []
  for (let i = 2; i < alts.length - 3; i++) g.push(-(alts[i + 1] - 2 * alts[i] + alts[i - 1]) / (DT * DT))
  out.push({ id: 'char.g', value: g.length ? steady(g) : null })
  rig.dispose()

  out.push(await measureSlope(o.walker))
  out.push(await measureStep(o.walker))
  return out
}

/** Steepest ramp angle (2.5° scan) the body walks 3 m into, with every gentler angle also passing. */
export async function measureSlope(w?: WalkerOverrides): Promise<Measurement> {
  let best: number | null = null
  for (let deg = 20; deg <= 75; deg += 2.5) {
    if (!(await climbsRamp(deg, w))) break
    best = deg
  }
  return { id: 'char.slope', value: best, note: best === null ? 'could not climb 20°' : undefined }
}

export async function climbsRamp(deg: number, w?: WalkerOverrides): Promise<boolean> {
  const start = 1
  const rig = await makeWalkerRig([{ kind: 'ramp', deg, startAhead: start }], w)
  const x0 = rig.walker.position.x
  for (let i = 0; i < 300; i++) rig.step({ forward: 1 })
  const p = rig.walker.position
  const into = p.x - x0 - start
  const rise = p.y - rig.desc.radius - rig.walker.footOffset
  rig.dispose()
  return into >= 3 && rise >= 0.8 * 3 * Math.tan((deg * Math.PI) / 180)
}

/** Highest step (5 cm scan) the body walks onto, with every lower step also passing. */
export async function measureStep(w?: WalkerOverrides): Promise<Measurement> {
  let best: number | null = null
  for (let h = 0.05; h <= 0.8 + 1e-9; h += 0.05) {
    if (!(await climbsStep(h, w))) break
    best = Math.round(h * 100) / 100
  }
  return { id: 'char.step', value: best, note: best === null ? 'could not climb 5 cm' : undefined }
}

export async function climbsStep(h: number, w?: WalkerOverrides): Promise<boolean> {
  const start = 1
  const rig = await makeWalkerRig([{ kind: 'step', height: h, startAhead: start }], w)
  for (let i = 0; i < 120; i++) rig.step({ forward: 1 })
  const ok = rig.walker.position.x > start + 0.6 && rig.altitude() >= h - 0.05
  rig.dispose()
  return ok
}

/**
 * Chase camera on foot: SurfaceLayer (the S3b test planet; the camera rig does not depend on the
 * radius) stepped and framed headless. The look-at point is measured, not read: the closest point
 * of the camera's view ray to the body's up axis.
 */
export async function measureSurfaceCamera(): Promise<Measurement[]> {
  const service = new ManualTileBuildService()
  const layer = await SurfaceLayer.create({ service })
  layer.enter({ simTime: 0, camera: { position: [0.3, 0.9, 0.2], quaternion: [0, 0, 0, 1] } })
  for (let i = 0; i < 40 && service.pending > 0; i++) {
    await service.flush()
    layer.terrain.update(layer.walker.position)
  }
  for (let i = 0; i < 60; i++) layer.tick(DT)
  for (let i = 0; i < 120; i++) layer.frame(DT)
  const w = layer.walker
  const cam = layer.camera
  const o = cam.position.clone()
  const d = new Vector3(0, 0, -1).applyQuaternion(cam.quaternion)
  const up = w.up.clone()
  const feet = w.position.clone().addScaledVector(up, -w.footOffset)
  // Closest points between ray o + s·d and line feet + t·up.
  const r = o.clone().sub(feet)
  const b = d.dot(up)
  const den = 1 - b * b
  const t = (up.dot(r) - b * d.dot(r)) / den
  const look = feet.clone().addScaledVector(up, t)
  const res: Measurement[] = [
    { id: 'char.eye', value: t, note: 'look-at point of the chase camera' },
    { id: 'cam.dist', value: o.distanceTo(look) },
    { id: 'cam.fov', value: cam.fov },
  ]
  res.push({ id: 'cam.look', value: FEEL.lookRadPerPx, note: 'config read (SurfaceModule.lookPerPx default), not driven' })
  layer.dispose()
  return res
}
