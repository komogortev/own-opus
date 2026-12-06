/**
 * GPU cost of one switchable feature in the running station (polish pass 2026-12-04: the LUT grade, the painted sky).
 * Dev only, loaded from the console, never imported by the game:
 *
 *   const { gpuBench } = await import('/src/dev/gpuBench.ts')
 *   await gpuBench((on) => (__universe.station.layer.grade.enabled = on))
 *
 * Wraps `layer.render` in an EXT_disjoint_timer_query_webgl2 query per frame for `frames` frames with the feature off,
 * then on (each after a 1.5 s warm-up for compiles), and reports the median and p90 GPU ms of the whole station frame.
 * Needs the pane visible: a hidden page draws few or no frames.
 */
import type { StationLayer } from '@/station/StationLayer'

export interface BenchSide { n: number; med: number; p90: number }

export async function gpuBench(toggle: (on: boolean) => void, frames = 150): Promise<{ off: BenchSide; on: BenchSide; w: number; h: number } | string> {
  const layer = (window as unknown as { __universe?: { station?: { layer: StationLayer } } }).__universe?.station?.layer
  const canvas = document.querySelector('canvas')
  const gl = canvas?.getContext('webgl2')
  const ext = gl?.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
  if (!layer || !gl || !ext) return 'no station, WebGL2 or timer query'
  const orig = layer.render.bind(layer)
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
  const run = async (on: boolean): Promise<BenchSide> => {
    toggle(on)
    await wait(1500)
    const qs: WebGLQuery[] = []
    layer.render = (r) => {
      const q = gl.createQuery()!
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
      orig(r)
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      qs.push(q)
    }
    while (qs.length < frames) await wait(50)
    layer.render = orig
    const until = performance.now() + 5000
    while (qs.some((q) => !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) && performance.now() < until) await wait(30)
    const ms = qs
      .filter((q) => gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))
      .map((q) => (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6)
      .sort((a, b) => a - b)
    qs.forEach((q) => gl.deleteQuery(q))
    return { n: ms.length, med: +ms[ms.length >> 1].toFixed(3), p90: +ms[Math.floor(ms.length * 0.9)].toFixed(3) }
  }
  const off = await run(false)
  const on = await run(true)
  return { off, on, w: canvas!.width, h: canvas!.height }
}
