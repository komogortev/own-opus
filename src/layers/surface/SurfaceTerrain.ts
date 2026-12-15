/**
 * The surface's terrain: quadtree selection around the focus → tile builds through a
 * `TileBuildService` (a worker in the browser) → three meshes with geomorph → trimesh colliders for
 * the drawn tiles near the focus.
 *
 * Per `update(focus)` (once per frame): select, request missing builds (nearest/coarsest first, at
 * most `maxInFlight` at a time), show exactly the selected leaves, sync colliders, evict unused tiles
 * beyond an LRU reserve. Builds land asynchronously; a tile splits only when its 4 children are ready.
 */
import { BufferAttribute, BufferGeometry, Group, Mesh, type DataTexture, type MeshToonMaterial } from 'three'
import type { PlanetDescriptor, PlanetParams } from '@/prefabs/planet/types'
import { BuildCancelled } from '@/prefabs/planet/buildService'
import { TileQuadtree, type QuadtreeParams } from '@/prefabs/planet/tiles/quadtree'
import { tileGridTriangles, type TileBuffers } from '@/prefabs/planet/tiles/tileBuffers'
import type { TileBuildService } from '@/prefabs/planet/tiles/tileBuildService'
import { tileKey, type TileId } from '@/prefabs/planet/tiles/tileGeometry'
import type { SurfacePhysics } from './SurfacePhysics'
import { createSharedMorphUniforms, createTileMaterial, createToonGradient, type SharedMorphUniforms } from './tileMaterial'
import { skirtDepthFor } from './testPlanet'

export interface SurfaceTerrainOptions {
  seed: number | string
  params: PlanetParams
  desc: PlanetDescriptor
  tree: QuadtreeParams
  service: TileBuildService
  physics?: SurfacePhysics
  /** Drawn tiles whose bounds are within this distance of the focus get a trimesh collider. */
  colliderRadius?: number
  maxInFlight?: number
  /** Built tiles kept beyond the ones in use (LRU), so walking back does not rebuild. */
  cacheReserve?: number
}

interface Entry {
  buffers: TileBuffers
  mesh: Mesh<BufferGeometry, MeshToonMaterial>
  lastUsed: number
}

export interface TerrainStats {
  leaves: number
  leavesByLevel: number[]
  triangles: number
  cached: number
  pending: number
  colliders: number
  built: number
  evicted: number
  /** Selection + bookkeeping time of the last update, ms. */
  updateMs: number
  maxUpdateMs: number
}

export class SurfaceTerrain {
  readonly group = new Group()
  readonly tree: TileQuadtree
  readonly uniforms: SharedMorphUniforms
  private readonly materials: MeshToonMaterial[] = []
  private readonly gradient: DataTexture
  private readonly cache = new Map<string, Entry>()
  private readonly pending = new Set<string>()
  private shown = new Set<string>()
  private leaves: TileId[] = []
  private frame = 0
  private disposed = false
  private built = 0
  private evicted = 0
  private updateMs = 0
  private maxUpdateMs = 0
  private readonly colliderRadius: number
  /**
   * True when every drawn leaf whose bounds contain the focus is at the finest level and has its
   * collider (S3c). Coarse tiles sit up to ~1 m off the true surface at 60 m relief: a body that
   * stands on one and then gets the fine collider swapped in ends up embedded in it.
   */
  groundSettled = false
  private readonly maxInFlight: number
  private readonly cacheReserve: number
  /** Called when a build lands (tests count them; the module may redraw HUD). */
  onBuilt?: (key: string) => void

  constructor(private readonly opts: SurfaceTerrainOptions) {
    this.tree = new TileQuadtree(opts.tree)
    this.uniforms = createSharedMorphUniforms()
    this.gradient = createToonGradient()
    for (let L = 0; L <= this.tree.maxLevel; L++) this.materials.push(createTileMaterial(this.uniforms, this.tree.morphRange(L), this.gradient))
    this.colliderRadius = opts.colliderRadius ?? 24
    this.maxInFlight = opts.maxInFlight ?? 8
    this.cacheReserve = opts.cacheReserve ?? 160
    this.group.name = 'surface-terrain'
    // Morph must be 0 for every collider tile, or the player would stand on a surface it cannot see.
    const [start] = this.tree.morphRange(this.tree.maxLevel)
    const leafDiameter = 2 * this.tree.size(this.tree.maxLevel)
    if (!(this.colliderRadius + leafDiameter < start)) {
      throw new Error(`colliderRadius ${this.colliderRadius} + leaf diameter ${leafDiameter.toFixed(1)} must stay inside the unmorphed range (< ${start.toFixed(1)} m)`)
    }
  }

