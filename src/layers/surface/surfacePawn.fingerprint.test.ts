/**
 * PLAN S4 H4.5 / camera C5 (`docs/specs/camera-control.md` §10 C5): the surface scene's chase moves into a `SurfacePawn`
 * (a `Slottable`, so the station's rig can hold it when he steps out of the Tern). Its exit check: the surface camera's
 * pose over a scripted walk has 0 differences against `main`.
 *
 * `MAIN_FINGERPRINT` was recorded on `main` `9b610bd` (the inline chase in `SurfaceLayer.syncVisuals`), before the move.
 * The fingerprint is every frame's camera position and quaternion at full double precision, hashed (FNV-1a over the
 * float64 bytes): one bit off anywhere changes it. KNOWN POSITIVE: the same walk with the pitch moved by 1e-12 rad
 * gives another fingerprint.
 */
import { describe, expect, it } from 'vitest'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { SurfaceLayer } from './SurfaceLayer'
import { WALK_ROUND_PLANET, WALK_ROUND_SEED, WALK_ROUND_TREE } from './testPlanet'

const DT = 1 / 60

/** Recorded on `main` `9b610bd`, before the chase moved into `SurfacePawn`. */
const MAIN_FINGERPRINT = '6ad8714c'

async function walkFingerprint(pitchNudge = 0): Promise<{ hash: string; frames: number }> {
  const service = new ManualTileBuildService()
  const layer = await SurfaceLayer.create({ service, seed: WALK_ROUND_SEED, params: WALK_ROUND_PLANET, tree: WALK_ROUND_TREE, haze: false })
  layer.enter({ simTime: 0, camera: { position: [0.3, 0.9, 0.2], quaternion: [0, 0, 0, 1] } })
  for (let i = 0; i < 40 && service.pending > 0; i++) {
    await service.flush()
    layer.terrain.update(layer.walker.position)
  }
  const buf = new Float64Array(7)
  const bytes = new Uint8Array(buf.buffer)
  let h = 0x811c9dc5
  let frames = 0
  // the scripted walk: forward, a run, turns and pitch changes as a drag would make them, and a stop
  for (let i = 0; i < 900; i++) {
    layer.input.forward = i < 780 ? 1 : 0
    layer.input.right = i >= 300 && i < 360 ? 1 : 0
    if (i % 120 === 60) layer.walker.turn(0.35)
    if (i % 200 === 100) layer.cameraPitch = Math.max(-0.2, Math.min(1.4, layer.cameraPitch + (i % 400 === 100 ? 0.2 : -0.3)))
    if (i === 0) layer.cameraPitch += pitchNudge
    layer.tick(DT)
    if (service.pending > 0) await service.flush()
    layer.frame(DT * (1 + (i % 3) * 0.25)) // uneven frame times: the smoothing reads them
    const c = layer.camera
    buf.set([c.position.x, c.position.y, c.position.z, c.quaternion.x, c.quaternion.y, c.quaternion.z, c.quaternion.w])
    for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0
    frames++
  }
  layer.dispose()
  return { hash: h.toString(16).padStart(8, '0'), frames }
}

describe('C5: the surface chase as a pawn, 0 differences against main', () => {
  it('the scripted walk’s camera fingerprint equals main’s', async () => {
    const r = await walkFingerprint()
    console.info(`[C5 surface fingerprint] ${r.hash} over ${r.frames} frames (main ${MAIN_FINGERPRINT})`)
    expect(r.frames).toBe(900)
    expect(r.hash).toBe(MAIN_FINGERPRINT)
  }, 120_000)

  it('KNOWN POSITIVE: the pitch 1e-12 rad off gives another fingerprint', async () => {
    const r = await walkFingerprint(1e-12)
    expect(r.hash).not.toBe(MAIN_FINGERPRINT)
  }, 120_000)
})
