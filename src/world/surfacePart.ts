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
import { UniverseFrames, starDirectionInBody, systemBodies } from '@/universe/station'
import type { WorldRuntime } from './WorldRuntime'

/** The surface's part key. */
export const SURFACE_PART = 'surface'

export interface SurfacePart {
  layer: SurfaceLayer
  service: WorkerTileBuildService
  /** Where he was when he last left (`layer.exit()`); none before his first visit. */
  resume?: LayerState
}

/**
 * A body's surface part key, by its index in `systemBodies` (the planets, then their moons): the first planet's is
 * `SURFACE_PART` (the surface scene's), the others' carry the index.
 */
export const surfacePartKey = (planetIndex: number): string => (planetIndex === 0 ? SURFACE_PART : `${SURFACE_PART}:${planetIndex}`)

/**
 * The surface of body `planetIndex` in `systemBodies` (the first planet by default: the surface scene's); `body` is the
 * scene's figure (a world part may not import actors). PLAN S4 H4.6: each planet's is its own part, built once per
 * session and profile grade (the helm builds the next planet's when the Tern enters its SOI) and kept for the flight
 * back. H4.6b: a moon's too, by its index after the planets.
 */
export function surfacePart(world: WorldRuntime, body?: (gradient: Texture, footOffset: number) => SurfaceBody, planetIndex = 0): Promise<SurfacePart> {
  return world.part(
    surfacePartKey(planetIndex),
    async (): Promise<SurfacePart> => {
      const [{ SurfaceLayer }, profile] = await Promise.all([import('@/layers/surface/SurfaceLayer'), world.profile()])
      const spec = systemBodies(profile.planets)[planetIndex]
      if (!spec) throw new Error(`no body ${planetIndex} in the profile`)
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
