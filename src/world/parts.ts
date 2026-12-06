/**
 * The world's shared parts (docs/architecture/UNIVERSE-RUNTIME.md): built once per session and profile grade, borrowed
 * by every view. The system layer is the universe as seen from space AND through the station's windows (S3).
 */
import { SystemLayer } from '@/layers/system/SystemLayer'
import { WorkerBuildService } from '@/prefabs/planet/buildService'
import type { WorldRuntime } from './WorldRuntime'

/** The system layer's part key. */
export const SYSTEM_PART = 'system'

/** The system layer: the orbit view flies in it, the station's windows look out on it (and later the ship); on the world's clock. */
export async function systemPart(world: WorldRuntime): Promise<SystemLayer> {
  return (await systemWithService(world)).layer
}

/** The system part with the worker service that builds its planets' detail (the Playbox HUD reads its timings). */
export function systemWithService(world: WorldRuntime): Promise<{ layer: SystemLayer; service: WorkerBuildService }> {
  const stamp = world.profileStamp()
  return world.part(
    SYSTEM_PART,
    async () => {
      const profile = await world.profile()
      const service = new WorkerBuildService()
      const layer = new SystemLayer({ buildService: service, star: profile.star, planets: profile.planets, station: profile.station, clock: world.clock })
      return { layer, service }
    },
    ({ layer, service }) => (layer.dispose(), service.dispose()),
    stamp,
  )
}
