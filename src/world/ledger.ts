/**
 * The process-wide resource ledger (L0 leak check, PLAN §4 L0): every tracked handle of a scene module and every part
 * the universe runtime builds opens an entry here and closes it on dispose. Moved from `scenes/SceneModule.ts` so the
 * runtime (`world/`, below the scenes) counts in the same ledger.
 */
/** Process-wide count of tracked handles, by kind. */
export class ResourceLedger {
  private liveByKind = new Map<string, number>()
  allocated = 0
  disposed = 0

  open(kind: string): void {
    this.allocated++
    this.liveByKind.set(kind, (this.liveByKind.get(kind) ?? 0) + 1)
  }

  close(kind: string): void {
    this.disposed++
    this.liveByKind.set(kind, (this.liveByKind.get(kind) ?? 0) - 1)
  }

  get live(): number {
    return this.allocated - this.disposed
  }

  /** Kinds with a non-zero live count (the leak report). */
  liveKinds(): Record<string, number> {
    const out: Record<string, number> = {}
    for (const [k, n] of this.liveByKind) if (n !== 0) out[k] = n
    return out
  }
}

export const resourceLedger = new ResourceLedger()