  get morphEnabled(): boolean {
    return this.uniforms.uMorphOn.value === 1
  }

  set morphEnabled(on: boolean) {
    this.uniforms.uMorphOn.value = on ? 1 : 0
  }

  isReady(key: string): boolean {
    return this.cache.has(key)
  }

  /** Buffers of a built tile (tests, debug). */
  buffers(key: string): TileBuffers | undefined {
    return this.cache.get(key)?.buffers
  }

  shownLeaves(): TileId[] {
    return this.leaves
  }

  /**
   * Re-selection is skipped while the focus has moved less than this (metres) and no build landed:
   * the selection would come out the same. The morph uniform still follows the focus every call.
   */
  reselectDistance = 0.25
  private lastFocus = { x: NaN, y: NaN, z: NaN }
  private dirty = true

  /** Does a drawn leaf cover the ground point `p` (planet-body metres)? (PLAN S4 H4.3: terrain under the eye.) */
  covers(p: { x: number; y: number; z: number }): boolean {
    return this.leaves.some((t) => this.tree.boundsDistance(t, p) <= 0)
  }

  /**
   * The deepest drawn leaf's level over the ground point `p`, or -1 (H4.3). The built roots always cover the whole
   * sphere, so `covers` alone is true over the coarsest tiles; this says how fine the drawn ground there is.
   */
  levelAt(p: { x: number; y: number; z: number }): number {
    let level = -1
    for (const t of this.leaves) if (t.level > level && this.tree.boundsDistance(t, p) <= 0) level = t.level
    return level
  }

  update(focus: { x: number; y: number; z: number }): void {
    if (this.disposed) return
    const t0 = performance.now()
    this.uniforms.uFocus.value.set(focus.x, focus.y, focus.z)
    const lf = this.lastFocus
    if (!this.dirty && Math.hypot(focus.x - lf.x, focus.y - lf.y, focus.z - lf.z) < this.reselectDistance) {
      this.updateMs = performance.now() - t0
      return
    }
    this.dirty = false
    this.lastFocus = { x: focus.x, y: focus.y, z: focus.z }
    this.frame++
    const sel = this.tree.select(focus, (k) => this.cache.has(k))

    // Builds.
    for (const w of sel.wanted) {
      if (this.pending.size >= this.maxInFlight) break
      const key = tileKey(w.tile)
      if (this.pending.has(key) || this.cache.has(key)) continue
      this.request(w.tile, key)
    }

    // Visibility: exactly the leaves.
    const next = new Set<string>()
    for (const t of sel.leaves) next.add(tileKey(t))
    for (const k of this.shown) if (!next.has(k)) { const e = this.cache.get(k); if (e) e.mesh.visible = false }
    for (const k of next) {
      const e = this.cache.get(k)!
      e.mesh.visible = true
      e.lastUsed = this.frame
    }
    for (const t of [...sel.split, ...sel.preloaded]) {
      const e = this.cache.get(tileKey(t))
      if (e) e.lastUsed = this.frame
    }
    this.shown = next
    this.leaves = sel.leaves

    // Colliders: drawn leaves near the focus.
    const physics = this.opts.physics
    if (physics) {
      const want = new Set<string>()
      for (const t of sel.leaves) if (this.tree.boundsDistance(t, focus) < this.colliderRadius) want.add(tileKey(t))
      let changed = false
      for (const k of physics.tileColliderKeys()) if (!want.has(k)) { physics.removeTileCollider(k); changed = true }
      for (const k of want) if (!physics.hasTileCollider(k)) { physics.addTileCollider(this.cache.get(k)!.buffers); changed = true }
      if (changed) physics.refreshQueries()
      let under = 0
      let fine = true
      for (const t of sel.leaves) {
        if (this.tree.boundsDistance(t, focus) > 0) continue
        under++
        if (t.level < this.tree.maxLevel || !physics.hasTileCollider(tileKey(t))) fine = false
      }
      this.groundSettled = under > 0 && fine
    }

    this.evict()
    this.updateMs = performance.now() - t0
    this.maxUpdateMs = Math.max(this.maxUpdateMs, this.updateMs)
  }

