/**
 * PLAN S4 H4.4 (`docs/plans/s4-handover.md`): the ground under a landing vessel, as colliders her hull can sweep.
 *
 * The drawn terrain builds colliders only for its finest leaves within `colliderRadius` (24 m) of its focus: they must
 * lie inside the unmorphed range, or the walker would stand on a surface he cannot see. A hull hundreds of metres
 * long needs ground across its whole footprint, so this keeps its own set: the tiles `levelsUp` levels above the
 * finest (pseudo-real and toy: ≈ 50 m tiles, a 3 m grid) whose bounds lie within `radiusM` of the ground point under
 * her, built through the terrain's own service (the heights the tiles show) and held in `VESSEL_GROUND_GROUPS`,
 * which the walker never queries.
 */
import type { TileId } from '@/prefabs/planet/tiles/tileGeometry'
import { tileKey } from '@/prefabs/planet/tiles/tileGeometry'
import { BuildCancelled } from '@/prefabs/planet/buildService'
import type { SurfacePhysics } from './SurfacePhysics'
import type { SurfaceTerrain } from './SurfaceTerrain'

/** Levels above the finest for her ground [proposal]: a 4× coarser grid (0.78 → 3.1 m spacing). */
export const VESSEL_LEVELS_UP = 2

export class VesselGround {
  readonly level: number
  private readonly pending = new Set<string>()
  private wanted: string[] = []
  private disposed = false

  constructor(
    private readonly terrain: SurfaceTerrain,
    private readonly physics: SurfacePhysics,
    readonly radiusM: number,
    levelsUp = VESSEL_LEVELS_UP,
  ) {
    this.level = Math.max(0, terrain.tree.maxLevel - levelsUp)
  }

  /** The tiles wanted around `ground` (a planet-body point on the ground) are all colliders. */
  get settled(): boolean {
    return this.wanted.length > 0 && this.wanted.every((k) => this.physics.vesselTileKeys().includes(k))
  }

  /** Keeps the tiles within `radiusM` of `ground` (planet-body metres): requests the missing, drops the far. */
  update(ground: { x: number; y: number; z: number }): void {
    if (this.disposed) return
    const tree = this.terrain.tree
    const tiles: TileId[] = []
    const walk = (t: TileId): void => {
      if (tree.boundsDistance(t, ground) > this.radiusM) return
      if (t.level === this.level) return void tiles.push(t)
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) walk({ face: t.face, level: t.level + 1, ix: t.ix * 2 + dx, iy: t.iy * 2 + dy })
    }
    for (let face = 0; face < 6; face++) walk({ face, level: 0, ix: 0, iy: 0 })
    const want = new Set(tiles.map(tileKey))
    this.wanted = [...want]
    let changed = false
    for (const k of this.physics.vesselTileKeys()) if (!want.has(k)) (this.physics.removeVesselTile(k), (changed = true))
    if (changed) this.physics.refreshQueries()
    for (const t of tiles) {
      const key = tileKey(t)
      if (this.pending.has(key) || this.physics.vesselTileKeys().includes(key)) continue
      this.pending.add(key)
      this.terrain.buildTile(t).then(
        (b) => {
          this.pending.delete(key)
          if (this.disposed || !this.wanted.includes(key)) return
          this.physics.addVesselTile(b)
          this.physics.refreshQueries()
        },
        (err) => {
          this.pending.delete(key)
          if (!(err instanceof BuildCancelled)) console.error('[vessel ground] tile build failed', key, err)
        },
      )
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const k of this.physics.vesselTileKeys()) this.physics.removeVesselTile(k)
  }
}
