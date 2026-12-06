/** Test stand-ins for the universe runtime (happy-dom has no WebGL). */
import type { WebGLRenderer } from 'three'
import type { WorldBuilders } from './WorldRuntime'

/** Stand-in renderers (happy-dom has no WebGL); `made` counts them, `disposed` their disposal. */
export function fakeBuilders(): WorldBuilders & { made: WebGLRenderer[]; disposed: number } {
  const b = {
    made: [] as WebGLRenderer[],
    disposed: 0,
    renderer(): WebGLRenderer {
      const r = {
        domElement: document.createElement('canvas'),
        setSize: () => undefined,
        render: () => undefined,
        info: { render: { calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 } },
        dispose: () => void b.disposed++,
        forceContextLoss: () => undefined,
      }
      b.made.push(r as unknown as WebGLRenderer)
      return r as unknown as WebGLRenderer
    },
  }
  return b
}