  /** Builds one tile's buffers through this terrain's service (PLAN S4 H4.4: the vessel's ground, not drawn). */
  buildTile(tile: TileId): Promise<TileBuffers> {
    const { seed, params } = this.opts
    return this.opts.service.build({ seed, params, tile, segments: this.tree.segments, skirtDepth: skirtDepthFor(this.tree.spacing(tile.level)) })
  }

  private request(tile: TileId, key: string): void {
    this.pending.add(key)
    const { seed, params } = this.opts
    this.opts.service
      .build({ seed, params, tile, segments: this.tree.segments, skirtDepth: skirtDepthFor(this.tree.spacing(tile.level)) })
      .then(
        (b) => {
          this.pending.delete(key)
          if (this.disposed) return
          this.store(b)
        },
        (err) => {
          this.pending.delete(key)
          if (!(err instanceof BuildCancelled)) console.error('[surface] tile build failed', key, err)
        },
      )
  }

  private store(b: TileBuffers): void {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(b.positions, 3))
    g.setAttribute('normal', new BufferAttribute(b.normals, 3))
    g.setAttribute('color', new BufferAttribute(b.colors, 3))
    g.setAttribute('morphPos', new BufferAttribute(b.morphPositions, 3))
    g.setAttribute('morphNormal', new BufferAttribute(b.morphNormals, 3))
    g.setAttribute('morphColor', new BufferAttribute(b.morphColors, 3))
    g.setIndex(new BufferAttribute(b.indices, 1))
    g.computeBoundingSphere()
    // The morph moves vertices by up to the parent-grid difference: pad the culling sphere.
    if (g.boundingSphere) g.boundingSphere.radius += 2 * this.tree.spacing(b.tile.level)
    const mesh = new Mesh(g, this.materials[b.tile.level])
    mesh.position.set(b.centre[0], b.centre[1], b.centre[2])
    mesh.visible = false
    mesh.name = `tile:${b.key}`
    mesh.matrixAutoUpdate = false
    mesh.updateMatrix()
    this.group.add(mesh)
    this.cache.set(b.key, { buffers: b, mesh, lastUsed: this.frame })
    this.built++
    this.dirty = true
    this.onBuilt?.(b.key)
  }

  private evict(): void {
    const idle: [string, Entry][] = []
    for (const [k, e] of this.cache) if (e.lastUsed !== this.frame) idle.push([k, e])
    if (idle.length <= this.cacheReserve) return
    idle.sort((a, b) => a[1].lastUsed - b[1].lastUsed)
    for (let i = 0; i < idle.length - this.cacheReserve; i++) {
      const [k, e] = idle[i]
      // Never evict a root: the planet must always have something to draw.
      if (e.buffers.tile.level === 0) continue
      this.drop(k, e)
    }
  }

  private drop(k: string, e: Entry): void {
    e.mesh.removeFromParent()
    e.mesh.geometry.dispose()
    this.cache.delete(k)
    this.opts.physics?.removeTileCollider(k)
    this.evicted++
  }

  stats(): TerrainStats {
    const byLevel = new Array(this.tree.maxLevel + 1).fill(0)
    for (const t of this.leaves) byLevel[t.level]++
    return {
      leaves: this.leaves.length,
      leavesByLevel: byLevel,
      triangles: this.leaves.length * tileGridTriangles(this.tree.segments),
      cached: this.cache.size,
      pending: this.pending.size,
      colliders: this.opts.physics?.tileColliderCount ?? 0,
      built: this.built,
      evicted: this.evicted,
      updateMs: this.updateMs,
      maxUpdateMs: this.maxUpdateMs,
    }
  }

  resetMaxUpdate(): void {
    this.maxUpdateMs = 0
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const [k, e] of [...this.cache]) this.drop(k, e)
    for (const m of this.materials) m.dispose()
    this.gradient.dispose()
    this.group.removeFromParent()
  }
}
