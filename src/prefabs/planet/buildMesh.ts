import { BufferAttribute, BufferGeometry, Mesh, MeshToonMaterial } from 'three'
import { BODY_RAMP_STEPS, createToonRamp } from '@/render/palette'
import { buildPlanetGeometryData, cubeSphereTriangles } from './cubeSphere'
import { computeVertexNormals, type PlanetBuffers } from './buffers'
import type { PlanetDescriptor, PlanetDetail } from './types'

export interface PlanetMesh {
  mesh: Mesh<BufferGeometry, MeshToonMaterial>
  segments: number
  triangles: number
  /** Frees the geometry, material and gradient texture. Idempotent. */
  dispose(): void
}


/**
 * Wraps prebuilt buffers (from a worker or `buildPlanetBuffers`) in a three mesh. No per-vertex
 * work happens here: this is the only part of a detail build that runs on the main thread.
 */
export function meshFromBuffers(b: PlanetBuffers): PlanetMesh {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(b.positions, 3))
  geometry.setAttribute('normal', new BufferAttribute(b.normals, 3))
  geometry.setAttribute('color', new BufferAttribute(b.colors, 3))
  geometry.setIndex(new BufferAttribute(b.indices, 1))
  geometry.computeBoundingSphere()

  const gradientMap = createToonRamp(BODY_RAMP_STEPS) // the bodies' ramp: a dark night side (render/palette)
  const material = new MeshToonMaterial({ vertexColors: true, gradientMap })
  const mesh = new Mesh(geometry, material)
  mesh.name = `planet:${b.seed}:${b.segments}`
  mesh.userData.planetSeed = b.seed

  let disposed = false
  return {
    mesh,
    segments: b.segments,
    triangles: cubeSphereTriangles(b.segments),
    dispose() {
      if (disposed) return
      disposed = true
      mesh.removeFromParent()
      geometry.dispose()
      material.dispose()
      gradientMap.dispose()
    },
  }
}

/**
 * Builds a render mesh from a descriptor at the requested detail, synchronously on this thread.
 * Fine for `low`; a streamed layer builds `mid`/`high` through a `PlanetBuildService` instead.
 */
export function buildMesh(descriptor: PlanetDescriptor, detail: PlanetDetail): PlanetMesh {
  const data = buildPlanetGeometryData(descriptor, detail)
  return meshFromBuffers({
    seed: descriptor.seed,
    segments: data.segments,
    positions: data.positions,
    normals: computeVertexNormals(data.positions, data.indices),
    colors: data.colors,
    indices: data.indices,
  })
}
