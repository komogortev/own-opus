/**
 * The surface as a world part (UNIVERSE-RUNTIME S4): planet-a's ground, its Rapier world, his body and the balls are built
 * once per session and profile grade and kept while he is elsewhere, so coming back finds them as he left them. The
 * layer reads the world's clock, and its sun points at the star through the same frame tree the system layer draws.
 *
 * Its own module so the layer (and Rapier's ~2 MB inlined wasm) loads on the first visit, not with the shell.
 */
import type { Texture } from 'three'
import type { LayerState } from '@/layers/contract'
import type { SurfaceBody, SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import { WorkerTileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { UniverseFrames, starDirectionInBody } from '@/universe/station'
import type { WorldRuntime } from './WorldRuntime'

/** The surface's part key. */
export const SURFACE_PART = 'surface'

export interface SurfacePart {
  layer: SurfaceLayer
  service: WorkerTileBuildService
  /** Where he was when he last left (`layer.exit()`); none before his first visit. */
  resume?: LayerState
}

/** The surface of the profile's first planet; `body` is the scene's figure (a world part may not import actors). */
export function surfacePart(world: WorldRuntime, body?: (gradient: Texture, footOffset: number) => SurfaceBody): Promise<SurfacePart> {
  return world.part(
    SURFACE_PART,
    async (): Promise<SurfacePart> => {
      const [{ SurfaceLayer }, profile] = await Promise.all([import('@/layers/surface/SurfaceLayer'), world.profile()])
      const spec = profile.planets[0]!
      const frames = new UniverseFrames(profile.planets)
      const service = new WorkerTileBuildService(2)
      try {
        const layer = await SurfaceLayer.create({ service, spec, body, clock: world.clock, sun: (t, out) => starDirectionInBody(frames, spec, t, out) })
        return { layer, service }
      } catch (e) {
        service.dispose()
        throw e
      }
    },
    ({ layer, service }) => (layer.dispose(), service.dispose()),
    world.profileStamp(),
  )
}
