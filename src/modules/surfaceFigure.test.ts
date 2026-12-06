/**
 * R3 fix 7: the surface scene drew its own orange capsule for him (STATE Broken: "surface scene draws its own orange
 * pill") while the station draws the subject's generated figure. The scene hands the layer `subjectFigure` (a layer may
 * not import actors, `architecture/importDirection.test.ts`), as `SurfaceModule` does. Headless on the S3b fixture planet.
 */
import { describe, expect, it } from 'vitest'
import type { InstancedMesh, Mesh, MeshToonMaterial, Object3D } from 'three'
import { ManualTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { bodyParts, subjectFigure } from '@/characters/figure'
import { lookOf } from '@/characters/generate'
import { NAMED_CAST } from '@/characters/cast'
import { SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import { WALK_ROUND_PLANET, WALK_ROUND_SEED, WALK_ROUND_TREE } from '@/layers/surface/testPlanet'

const meshes = (root: Object3D): Mesh[] => {
  const out: Mesh[] = []
  root.traverse((o) => void ((o as Mesh).isMesh && out.push(o as Mesh)))
  return out
}

describe('the surface draws him as the subject (R3 fix 7)', () => {
  it('no orange capsule; a figure with the subject look follows the walker', async () => {
    const layer = await SurfaceLayer.create({ service: new ManualTileBuildService(), seed: WALK_ROUND_SEED, params: WALK_ROUND_PLANET, tree: WALK_ROUND_TREE, haze: false, body: subjectFigure })
    layer.enter({ simTime: 0, camera: { position: [0.3, 0.9, 0.2], quaternion: [0, 0, 0, 1] } })
    const orange = meshes(layer.scene).filter((m) => (m.material as MeshToonMaterial).color?.getHex() === 0xf97316)
    expect(orange).toHaveLength(0)
    const player = layer.scene.getObjectByName('player')
    expect(player).toBeDefined()
    // figures v2: one instanced mesh per part kind; the instances add up to the subject's part list
    const instances = meshes(player!).reduce((n, m) => n + ((m as InstancedMesh).isInstancedMesh ? (m as InstancedMesh).count : 1), 0)
    expect(instances).toBe(bodyParts(lookOf(NAMED_CAST.subject)).length)
    layer.frame(1 / 60)
    expect(player!.position.distanceTo(layer.walker.position)).toBeLessThan(1e-6)
    layer.dispose()
  })
})
