/**
 * The station scene's frame timing (M4.1, moved out of `StationModule`): the last `FRAME_WINDOW` frames' times, read by
 * the HUD and by `window.__universe.station.stats()`.
 */

export const FRAME_WINDOW = 600

export interface StationFrameStats {
  frames: number
  fps: number
  avgFrameMs: number
  p95FrameMs: number
  avgWorkMs: number
  maxWorkMs: number
  avgStepMs: number
  avgRenderMs: number
}

export class FrameStats {
  private readonly frameMs = new Float32Array(FRAME_WINDOW)
  private readonly workMs = new Float32Array(FRAME_WINDOW)
  private readonly stepMs = new Float32Array(FRAME_WINDOW)
  private readonly renderMs = new Float32Array(FRAME_WINDOW)
  private frameCount = 0

  /** One frame: its wall time and the work, fixed-step and render parts of it, ms. Slot = frame count mod the window. */
  record(frameMs: number, workMs: number, stepMs: number, renderMs: number): void {
    const i = this.frameCount % FRAME_WINDOW
    this.frameMs[i] = frameMs
    this.workMs[i] = workMs
    this.stepMs[i] = stepMs
    this.renderMs[i] = renderMs
    this.frameCount++
  }

  /** Zeros before the first frame; averages over min(frames, window) slots; p95 = sorted[min(n-1, floor(0.95n))]. */
  stats(): StationFrameStats {
    const n = Math.min(this.frameCount, FRAME_WINDOW)
    if (n === 0) return { frames: 0, fps: 0, avgFrameMs: 0, p95FrameMs: 0, avgWorkMs: 0, maxWorkMs: 0, avgStepMs: 0, avgRenderMs: 0 }
    const avg = (a: Float32Array) => a.subarray(0, n).reduce((x, y) => x + y, 0) / n
    const f = Array.from(this.frameMs.subarray(0, n)).sort((a, b) => a - b)
    const frameAvg = avg(this.frameMs)
    return {
      frames: this.frameCount,
      fps: 1000 / frameAvg,
      avgFrameMs: frameAvg,
      p95FrameMs: f[Math.min(n - 1, Math.floor(n * 0.95))]!,
      avgWorkMs: avg(this.workMs),
      maxWorkMs: Math.max(...this.workMs.subarray(0, n)),
      avgStepMs: avg(this.stepMs),
      avgRenderMs: avg(this.renderMs),
    }
  }

  /** Back to "no frames" (the old slots stay but are not read until overwritten), as `resetStats()` always did. */
  reset(): void {
    this.frameCount = 0
  }
}
